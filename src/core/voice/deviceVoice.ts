/**
 * The voice that runs on the phone: an open Piper voice (Paola, Italian) through ONNX Runtime's
 * WebAssembly build. Nothing is downloaded until the person asks for it; then the model comes from
 * Hugging Face, the runtime and pronunciation list from Leggo itself, and all of it stays on the
 * device. Book text never leaves the device: the voice runs locally, in a worker.
 */
import { create } from 'zustand';
import { db, nowIso, type AudioAsset } from '../store/db';
import { lexiconFor } from '../lang/lexicon';
import { joinChapter, trimSilence, wavBlob, type PiperConfig, type SentenceAudio } from './piper';
import type { VoiceReply, VoiceRequest } from './voice.worker';
// ONNX Runtime's WebAssembly file: fetched only when the voice is installed (it is 15 MB, so it stays out of the offline precache).
import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/it/it_IT/paola/medium';

export const DEVICE_VOICE = {
  id: 'piper-paola-medium',
  name: 'Paola',
  modelUrl: `${HF}/it_IT-paola-medium.onnx`,
  configUrl: `${HF}/it_IT-paola-medium.onnx.json`,
  runtimeUrl: new URL(runtimeUrl, location.href).href,
  lexiconUrl: new URL(`${import.meta.env.BASE_URL}voice/it-lexicon.txt`, location.href).href,
  /** Shown before the download: the model (63 MB), the runtime (15 MB) and the word list. */
  approxMB: 79,
  /** A little slower than the model's own pace, for learners. */
  lengthScale: 1.05
};

const CACHE = 'leggo-voice-v1';
const FILES = () => [DEVICE_VOICE.configUrl, DEVICE_VOICE.lexiconUrl, DEVICE_VOICE.runtimeUrl, DEVICE_VOICE.modelUrl];

async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(CACHE);
  } catch {
    return null;
  }
}

export async function isVoiceInstalled(): Promise<boolean> {
  const cache = await openCache();
  if (!cache) return false;
  for (const url of FILES()) if (!(await cache.match(url))) return false;
  return true;
}

/** Downloads what the voice needs, reporting bytes as they arrive. */
export async function installVoice(onProgress: (loaded: number, total: number) => void, signal?: AbortSignal): Promise<void> {
  const cache = await openCache();
  if (!cache) throw new Error('This browser has no storage for the voice');
  const approx = DEVICE_VOICE.approxMB * 1024 * 1024;
  let loaded = 0;
  for (const url of FILES()) {
    if (await cache.match(url)) continue;
    const res = await fetch(url, { signal });
    if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      onProgress(loaded, Math.max(approx, loaded));
    }
    const type = res.headers.get('content-type') ?? 'application/octet-stream';
    await cache.put(url, new Response(new Blob(chunks as BlobPart[], { type }), { headers: { 'content-type': type } }));
  }
  onProgress(Math.max(approx, loaded), Math.max(approx, loaded));
}

/** Deletes the voice and every chapter it made. */
export async function removeVoice(): Promise<void> {
  disposeVoice();
  try {
    await caches.delete(CACHE);
  } catch {
    // No cache storage: nothing to remove.
  }
  await db.audio.filter((a) => a.voiceId === DEVICE_VOICE.id).delete();
}

export interface VoiceStorage {
  voiceBytes: number;
  renderBytes: number;
  renders: number;
}

export async function voiceStorage(): Promise<VoiceStorage> {
  let voiceBytes = 0;
  const cache = await openCache();
  if (cache) {
    for (const url of FILES()) {
      const hit = await cache.match(url);
      if (hit) voiceBytes += (await hit.blob()).size;
    }
  }
  const renders = await db.audio.filter((a) => a.voiceId === DEVICE_VOICE.id).toArray();
  return { voiceBytes, renderBytes: renders.reduce((n, a) => n + a.bytes, 0), renders: renders.length };
}

// ---- The worker ----

let worker: Worker | null = null;
let loading: Promise<Worker> | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (r: Extract<VoiceReply, { type: 'audio' }>) => void; reject: (e: Error) => void }>();

async function cached(cache: Cache, url: string): Promise<Response> {
  const hit = await cache.match(url);
  if (!hit) throw new Error('The voice is not on this device');
  return hit;
}

function loadWorker(): Promise<Worker> {
  if (worker) return Promise.resolve(worker);
  loading ??= (async () => {
    const cache = await openCache();
    if (!cache) throw new Error('This browser has no storage for the voice');
    const [model, config, lexicon, wasm] = await Promise.all([
      cached(cache, DEVICE_VOICE.modelUrl).then((r) => r.arrayBuffer()),
      cached(cache, DEVICE_VOICE.configUrl).then((r) => r.json() as Promise<PiperConfig>),
      cached(cache, DEVICE_VOICE.lexiconUrl).then((r) => r.text()),
      cached(cache, DEVICE_VOICE.runtimeUrl).then((r) => r.arrayBuffer())
    ]);
    const w = new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' });
    await new Promise<void>((resolve, reject) => {
      w.onmessage = (e: MessageEvent<VoiceReply>) => {
        const msg = e.data;
        if (msg.type === 'ready') resolve();
        else if (msg.type === 'error' && msg.id === undefined) reject(new Error(msg.message));
      };
      w.onerror = (e) => reject(new Error(e.message || 'The voice could not start'));
      const init: VoiceRequest = { type: 'init', model, config, lexicon, wasm };
      w.postMessage(init, [model, wasm]);
    });
    w.onmessage = (e: MessageEvent<VoiceReply>) => {
      const msg = e.data;
      if (msg.type === 'audio') pending.get(msg.id)?.resolve(msg);
      else if (msg.type === 'error' && msg.id !== undefined) pending.get(msg.id)?.reject(new Error(msg.message));
      if ('id' in msg && msg.id !== undefined) pending.delete(msg.id);
    };
    worker = w;
    return w;
  })().catch((err) => {
    loading = null;
    throw err;
  });
  return loading;
}

/** Stops the worker and frees the model's memory. */
export function disposeVoice(): void {
  worker?.terminate();
  worker = null;
  loading = null;
  for (const p of pending.values()) p.reject(new Error('Voice stopped'));
  pending.clear();
}

export interface SpokenSentence {
  samples: Float32Array;
  rate: number;
  computeMs: number;
  phonemes: string;
}

/** Speaks one sentence with the device voice and returns its samples. */
export async function speakOnDevice(text: string, userLexicon: { term: string; spoken: string }[] = []): Promise<SpokenSentence> {
  const w = await loadWorker();
  const id = nextId++;
  const reply = await new Promise<Extract<VoiceReply, { type: 'audio' }>>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const req: VoiceRequest = { type: 'speak', id, text, userLexicon, lengthScale: DEVICE_VOICE.lengthScale };
    w.postMessage(req);
  });
  return { samples: reply.samples, rate: reply.rate, computeMs: reply.computeMs, phonemes: reply.phonemes };
}

// ---- Chapters ----

export const renderKey = (bookId: string, chapter: number) => `${bookId}:${chapter}:${DEVICE_VOICE.id}`;

/** A chapter this voice already made, if it still matches the chapter's sentences. */
export async function deviceRender(bookId: string, chapter: number): Promise<AudioAsset | undefined> {
  const asset = await db.audio.get(renderKey(bookId, chapter));
  if (!asset?.blob || asset.status !== 'ready') return undefined;
  return asset;
}

/** Makes a chapter's audio file on the device; returns the speed as seconds of work per second of audio. */
export async function renderChapter(bookId: string, chapter: number, onSentence?: (done: number, total: number) => void): Promise<{ asset: AudioAsset; rtf: number }> {
  const sentences = (await db.sentences.where('[bookId+chapter]').equals([bookId, chapter]).toArray()).sort((a, b) => a.block - b.block || a.idx - b.idx);
  const userLexicon = await lexiconFor(bookId);
  const parts: SentenceAudio[] = [];
  let rate = 22050;
  let computeMs = 0;
  for (const [i, s] of sentences.entries()) {
    const spoken = await speakOnDevice(s.text, userLexicon);
    rate = spoken.rate;
    computeMs += spoken.computeMs;
    parts.push({ id: s.id, block: s.block, samples: trimSilence(spoken.samples, rate) });
    onSentence?.(i + 1, sentences.length);
  }
  const { samples, marks } = joinChapter(parts, rate);
  const blob = wavBlob(samples, rate);
  const durationMs = Math.round((samples.length / rate) * 1000);
  const asset: AudioAsset = {
    key: renderKey(bookId, chapter),
    bookId,
    chapter,
    voiceId: DEVICE_VOICE.id,
    mime: 'audio/wav',
    bytes: blob.size,
    durationMs,
    status: 'ready',
    timings: marks,
    createdAt: nowIso(),
    blob
  };
  await db.audio.put(asset);
  return { asset, rtf: durationMs ? computeMs / durationMs : 0 };
}

// ---- The queue: the chapter being listened to first, then the two after it ----

interface Job {
  bookId: string;
  chapter: number;
}

interface RenderQueue {
  jobs: Job[];
  current?: Job & { done: number; total: number };
  /** Seconds of work per second of audio, from the last chapter made. */
  rtf?: number;
  error?: string;
  enqueue: (bookId: string, chapters: number[], first?: boolean) => void;
  clear: () => void;
}

type Listener = (bookId: string, chapter: number) => void;
const listeners = new Set<Listener>();
export function onChapterRendered(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let running = false;

export const useRenderQueue = create<RenderQueue>((set, get) => {
  const run = async () => {
    if (running) return;
    running = true;
    try {
      while (get().jobs.length) {
        const [job, ...rest] = get().jobs;
        set({ jobs: rest, current: { ...job!, done: 0, total: 0 }, error: undefined });
        if (await deviceRender(job!.bookId, job!.chapter)) continue;
        try {
          const { rtf } = await renderChapter(job!.bookId, job!.chapter, (done, total) => set({ current: { ...job!, done, total } }));
          set({ rtf });
          for (const fn of listeners) fn(job!.bookId, job!.chapter);
        } catch (err) {
          set({ error: err instanceof Error ? err.message : String(err), jobs: [] });
        }
      }
    } finally {
      running = false;
      set({ current: undefined });
    }
  };
  return {
    jobs: [],
    enqueue: (bookId, chapters, first = false) => {
      const same = (j: Job, c: number) => j.bookId === bookId && j.chapter === c;
      const cur = get().current;
      const fresh = chapters.filter((c) => !(cur && same(cur, c)));
      const others = get().jobs.filter((j) => !fresh.some((c) => same(j, c)));
      const added = fresh.map((chapter) => ({ bookId, chapter }));
      set({ jobs: first ? [...added, ...others] : [...others, ...added] });
      void run();
    },
    clear: () => set({ jobs: [] })
  };
});
