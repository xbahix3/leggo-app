import { db, type Knowledge } from '../store/db';
import type { Dictionary } from '../lang/dictionary';
import type { Level } from '../doc/model';
import { tokenize } from '../doc/segment';
import { analyse } from '../lang/lemmatize';

/**
 * Chapter familiarity (DATA_MODEL.md §3): the share of words in a chapter whose lemma you know or
 * are learning. Names and numbers are left out. Words below your chosen level count as familiar
 * (an inference, marked as such), so a new reader doesn't start at 0%.
 */
export interface Coverage {
  words: number;
  familiar: number;
  /** Distinct lemmas you haven't met yet. */
  newLemmas: number;
  ratio: number;
}

const ORDER: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function isFamiliar(lemmaId: string, dict: Dictionary, knowledge: Map<string, Knowledge['status']>, level: Level): boolean {
  const status = knowledge.get(lemmaId);
  if (status === 'known' || status === 'learning') return true;
  if (status === 'ignored') return false;
  const lemma = dict.lemmas.get(lemmaId);
  return Boolean(lemma && ORDER.indexOf(lemma.level as Level) >= 0 && ORDER.indexOf(lemma.level as Level) < ORDER.indexOf(level));
}

export function coverageOf(texts: string[], dict: Dictionary, knowledge: Map<string, Knowledge['status']>, level: Level): Coverage {
  let words = 0;
  let familiar = 0;
  const unseen = new Set<string>();
  for (const text of texts)
    for (const t of tokenize(text)) {
      if (!t.isWord || /^\d/.test(t.text)) continue;
      const first = analyse(dict, t.text).candidates[0];
      if (first && (first.lemma.pos === 'name' || first.lemma.pos === 'num')) continue;
      words++;
      if (first && isFamiliar(first.lemma.id, dict, knowledge, level)) familiar++;
      else unseen.add(first?.lemma.id ?? t.text.toLowerCase());
    }
  return { words, familiar, newLemmas: unseen.size, ratio: words ? familiar / words : 0 };
}

export async function chapterCoverage(bookId: string, chapter: number, dict: Dictionary, level: Level): Promise<Coverage> {
  const [sentences, knowledge] = await Promise.all([
    db.sentences.where('[bookId+chapter]').equals([bookId, chapter]).toArray(),
    db.knowledge.toArray()
  ]);
  return coverageOf(sentences.map((s) => s.text), dict, new Map(knowledge.map((k) => [k.lemmaId, k.status])), level);
}
