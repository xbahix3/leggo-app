import { db, type CardRow } from '../store/db';
import type { Dictionary } from '../lang/dictionary';
import { tokenize } from '../doc/segment';
import { analyse } from '../lang/lemmatize';

/**
 * The review queue (F-ME-02). Due cards, oldest first, with cards for words in the chapters you're
 * about to read moved to the front. After a long break the backlog is capped per day, so coming
 * back never means hundreds of cards.
 */
export const DAILY_REVIEW_CAP = 50;
export const SESSION_SIZE = 15;

export function orderQueue(due: CardRow[], focusItems: Set<string>, room: number): CardRow[] {
  return [...due]
    .sort((a, b) => Number(focusItems.has(b.itemId)) - Number(focusItems.has(a.itemId)) || a.due.localeCompare(b.due))
    .slice(0, Math.max(0, room));
}

function startOfDay(now: Date): string {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

/** Lemmas in the chapter you're on and the one after, in the book you opened last. */
export async function upcomingLemmas(dict: Dictionary): Promise<Set<string>> {
  const last = (await db.positions.toArray()).sort((a, b) => b.at.localeCompare(a.at))[0];
  const out = new Set<string>();
  if (!last) return out;
  const chapter = Number(last.sentenceId.split(':')[1] ?? 0);
  for (const c of [chapter, chapter + 1]) {
    const sentences = await db.sentences.where('[bookId+chapter]').equals([last.bookId, c]).toArray();
    for (const s of sentences)
      for (const t of tokenize(s.text)) if (t.isWord) for (const cand of analyse(dict, t.text).candidates) out.add(cand.lemma.id);
  }
  return out;
}

/** Cards reviewed today, counted once each. */
async function reviewedToday(now: Date): Promise<number> {
  const logs = await db.reviewLogs.where('at').aboveOrEqual(startOfDay(now)).toArray();
  return new Set(logs.map((l) => l.cardId)).size;
}

/** The cards for one session: at most SESSION_SIZE, within what is left of today's cap. */
export async function buildSession(dict: Dictionary, now = new Date(), size = SESSION_SIZE): Promise<CardRow[]> {
  const due = await db.cards.where('due').belowOrEqual(now.toISOString()).toArray();
  if (!due.length) return [];
  const live = new Set((await db.items.bulkGet([...new Set(due.map((c) => c.itemId))])).flatMap((i) => (i && !i.deletedAt ? [i] : [])).map((i) => i.id));
  const lemmas = await upcomingLemmas(dict);
  const focus = new Set(
    (await db.items.where('lemmaId').anyOf([...lemmas]).toArray()).map((i) => i.id)
  );
  const room = Math.min(size, DAILY_REVIEW_CAP - (await reviewedToday(now)));
  return orderQueue(due.filter((c) => live.has(c.itemId)), focus, room);
}

/** How many cards a session would offer now, within today's cap. */
export async function sessionCount(now = new Date()): Promise<number> {
  await db.cards.count();
  const due = await db.cards.where('due').belowOrEqual(now.toISOString()).count();
  return Math.min(due, Math.max(0, DAILY_REVIEW_CAP - (await reviewedToday(now))));
}
