import type { Dictionary } from '../lang/dictionary';
import { annotate } from './engine';
import { PATTERNS, type LensId, type Pattern } from './patterns';

export { LENSES, PATTERNS, type LensId, type Pattern } from './patterns';

/** One grammar point found in a sentence: the pattern and where its words start in the text. */
export interface GrammarHit {
  pattern: Pattern;
  /** Character offsets in the sentence of each word the pattern covers. */
  starts: number[];
  /** The covered words, as written. */
  words: string[];
}

const ORDER = new Map(PATTERNS.map((p, i) => [p.id, i]));

/**
 * Every grammar point in a sentence, once per pattern and place. A match that only repeats part
 * of a longer match of the same pattern is dropped.
 */
export function grammarOf(dict: Dictionary, text: string, patterns: readonly Pattern[] = PATTERNS): GrammarHit[] {
  const ws = annotate(dict, text);
  const out: GrammarHit[] = [];
  for (const p of patterns) {
    const ms = p.find(ws).map((m) => [...new Set(m)].sort((a, b) => a - b));
    const kept = ms.filter((m, k) => !ms.some((o, j) => j !== k && covers(o, m) && (o.length > m.length || j < k)));
    for (const m of kept) out.push({ pattern: p, starts: m.map((i) => ws[i]!.start), words: m.map((i) => ws[i]!.text) });
  }
  return out.sort((a, b) => a.starts[0]! - b.starts[0]! || ORDER.get(a.pattern.id)! - ORDER.get(b.pattern.id)!);
}

/** Character offsets of the words a lens tints in a sentence. */
export function lensStarts(dict: Dictionary, text: string, lens: LensId): Set<number> {
  const out = new Set<number>();
  for (const h of grammarOf(dict, text, PATTERNS.filter((p) => p.lens === lens))) for (const s of h.starts) out.add(s);
  return out;
}

function covers(big: number[], small: number[]): boolean {
  return small.every((i) => big.includes(i));
}
