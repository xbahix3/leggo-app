import { db, nowIso, type LexiconEntry } from '../store/db';

/** The words to read differently for a book: its own entries, then the global ones it doesn't override. */
export async function lexiconFor(bookId?: string): Promise<LexiconEntry[]> {
  const global = await db.lexicon.where('scope').equals('global').toArray();
  if (!bookId) return global;
  const own = await db.lexicon.where('scope').equals(bookId).toArray();
  const ownTerms = new Set(own.map((e) => e.term.toLowerCase()));
  return [...own, ...global.filter((e) => !ownTerms.has(e.term.toLowerCase()))];
}

export async function saveLexiconEntry(scope: string, term: string, spoken: string): Promise<void> {
  const t = term.trim();
  const s = spoken.trim();
  if (!t || !s) return;
  await db.lexicon.put({ scope, term: t, spoken: s, updatedAt: nowIso() });
}

export async function deleteLexiconEntry(scope: string, term: string): Promise<void> {
  await db.lexicon.delete([scope, term]);
}
