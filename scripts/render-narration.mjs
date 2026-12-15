#!/usr/bin/env node
/**
 * Renders the starter library's narration: one audio file per chapter plus a timing map that says
 * where each sentence starts and ends. Runs in the `narration` workflow with the Piper command-line
 * program and an open Italian voice; nothing here runs in the app.
 *
 * Usage: node scripts/render-narration.mjs <piper binary or scripts/piper-say.py> <voice .onnx> <out dir> [length scale]
 * Needs ffmpeg on the PATH. Writes <out>/<storyId>/<chapter>.m4a and <out>/manifest.json.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const [piper, model, outDir, lengthScale = '1.05'] = process.argv.slice(2);
if (!piper || !model || !outDir) {
  console.error('Usage: render-narration.mjs <piper> <voice.onnx> <out dir> [length scale]');
  process.exit(2);
}

const voiceConfig = JSON.parse(readFileSync(`${model}.json`, 'utf8'));
const LEAD_MS = 500;
const SENTENCE_GAP_MS = 450;
const PARAGRAPH_GAP_MS = 850;
const TAIL_MS = 700;

/** Reads a 16-bit PCM mono WAV file. */
function readWav(path) {
  const buf = readFileSync(path);
  let pos = 12;
  let rate = 22050;
  let channels = 1;
  let bits = 16;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(pos + 10);
      rate = buf.readUInt32LE(pos + 12);
      bits = buf.readUInt16LE(pos + 22);
    } else if (id === 'data') {
      if (channels !== 1 || bits !== 16) throw new Error(`${path}: expected 16-bit mono, got ${bits}-bit ${channels} channels`);
      const end = Math.min(buf.length, pos + 8 + size);
      const samples = new Int16Array(buf.buffer.slice(buf.byteOffset + pos + 8, buf.byteOffset + end));
      return { rate, samples };
    }
    pos += 8 + size + (size % 2);
  }
  throw new Error(`${path}: no audio data`);
}

function writeWav(path, rate, samples) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + samples.length * 2, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(samples.length * 2, 40);
  writeFileSync(path, Buffer.concat([header, Buffer.from(samples.buffer, samples.byteOffset, samples.length * 2)]));
}

/** Drops the quiet edges Piper leaves around a sentence, so the gaps between sentences are ours. */
function trimSilence(samples, rate) {
  const threshold = 300;
  const keep = Math.round(rate * 0.04);
  let a = 0;
  let b = samples.length - 1;
  while (a < b && Math.abs(samples[a]) < threshold) a++;
  while (b > a && Math.abs(samples[b]) < threshold) b--;
  return samples.subarray(Math.max(0, a - keep), Math.min(samples.length, b + keep + 1));
}

function render(text, wavPath) {
  // A .py "piper" is scripts/piper-say.py, for Piper 1.5+; otherwise the standalone program.
  const r = piper.endsWith('.py')
    ? spawnSync('python3', [piper, model, wavPath, lengthScale, join(outDir, 'piper-phonemes.tsv')], { input: text, encoding: 'utf8' })
    : spawnSync(piper, ['--model', model, '--length_scale', lengthScale, '--output_file', wavPath], { input: text, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Piper failed on "${text}": ${r.stderr}`);
}

const storiesDir = 'src/content/stories';
const work = join(tmpdir(), 'leggo-narration');
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
mkdirSync(outDir, { recursive: true });

const manifest = {
  format: 'leggo-narration',
  version: 1,
  voice: {
    name: 'Paola',
    engine: 'Piper',
    model: model.split('/').pop(),
    language: voiceConfig.language?.code ?? 'it_IT',
    licence: 'CC0 1.0',
    source: 'https://huggingface.co/rhasspy/piper-voices'
  },
  books: {}
};

let totalMs = 0;
const books = [];
for (const file of readdirSync(storiesDir).filter((f) => f.endsWith('.json')).sort()) {
  const story = JSON.parse(readFileSync(join(storiesDir, file), 'utf8'));
  books.push({ id: story.id, chapters: story.chapters });
  // A story's easier retelling is its own book in the app, so it gets its own files and timings.
  if (story.easier) books.push({ id: `${story.id}-easier`, chapters: story.easier.chapters });
}

for (const story of books) {
  const bookId = `starter-${story.id}`;
  const chapters = {};
  mkdirSync(join(outDir, story.id), { recursive: true });
  story.chapters.forEach((chapter, ci) => {
    let rate = voiceConfig.audio?.sample_rate ?? 22050;
    const parts = [];
    const marks = [];
    let at = 0;
    const silence = (ms) => {
      const n = Math.round((rate * ms) / 1000);
      parts.push(new Int16Array(n));
      at += n;
    };
    silence(LEAD_MS);
    chapter.paragraphs.forEach((para, bi) => {
      if (bi > 0) silence(PARAGRAPH_GAP_MS - SENTENCE_GAP_MS);
      para.forEach(([it], si) => {
        if (si > 0 || bi > 0) silence(SENTENCE_GAP_MS);
        const wav = join(work, `${story.id}-${ci}-${bi}-${si}.wav`);
        render(it, wav);
        const audio = readWav(wav);
        rate = audio.rate;
        const voiced = trimSilence(audio.samples, rate);
        const start = at;
        parts.push(voiced);
        at += voiced.length;
        marks.push([`${bookId}:${ci}:${bi}:${si}`, Math.round((start / rate) * 1000), Math.round((at / rate) * 1000)]);
      });
    });
    silence(TAIL_MS);
    const all = new Int16Array(at);
    let o = 0;
    for (const p of parts) {
      all.set(p, o);
      o += p.length;
    }
    const wavOut = join(work, `${story.id}-${ci}.wav`);
    writeWav(wavOut, rate, all);
    const name = `${ci}.m4a`;
    const enc = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wavOut, '-ac', '1', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', join(outDir, story.id, name)]);
    if (enc.status !== 0) throw new Error(`ffmpeg failed: ${enc.stderr}`);
    const durationMs = Math.round((at / rate) * 1000);
    totalMs += durationMs;
    chapters[ci] = { file: `${story.id}/${name}`, durationMs, marks };
    console.log(`${bookId} chapter ${ci}: ${(durationMs / 1000).toFixed(1)} s, ${marks.length} sentences`);
  });
  manifest.books[bookId] = { chapters };
}

writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest));
console.log(`Total ${(totalMs / 60000).toFixed(1)} minutes`);
