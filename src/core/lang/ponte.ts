import src from '../../content/ponte/ponte.txt?raw';
import type { Lemma } from './dictionary';

/**
 * Ponte (F-DF-03): bridges from what you already know. Three kinds of note:
 * - arabic: the Italian word came from Arabic (from Leggo's list, still to be checked by a person);
 * - false: it looks like an English word but means something else (from the same list);
 * - cognate: it is spelt like its English meaning (worked out from the spelling, so marked as such).
 * Every note says where it comes from, and the uncertain ones say "possibly".
 */
export type PonteKind = 'arabic' | 'false' | 'cognate';

export interface PonteNote {
  kind: PonteKind;
  sure: boolean;
  en: string;
  ar: string;
  source: 'list' | 'spelling';
}

let listed: Map<string, PonteNote[]> | undefined;

export function parsePonte(text: string): Map<string, PonteNote[]> {
  const out = new Map<string, PonteNote[]>();
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [lemma = '', kind = '', sure = '', en = '', ar = ''] = line.split('|');
    if (kind !== 'arabic' && kind !== 'false') continue;
    const list = out.get(lemma) ?? [];
    list.push({ kind, sure: sure === '1', en, ar, source: 'list' });
    out.set(lemma, list);
  }
  return out;
}

function ponteList(): Map<string, PonteNote[]> {
  listed ??= parsePonte(src);
  return listed;
}

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Regular Italian → English spelling changes (nazione → nation, città → city, famoso → famous). */
const SUFFIXES: [RegExp, string][] = [
  [/zione$/, 'tion'],
  [/sione$/, 'sion'],
  [/tta$/, 'ty'],
  [/ta$/, 'ty'],
  [/mente$/, 'ly'],
  [/oso$/, 'ous'],
  [/ico$/, 'ic'],
  [/ista$/, 'ist'],
  [/ismo$/, 'ism'],
  [/ente$/, 'ent'],
  [/ante$/, 'ant'],
  [/abile$/, 'able'],
  [/ibile$/, 'ible'],
  [/are$/, 'ate'],
  [/ia$/, 'y'],
  [/io$/, 'y']
];

function englishShapes(lemma: string): string[] {
  const w = plain(lemma);
  const shapes = new Set<string>();
  for (const [re, rep] of SUFFIXES) if (re.test(w)) shapes.add(w.replace(re, rep));
  shapes.add(w.replace(/[aeio]$/, ''));
  shapes.add(w.replace(/(are|ere|ire)$/, ''));
  shapes.add(w.replace(/[aeio]$/, 'e'));
  return [...shapes].filter((s) => s.length >= 4);
}

/** True when the Italian word is spelt like one of the words of its English meaning. */
export function isCognate(lemma: Lemma): boolean {
  if (lemma.pos === 'name' || lemma.pos === 'num' || plain(lemma.lemma).length < 5) return false;
  // Glosses carry Italian examples in brackets, e.g. "(mi dispiace = I'm sorry)"; those are not English.
  const english = plain(lemma.en.replace(/\([^)]*\)/g, ' '))
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 4);
  if (!english.length) return false;
  const shapes = englishShapes(lemma.lemma);
  return english.some((e) => shapes.some((s) => e === s || (e.startsWith(s) && e.length - s.length <= 2) || (s.startsWith(e) && s.length - e.length <= 1)));
}

/** The Ponte notes for a dictionary entry, false friends first because they matter most. */
export function ponteFor(lemma: Lemma): PonteNote[] {
  const key = lemma.id.replace(/#\d+$/, '');
  const notes = [...(ponteList().get(key) ?? [])];
  if (!notes.length && lemma.ponte) notes.push({ kind: 'arabic', sure: true, en: lemma.ponte, ar: '', source: 'list' });
  if (!notes.some((n) => n.kind === 'false') && isCognate(lemma)) notes.push({ kind: 'cognate', sure: true, en: lemma.en, ar: lemma.ar, source: 'spelling' });
  const order: Record<PonteKind, number> = { false: 0, arabic: 1, cognate: 2 };
  return notes.sort((a, b) => order[a.kind] - order[b.kind]);
}

/** The kind of mark the reader's Ponte layer draws under a word, if any. */
export function ponteMark(lemma: Lemma): PonteKind | undefined {
  return ponteFor(lemma)[0]?.kind;
}

/** Every listed word, for the Ponte list in Words. */
export function listedPonte(): { lemma: string; notes: PonteNote[] }[] {
  return [...ponteList().entries()].map(([lemma, notes]) => ({ lemma, notes })).sort((a, b) => a.lemma.localeCompare(b.lemma, 'it'));
}
