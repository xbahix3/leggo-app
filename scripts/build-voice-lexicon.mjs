#!/usr/bin/env node
/**
 * Builds the word list that Leggo's on-device voice reads its pronunciations from. eSpeak NG runs
 * here, in the `voice-lexicon` workflow, and only its output (plain text) ships with the app; the
 * app never runs eSpeak. For each word in the dictionary pack and the starter stories it writes the
 * pronunciation on its own and inside a short carrier phrase, and for each story sentence the
 * pronunciation of the whole sentence, so rules for unknown words can be checked against it.
 *
 * Usage: node scripts/build-voice-lexicon.mjs <out dir>   (needs espeak-ng on the PATH)
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { cpus } from 'node:os';

const outDir = process.argv[2];
if (!outDir) {
  console.error('Usage: build-voice-lexicon.mjs <out dir>');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
console.log(spawnSync('espeak-ng', ['--version'], { encoding: 'utf8' }).stdout.trim());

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

function espeak(text) {
  return new Promise((resolve) => {
    const p = spawn('espeak-ng', ['-v', 'it', '-q', '--ipa', text]);
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.on('close', () => resolve(out.trim().replace(/\s*\n\s*/g, ' | ')));
  });
}

async function pool(items, fn, n = cpus().length * 2) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i]);
      }
    })
  );
  return results;
}

const list = [...words].sort();
console.log(`${list.length} words, ${sentences.length} sentences`);
const alone = await pool(list, (w) => espeak(w));
const carried = await pool(list, (w) => espeak(`${w} pane`));
writeFileSync(
  join(outDir, 'it-words.tsv'),
  list.map((w, i) => `${w}\t${alone[i]}\t${carried[i].replace(/\s*pˈaːne$/, '')}`).join('\n') + '\n'
);
const said = await pool(sentences, ([, text]) => espeak(text));
writeFileSync(join(outDir, 'it-sentences.tsv'), sentences.map(([id, text], i) => `${id}\t${text}\t${said[i]}`).join('\n') + '\n');
console.log('Samples:');
for (const w of ['casa', 'mattina', 'caffè', 'gli', 'il', 'perché', 'zio', 'pizza', 'sciarpa', 'chiesa', 'figlio', 'giorno']) {
  const i = list.indexOf(w);
  if (i >= 0) console.log(`  ${w}\t${alone[i]}\t${carried[i]}`);
}
for (let i = 0; i < 3; i++) console.log(`  ${sentences[i][1]}\n    ${said[i]}`);
