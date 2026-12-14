#!/usr/bin/env node
/**
 * Builds the word list that Leggo's on-device voice reads its pronunciations from. Piper's own
 * phonemizer (eSpeak NG inside the piper-tts package, the one the voice was trained with) runs here,
 * in the `voice-lexicon` workflow, and only its output (plain text) ships with the app; the app
 * never runs eSpeak. For each word in the dictionary pack and the starter stories it writes the
 * pronunciation on its own and inside a short carrier phrase, and for each story sentence the
 * pronunciation of the whole sentence, so rules for unknown words can be checked against it.
 *
 * Usage: node scripts/build-voice-lexicon.mjs <out dir> <voice.onnx>   (needs piper-tts for python3)
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const [outDir, voice] = process.argv.slice(2);
if (!outDir || !voice) {
  console.error('Usage: build-voice-lexicon.mjs <out dir> <voice.onnx>');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const WORD = /^[a-zàáèéìíîòóùú]+$/;
const words = new Set();
const pack = JSON.parse(readFileSync('public/packs/dict-it-v1.json', 'utf8'));
for (const form of Object.keys(pack.forms)) if (WORD.test(form)) words.add(form);
for (const [lemma] of pack.lemmas) if (WORD.test(lemma.toLowerCase())) words.add(lemma.toLowerCase());

const sentences = [];
for (const file of readdirSync('src/content/stories').filter((f) => f.endsWith('.json')).sort()) {
  const story = JSON.parse(readFileSync(join('src/content/stories', file), 'utf8'));
  story.chapters.forEach((chapter, ci) =>
    chapter.paragraphs.forEach((para, bi) =>
      para.forEach(([it], si) => {
        sentences.push([`${story.id}-${ci}-${bi}-${si}`, it]);
        for (const w of it.toLowerCase().split(/[^a-zàáèéìíîòóùú']+/)) {
          for (const part of w.split("'")) if (WORD.test(part)) words.add(part);
        }
      })
    )
  );
}

const list = [...words].sort();
console.log(`${list.length} words, ${sentences.length} sentences`);
// Each word alone, inside a short carrier phrase (small words lose their stress there, as in a
// sentence), and each story sentence whole.
const texts = [...list, ...list.map((w) => `${w} pane`), ...sentences.map(([, text]) => text)];
writeFileSync(join(outDir, 'texts.txt'), texts.join('\n') + '\n');
const run = spawnSync('python3', ['scripts/piper-phonemize.py', voice, join(outDir, 'texts.txt'), join(outDir, 'phonemes.jsonl')], {
  stdio: 'inherit'
});
if (run.status !== 0) process.exit(run.status ?? 1);
const results = readFileSync(join(outDir, 'phonemes.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
rmSync(join(outDir, 'texts.txt'));
rmSync(join(outDir, 'phonemes.jsonl'));

/** Tokens of one text as a string; tokens of more than one letter are kept in ⟨ ⟩ so they stay one. */
const multi = new Set();
const say = (r) =>
  r.tokens
    .map((sentence) =>
      sentence
        .map((t) => {
          if ([...t].length === 1) return t;
          multi.add(t);
          return `⟨${t}⟩`;
        })
        .join('')
        .trim()
    )
    .join(' | ');
const n = list.length;
writeFileSync(
  join(outDir, 'it-words.tsv'),
  list.map((w, i) => `${w}\t${say(results[i])}\t${say(results[n + i]).replace(/\s*pˈaː?ne[.]?$/, '')}`).join('\n') + '\n'
);
writeFileSync(
  join(outDir, 'it-sentences.tsv'),
  sentences.map(([id, text], i) => `${id}\t${text}\t${say(results[2 * n + i])}`).join('\n') + '\n'
);
console.log('Tokens of more than one letter:', [...multi].join(' ') || 'none');
console.log('Samples:');
for (const w of ['casa', 'mattina', 'caffè', 'gli', 'il', 'perché', 'zio', 'pizza', 'sciarpa', 'chiesa', 'figlio', 'giorno', 'mai']) {
  const i = list.indexOf(w);
  if (i >= 0) console.log(`  ${w}\t${say(results[i])}\t${say(results[n + i])}`);
}
for (let i = 0; i < 3; i++) console.log(`  ${sentences[i][1]}\n    ${say(results[2 * n + i])}`);
