#!/usr/bin/env node
/**
 * Turns the voice-lexicon workflow's output into the list the app ships (public/voice/it-lexicon.txt):
 * one word per line, a tab, then Piper's pronunciation of it (eSpeak NG inside piper-tts) in a
 * phrase, so little words like "di" and "che" come out unstressed, as in speech. ⟨aʊ⟩ marks one
 * phoneme of two letters. Words read as English are left to the app's spelling rules.
 *
 * Usage: node scripts/import-voice-lexicon.mjs <it-words.tsv> <out file>
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('Usage: import-voice-lexicon.mjs <it-words.tsv> <out file>');
  process.exit(2);
}
const lines = [];
let skipped = 0;
for (const row of readFileSync(input, 'utf8').split('\n')) {
  const [word, alone, carried] = row.split('\t');
  if (!word) continue;
  const inPhrase = (carried ?? '').replace(/\s*pˈaː?ne$/, '').trim();
  const ipa = inPhrase && !inPhrase.includes(' ') ? inPhrase : alone;
  if (!ipa || /[()\s|]/.test(ipa)) {
    skipped++;
    continue;
  }
  lines.push(`${word}\t${ipa}`);
}
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, lines.join('\n') + '\n');
console.log(`${lines.length} words written, ${skipped} left to the spelling rules`);
