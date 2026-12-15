#!/usr/bin/env node
/**
 * Checks rendered narration by transcribing each sentence back with Whisper (whisper.cpp) and
 * comparing it with the text: the word error rate. Runs in the `narration` workflow after
 * render-narration.mjs, on the sentence files it left in the work folder.
 *
 * Usage: node scripts/check-narration.mjs <whisper-cli> <ggml model> <out dir> [partial]
 * With "partial", chapters without files are skipped (the device-voice check renders only some).
 * Needs ffmpeg on the PATH. Writes <out>/wer-report.json and prints a summary.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
// The app's own speech normaliser (Node 22.18+ reads TypeScript): numbers become words on both
// sides, so Whisper writing "28" for "ventotto" is not counted as a mistake.
import { normaliseForSpeech } from '../src/core/lang/normalise.ts';

const [whisper, model, outDir, partial] = process.argv.slice(2);
if (!whisper || !model || !outDir) {
  console.error('Usage: check-narration.mjs <whisper-cli> <model> <out dir>');
  process.exit(2);
}
const work = join(tmpdir(), 'leggo-narration');
const LIMIT = 0.05;

/** Lower case, numbers as words, no punctuation, apostrophes split (l'orologio → l orologio). */
export function words(text) {
  return normaliseForSpeech(text)
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Word-level edit distance divided by the number of reference words. */
export function wer(ref, hyp) {
  const r = words(ref);
  const h = words(hyp);
  const d = Array.from({ length: r.length + 1 }, (_, i) => [i, ...Array(h.length).fill(0)]);
  for (let j = 1; j <= h.length; j++) d[0][j] = j;
  for (let i = 1; i <= r.length; i++)
    for (let j = 1; j <= h.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1));
  return r.length ? d[r.length][h.length] / r.length : 0;
}

function transcribe(wav) {
  const wav16 = wav.replace(/\.wav$/, '.16k.wav');
  const conv = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wav, '-ar', '16000', '-ac', '1', wav16]);
  if (conv.status !== 0) throw new Error(`ffmpeg failed on ${wav}`);
  const r = spawnSync(whisper, ['-m', model, '-l', 'it', '-nt', '-np', '-f', wav16], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`whisper failed on ${wav}: ${r.stderr}`);
  return r.stdout.replace(/\s+/g, ' ').trim();
}

const storiesDir = 'src/content/stories';
const report = { model: model.split('/').pop(), limit: LIMIT, sentences: [], chapters: [] };
let errors = 0;
let refWords = 0;
const books = [];
for (const file of readdirSync(storiesDir).filter((f) => f.endsWith('.json')).sort()) {
  const story = JSON.parse(readFileSync(join(storiesDir, file), 'utf8'));
  books.push({ id: story.id, chapters: story.chapters });
  if (story.easier) books.push({ id: `${story.id}-easier`, chapters: story.easier.chapters });
}
for (const story of books) {
  story.chapters.forEach((chapter, ci) => {
    if (partial && !existsSync(join(work, `${story.id}-${ci}-0-0.wav`))) return;
    let chErr = 0;
    let chWords = 0;
    chapter.paragraphs.forEach((para, bi) =>
      para.forEach(([it], si) => {
        const wav = join(work, `${story.id}-${ci}-${bi}-${si}.wav`);
        if (!existsSync(wav)) throw new Error(`Missing ${wav}; run render-narration.mjs first`);
        const heard = transcribe(wav);
        const rate = wer(it, heard);
        const n = words(it).length;
        chErr += rate * n;
        chWords += n;
        report.sentences.push({ id: `starter-${story.id}:${ci}:${bi}:${si}`, text: it, heard, wer: Number(rate.toFixed(3)) });
      })
    );
    errors += chErr;
    refWords += chWords;
    const chapterWer = chWords ? chErr / chWords : 0;
    report.chapters.push({ book: `starter-${story.id}`, chapter: ci, wer: Number(chapterWer.toFixed(3)) });
    console.log(`starter-${story.id} chapter ${ci}: WER ${(chapterWer * 100).toFixed(1)}%`);
  });
}
report.overall = Number((errors / refWords).toFixed(3));
writeFileSync(join(outDir, 'wer-report.json'), JSON.stringify(report, null, 1));
const over = report.sentences.filter((s) => s.wer > LIMIT);
console.log(`Overall WER ${(report.overall * 100).toFixed(1)}%; ${over.length} of ${report.sentences.length} sentences above ${LIMIT * 100}%`);
for (const s of over) console.log(`  ${(s.wer * 100).toFixed(0)}%  ${s.text}\n        heard: ${s.heard}`);
