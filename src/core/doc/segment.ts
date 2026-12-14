import type { Token } from './model';

/**
 * Italian sentence and word segmentation.
 * Uses Intl.Segmenter where available (Safari 14.1+, Chrome, Firefox 125+), with a
 * regex fallback, then repairs splits after common Italian abbreviations.
 */

const ABBREVIATIONS = new Set([
  'sig', 'sigg', 'sig.ra', 'sigra', 'dott', 'dott.ssa', 'dr', 'prof', 'prof.ssa', 'ing', 'avv', 'arch', 'geom',
  'ecc', 'etc', 'es', 'pag', 'pagg', 'cap', 'capp', 'n', 'nr', 'num', 'vol', 'tel', 'fig', 'ca', 'cfr', 'p.es',
  'sec', 'secc', 'ss', 'v', 'vv', 'st', 'mons', 'on', 'gen', 'col', 'magg', 'ten', 'cav', 'egr', 'gent', 'spett',
  'c.a', 'a.c', 'd.c', 'u.s', 'p.s', 'n.b', 'ott', 'nov', 'dic', 'genn', 'febbr', 'apr', 'ag', 'sett'
]);

const hasSegmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl;

function rawSentences(text: string): string[] {
  if (hasSegmenter) {
    const seg = new Intl.Segmenter('it', { granularity: 'sentence' });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  const out: string[] = [];
  const re = /[^.!?…]+(?:[.!?…]+["»”’)]*\s*|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) && m[0].length > 0) out.push(m[0]);
  return out;
}

function endsWithAbbreviation(piece: string): boolean {
  const m = /(?:^|[\s(«"])([A-Za-zÀ-ÿ.]{1,10})\.\s*$/.exec(piece);
  if (!m) return false;
  const word = m[1]!.toLowerCase();
  if (ABBREVIATIONS.has(word)) return true;
  // Single capital initial such as "G. Verga"
  return /^[A-Z]$/.test(m[1]!);
}

/** Split a paragraph into sentences, keeping the exact text (trimmed). */
export function splitSentences(paragraph: string): string[] {
  const pieces = rawSentences(paragraph.replace(/\s+/g, ' ').trim());
  const merged: string[] = [];
  for (const piece of pieces) {
    const prev = merged[merged.length - 1];
    if (prev !== undefined && endsWithAbbreviation(prev)) {
      merged[merged.length - 1] = prev + piece;
    } else {
      merged.push(piece);
    }
  }
  return merged.map((s) => s.trim()).filter((s) => s.length > 0);
}

const WORD_RE = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*|\p{N}+(?:[.,]\p{N}+)*/gu;

/**
 * Tokenise a sentence into words and gaps. Elided forms stay one token
 * ("dell'acqua", "l'ho"), and are split later by the lemmatizer.
 */
export function tokenize(sentence: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  for (const m of sentence.matchAll(WORD_RE)) {
    const start = m.index!;
    if (start > last) tokens.push({ start: last, end: start, text: sentence.slice(last, start), isWord: false });
    tokens.push({ start, end: start + m[0].length, text: m[0], isWord: true });
    last = start + m[0].length;
  }
  if (last < sentence.length) tokens.push({ start: last, end: sentence.length, text: sentence.slice(last), isWord: false });
  return tokens;
}

export function countWords(text: string): number {
  return [...text.matchAll(WORD_RE)].length;
}

/** Find the word token that contains a character offset (used by tap-to-lookup). */
export function tokenAt(tokens: Token[], offset: number): Token | undefined {
  return tokens.find((t) => t.isWord && offset >= t.start && offset < t.end) ??
    tokens.find((t) => t.isWord && offset === t.end);
}
