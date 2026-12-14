#!/usr/bin/env node
/**
 * Builds the Italian dictionary pack (public/packs/dict-it-v1.json) from two open sources:
 *  - Wiktionary, through the Kaikki.org extract of the Italian entries (CC BY-SA 4.0 and GFDL),
 *  - a word frequency list from subtitles (FrequencyWords, CC BY-SA 4.0), to keep the pack small.
 *
 * Usage: node scripts/build-dict-pack.mjs <kaikki-italian.jsonl[.gz]> <it_50k.txt> [out.json] [maxLemmas]
 *
 * Runs in GitHub Actions (.github/workflows/dict-pack.yml): the extract is about 1 GB and this
 * build environment cannot reach kaikki.org. Nothing here runs on the phone.
 */
import { createReadStream, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { dirname } from 'node:path';

const [, , kaikkiPath, freqPath, outPath = 'public/packs/dict-it-v1.json', maxArg = '15000'] = process.argv;
if (!kaikkiPath || !freqPath) {
  console.error('Usage: node scripts/build-dict-pack.mjs <kaikki.jsonl[.gz]> <it_50k.txt> [out.json] [maxLemmas]');
  process.exit(1);
}
const MAX_LEMMAS = Number(maxArg);

const POS = {
  noun: 'n', verb: 'v', adj: 'adj', adv: 'adv', prep: 'prep', conj: 'conj', pron: 'pron', det: 'det',
  article: 'art', num: 'num', intj: 'intj', name: 'name', contraction: 'part'
};
const SKIP_SENSE = new Set(['obsolete', 'archaic', 'dated', 'rare', 'dialectal', 'regional', 'vulgar', 'slang', 'offensive', 'derogatory']);
const JUNK_FORM = new Set(['table-tags', 'inflection-template', 'class', 'romanization', 'auxiliary']);

/** Frequency rank of each lower-case word (0 = most frequent). */
const rank = new Map();
readFileSync(freqPath, 'utf8')
  .split('\n')
  .forEach((line, i) => {
    const w = line.split(' ')[0]?.trim().toLowerCase();
    if (w && !rank.has(w)) rank.set(w, i);
  });

const PERSON = [
  [['first-person', 'singular'], 'I'],
  [['second-person', 'singular'], 'you'],
  [['third-person', 'singular'], 'he/she'],
  [['first-person', 'plural'], 'we'],
  [['second-person', 'plural'], 'you (plural)'],
  [['third-person', 'plural'], 'they']
];
const TENSE = [
  [['subjunctive', 'imperfect'], 'past subjunctive'],
  [['subjunctive'], 'subjunctive'],
  [['imperative'], 'imperative'],
  [['conditional'], 'conditional'],
  [['future'], 'future'],
  [['imperfect'], 'imperfect'],
  [['historic'], 'simple past'],
  [['past', 'indicative'], 'simple past'],
  [['present'], 'present']
];

/** Our grammar tag (see src/core/lang/inflect.ts and formLabel.ts) for a list of Wiktionary tags. */
export function tagFor(tags, pos) {
  const t = new Set(tags);
  const has = (list) => list.every((x) => t.has(x));
  if (pos === 'v') {
    if (t.has('gerund')) return 'gerund (-ing)';
    if (t.has('participle') && t.has('past')) return 'past participle';
    if (t.has('infinitive')) return 'infinitive';
    const tense = TENSE.find(([req]) => has(req))?.[1];
    const person = PERSON.find(([req]) => has(req))?.[1];
    if (tense && person) return `${tense}, ${person}`;
    if (tense) return tense;
    return 'listed form';
  }
  if (pos === 'n' || pos === 'adj' || pos === 'det' || pos === 'pron' || pos === 'art') {
    const g = t.has('feminine') ? 'feminine ' : t.has('masculine') ? 'masculine ' : '';
    if (t.has('plural')) return pos === 'n' ? 'plural' : `${g}plural`.trim();
    if (t.has('singular')) return pos === 'n' ? 'singular' : `${g}singular`.trim();
    if (t.has('superlative')) return 'very (superlative)';
  }
  return 'listed form';
}

const NOT_A_MEANING = /^(The name of the Latin script letter|See Category|compound of |(alternative|obsolete|archaic|apocopic|elided|plural|feminine) (form|spelling) of)/i;

/** A short English gloss: the first two current senses, each at most 60 characters. */
export function glossOf(senses) {
  const out = [];
  for (const s of senses ?? []) {
    if (s.form_of || s.alt_of) continue;
    if ((s.tags ?? []).some((x) => SKIP_SENSE.has(x))) continue;
    const g = (s.glosses ?? []).at(-1);
    if (!g || NOT_A_MEANING.test(g)) continue;
    let text = g.replace(/\s+/g, ' ').trim();
    // "Used as a copula. to be" → "to be"; "Indicates the indirect object. to" → "to"
    const usage = /^(Used|Indicates|Denotes|Expresses|Introduces)\b[^.]*\.\s+(\S.*)$/.exec(text);
    if (usage?.[2]) text = usage[2];
    else if (/^(Used|Indicates|Denotes|Expresses|Introduces)\b/.test(text)) continue;
    if (text.length > 60) text = text.slice(0, 57).replace(/[ ,;:]+\S*$/, '') + '…';
    if (!out.includes(text)) out.push(text);
    if (out.length === 2) break;
  }
  return out.join('; ');
}

function genderOf(entry) {
  for (const h of entry.head_templates ?? []) {
    const g = String(h.args?.['1'] ?? h.args?.g ?? '');
    if (/^m(?!f)/.test(g)) return 'm';
    if (/^f/.test(g)) return 'f';
  }
  const tags = new Set([...(entry.tags ?? []), ...((entry.senses ?? [])[0]?.tags ?? [])]);
  if (tags.has('masculine') && !tags.has('feminine')) return 'm';
  if (tags.has('feminine') && !tags.has('masculine')) return 'f';
  return '';
}

/** lemma key `${lemma}|${pos}` → { lemma, pos, gender, en, rank } */
const lemmas = new Map();
/** form (lower case) → [{ key, tag }] */
const forms = new Map();
const addForm = (form, key, tag) => {
  const f = form.toLowerCase();
  if (!rank.has(f)) return;
  const list = forms.get(f) ?? [];
  if (!list.some((x) => x.key === key && x.tag === tag)) list.push({ key, tag });
  forms.set(f, list);
};

const input = createReadStream(kaikkiPath);
const lines = createInterface({ input: kaikkiPath.endsWith('.gz') ? input.pipe(createGunzip()) : input, crlfDelay: Infinity });
let read = 0;
for await (const line of lines) {
  if (!line) continue;
  read++;
  let e;
  try {
    e = JSON.parse(line);
  } catch {
    continue;
  }
  if (e.lang_code && e.lang_code !== 'it') continue;
  const pos = POS[e.pos];
  if (!pos || !e.word || /\s/.test(e.word)) continue;
  // Capitalised common words ("Cosa", what's-her-name) are rare uses that crowd out the real ones.
  if (pos !== 'name' && e.word[0] !== e.word[0].toLowerCase()) continue;

  // Inflected forms: "abita" → abitare, with the grammar from the sense's tags.
  const formOf = (e.senses ?? []).filter((s) => s.form_of?.length);
  for (const s of formOf) {
    for (const f of s.form_of) {
      // Wiktionary sometimes writes "avere and (obsolete) havere": take the first word.
      const target = (f.word ?? '').replace(/\s+(and|or)$/, '').split(/\s+/)[0];
      if (!target) continue;
      addForm(e.word, `${target}|${pos}`, tagFor(s.tags ?? [], pos));
    }
  }

  const en = glossOf(e.senses);
  if (!en) continue;
  const key = `${e.word}|${pos}`;
  if (lemmas.has(key)) {
    const prev = lemmas.get(key);
    if (prev.en.length < 3) prev.en = en;
  } else {
    lemmas.set(key, { lemma: e.word, pos, gender: pos === 'n' ? genderOf(e) : '', en, rank: Infinity });
  }
  addForm(e.word, key, pos === 'v' ? 'infinitive' : 'base form');
  for (const f of e.forms ?? []) {
    if (!f.form || /\s/.test(f.form) || (f.tags ?? []).some((x) => JUNK_FORM.has(x))) continue;
    addForm(f.form, key, tagFor(f.tags ?? [], pos));
  }
}

// Rank each lemma by how often its own base form is used. A lemma met only through an inflected
// form ("anche" is also the plural of "anca", hip) goes after every lemma with a known base rank,
// so homographs do not crowd out common words.
const bestInflected = new Map();
for (const [form, list] of forms) {
  const r = rank.get(form) ?? Infinity;
  for (const { key } of list) if (r < (bestInflected.get(key) ?? Infinity)) bestInflected.set(key, r);
}
for (const [key, l] of lemmas) {
  const base = rank.get(l.lemma.toLowerCase());
  const inflected = bestInflected.get(key);
  l.rank = base !== undefined ? base : inflected !== undefined ? 50000 + inflected : Infinity;
}
const kept = [...lemmas.entries()].filter(([, l]) => Number.isFinite(l.rank)).sort((a, b) => a[1].rank - b[1].rank).slice(0, MAX_LEMMAS);
const index = new Map(kept.map(([key], i) => [key, i]));
const tagTable = [];
const tagIndex = (tag) => {
  let i = tagTable.indexOf(tag);
  if (i < 0) i = tagTable.push(tag) - 1;
  return i;
};
const outForms = {};
let formCount = 0;
for (const [form, list] of [...forms.entries()].sort((a, b) => (rank.get(a[0]) ?? 0) - (rank.get(b[0]) ?? 0))) {
  let present = list.filter((x) => index.has(x.key));
  // Drop far rarer readings of a common form ("sai" as the plural of "saio", a monk's habit).
  const best = Math.min(...present.map((x) => lemmas.get(x.key)?.rank ?? Infinity));
  present = present.filter((x) => (lemmas.get(x.key)?.rank ?? Infinity) <= Math.max(5000, best * 20));
  // A lower-case word that is also a common word ("era", "cosa") should not open a name; names
  // still resolve by their capitalised spelling at lookup time.
  if (present.some((x) => lemmas.get(x.key)?.pos !== 'name')) present = present.filter((x) => lemmas.get(x.key)?.pos !== 'name');
  // The more frequent lemma first: "era" → essere before era (the noun).
  const refs = present.map((x) => [index.get(x.key), tagIndex(x.tag)]).sort((a, b) => a[0] - b[0]);
  if (!refs.length) continue;
  outForms[form] = refs;
  formCount++;
}
const pack = {
  format: 'leggo-dict-pack',
  version: 1,
  sources: [
    { name: 'Wiktionary (via Kaikki.org)', licence: 'CC BY-SA 4.0 and GFDL', url: 'https://kaikki.org/dictionary/Italian/' },
    { name: 'FrequencyWords (OpenSubtitles 2018)', licence: 'CC BY-SA 4.0', url: 'https://github.com/hermitdave/FrequencyWords' }
  ],
  tags: tagTable,
  lemmas: kept.map(([, l]) => [l.lemma, l.pos, l.gender, l.en]),
  forms: outForms
};
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(pack));
console.log(`read ${read} entries; kept ${kept.length} lemmas and ${formCount} forms; wrote ${outPath}`);
