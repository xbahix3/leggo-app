/**
 * Translation on the device, for sentences that have no checked translation (your own books).
 * Opus-MT Italian to English (Helsinki-NLP, CC BY 4.0, ONNX conversion by Xenova) runs through
 * ONNX Runtime's WebAssembly build in a worker. Nothing is downloaded until you ask; the files then
 * come from Hugging Face and stay on the device. Sentences are translated on the device only.
 */
import type { TranslateReply, TranslateRequest, MarianConfig } from './translate.worker';
// Same runtime file as the device voice; fetched only when translation is installed.
import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

const HF = 'https://huggingface.co/Xenova/opus-mt-it-en/resolve/main';

export const TRANSLATOR = {
  id: 'opus-mt-it-en',
  /** Target language. Arabic is not offered yet: see PROGRESS.md (M8). */
  target: 'en' as const,
  encoderUrl: `${HF}/onnx/encoder_model_quantized.onnx`,
  decoderUrl: `${HF}/onnx/decoder_model_quantized.onnx`,
  tokenizerUrl: `${HF}/tokenizer.json`,
  tokenizerConfigUrl: `${HF}/tokenizer_config.json`,
  configUrl: `${HF}/config.json`,
  runtimeUrl: new URL(runtimeUrl, location.href).href,
  /** Shown before the download: encoder 61 MB, decoder 68 MB, runtime 15 MB, tokenizer. */
  approxMB: 147
};

const CACHE = 'leggo-translate-v1';
const FILES = () => [TRANSLATOR.configUrl, TRANSLATOR.tokenizerConfigUrl, TRANSLATOR.tokenizerUrl, TRANSLATOR.runtimeUrl, TRANSLATOR.encoderUrl, TRANSLATOR.decoderUrl];

async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(CACHE);
  } catch {
    return null;
  }
}

export async function isTranslatorInstalled(): Promise<boolean> {
  const cache = await openCache();
  if (!cache) return false;
  for (const url of FILES()) if (!(await cache.match(url))) return false;
  return true;
}

export async function installTranslator(onProgress: (loaded: number, total: number) => void, signal?: AbortSignal): Promise<void> {
  const cache = await openCache();
  if (!cache) throw new Error('This browser has no storage for translation');
  const approx = TRANSLATOR.approxMB * 1024 * 1024;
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

export async function removeTranslator(): Promise<void> {
  disposeTranslator();
  memo.clear();
  try {
    await caches.delete(CACHE);
  } catch {
    // No cache storage: nothing to remove.
  }
}

export async function translatorBytes(): Promise<number> {
  const cache = await openCache();
  if (!cache) return 0;
  let n = 0;
  for (const url of FILES()) {
    const hit = await cache.match(url);
    if (hit) n += (await hit.blob()).size;
  }
  return n;
}

// ---- The worker ----

let worker: Worker | null = null;
let loading: Promise<Worker> | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (r: Extract<TranslateReply, { type: 'text' }>) => void; reject: (e: Error) => void }>();
const memo = new Map<string, string>();

async function cached(cache: Cache, url: string): Promise<Response> {
  const hit = await cache.match(url);
  if (!hit) throw new Error('Translation is not on this device');
  return hit;
}

function loadWorker(): Promise<Worker> {
  if (worker) return Promise.resolve(worker);
  loading ??= (async () => {
    const cache = await openCache();
    if (!cache) throw new Error('This browser has no storage for translation');
    const [encoder, decoder, tokenizer, tokenizerConfig, config, wasm] = await Promise.all([
      cached(cache, TRANSLATOR.encoderUrl).then((r) => r.arrayBuffer()),
      cached(cache, TRANSLATOR.decoderUrl).then((r) => r.arrayBuffer()),
      cached(cache, TRANSLATOR.tokenizerUrl).then((r) => r.json() as Promise<object>),
      cached(cache, TRANSLATOR.tokenizerConfigUrl).then((r) => r.json() as Promise<object>),
      cached(cache, TRANSLATOR.configUrl).then((r) => r.json() as Promise<MarianConfig>),
      cached(cache, TRANSLATOR.runtimeUrl).then((r) => r.arrayBuffer())
    ]);
    const w = new Worker(new URL('./translate.worker.ts', import.meta.url), { type: 'module' });
    await new Promise<void>((resolve, reject) => {
      w.onmessage = (e: MessageEvent<TranslateReply>) => {
        if (e.data.type === 'ready') resolve();
        else if (e.data.type === 'error' && e.data.id === undefined) reject(new Error(e.data.message));
      };
      w.onerror = (e) => reject(new Error(e.message || 'Translation could not start'));
      const init: TranslateRequest = { type: 'init', encoder, decoder, tokenizer, tokenizerConfig, config, wasm };
      w.postMessage(init, [encoder, decoder, wasm]);
    });
    w.onmessage = (e: MessageEvent<TranslateReply>) => {
      const msg = e.data;
      if (msg.type === 'text') pending.get(msg.id)?.resolve(msg);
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

export function disposeTranslator(): void {
  worker?.terminate();
  worker = null;
  loading = null;
  for (const p of pending.values()) p.reject(new Error('Translation stopped'));
  pending.clear();
}

/** Translates one Italian sentence into English on the device. */
export async function translateOnDevice(text: string): Promise<{ text: string; computeMs: number }> {
  const hit = memo.get(text);
  if (hit !== undefined) return { text: hit, computeMs: 0 };
  const w = await loadWorker();
  const id = nextId++;
  const reply = await new Promise<Extract<TranslateReply, { type: 'text' }>>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const req: TranslateRequest = { type: 'translate', id, text };
    w.postMessage(req);
  });
  memo.set(text, reply.text);
  return { text: reply.text, computeMs: reply.computeMs };
}
