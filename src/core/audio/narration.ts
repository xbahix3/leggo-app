/**
 * Prepared narration: one audio file per chapter, with a timing map that says where each sentence
 * starts and ends. Files play through an audio element, so listening carries on with the screen
 * locked. The starter library's files ship with the app (rendered by scripts/render-narration.mjs);
 * the on-device voice makes files for other books (src/core/voice/deviceVoice.ts).
 */
import { deviceRender } from '../voice/deviceVoice';

export type Mark = [sentenceId: string, startMs: number, endMs: number];

export interface ChapterNarration {
  file: string;
  durationMs: number;
  marks: Mark[];
  /** Where the file came from: shipped with Leggo, or made on this phone. */
  source?: 'studio' | 'device';
  /** A file made on this phone. */
  blob?: Blob;
}

export interface NarrationManifest {
  format: 'leggo-narration';
  version: number;
  voice: { name: string; engine: string; model: string; language: string; licence: string; source: string };
  books: Record<string, { chapters: Record<string, ChapterNarration> }>;
}

const BASE = `${import.meta.env.BASE_URL}audio/starter/`;
const CACHE = 'leggo-audio-v1';

let manifest: Promise<NarrationManifest | null> | null = null;

export function loadNarrationManifest(): Promise<NarrationManifest | null> {
  manifest ??= fetch(`${BASE}manifest.json`)
    .then((r) => (r.ok ? (r.json() as Promise<NarrationManifest>) : null))
    .then((m) => (m?.format === 'leggo-narration' ? m : null))
    .catch(() => null);
  return manifest;
}

/** For tests: forget the loaded manifest. */
export function resetNarration(): void {
  manifest = null;
}

/** The studio file for a chapter if Leggo ships one, otherwise one this phone made, if any. */
export async function chapterNarration(bookId: string, chapter: number): Promise<ChapterNarration | undefined> {
  const m = await loadNarrationManifest();
  const studio = m?.books[bookId]?.chapters[String(chapter)];
  if (studio) return { ...studio, source: 'studio' };
  const made = await deviceRender(bookId, chapter);
  if (!made?.blob) return undefined;
  return { file: '', durationMs: made.durationMs, marks: made.timings, source: 'device', blob: made.blob };
}

export async function bookNarration(bookId: string): Promise<ChapterNarration[]> {
  const m = await loadNarrationManifest();
  const chapters = m?.books[bookId]?.chapters ?? {};
  return Object.keys(chapters)
    .map(Number)
    .sort((a, b) => a - b)
    .map((k) => chapters[String(k)]!);
}

export function narrationUrl(n: ChapterNarration): string {
  return BASE + n.file;
}

/** The sentence playing at a time: the last one that has started. */
export function markAt(marks: Mark[], ms: number): number {
  let lo = 0;
  let hi = marks.length - 1;
  let found = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (marks[mid]![1] <= ms + 30) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(CACHE);
  } catch {
    return null;
  }
}

/**
 * The chapter's audio as a blob, kept on the device after the first download. Playing a blob
 * avoids the range requests Safari makes for media, which a service worker cache doesn't answer.
 */
export async function narrationBlob(n: ChapterNarration): Promise<Blob> {
  if (n.blob) return n.blob;
  const url = narrationUrl(n);
  const cache = await openCache();
  const hit = await cache?.match(url);
  if (hit) return hit.blob();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Audio not found: ${url}`);
  await cache?.put(url, res.clone());
  return res.blob();
}

/** Whether every chapter of the book is on the device, so it plays offline and locked. */
export async function isBookReady(bookId: string): Promise<boolean> {
  const chapters = await bookNarration(bookId);
  if (!chapters.length) return false;
  const cache = await openCache();
  if (!cache) return false;
  for (const n of chapters) if (!(await cache.match(narrationUrl(n)))) return false;
  return true;
}

/** Downloads every chapter of the book that isn't on the device yet. */
export async function prepareBook(bookId: string): Promise<boolean> {
  const chapters = await bookNarration(bookId);
  if (!chapters.length) return false;
  try {
    for (const n of chapters) await narrationBlob(n);
    return true;
  } catch {
    return false;
  }
}
