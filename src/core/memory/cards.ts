import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs';
import { db, nowIso, type CardRow, type Item } from '../store/db';

/** FSRS scheduling (ts-fsrs, MIT). Cards come only from items you saved or marked. */
const scheduler = fsrs(generatorParameters({ enable_fuzz: true, request_retention: 0.9 }));

function toRow(id: string, itemId: string, kind: CardRow['kind'], c: Card): CardRow {
  return {
    id,
    itemId,
    kind,
    due: c.due.toISOString(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsedDays: c.elapsed_days,
    scheduledDays: c.scheduled_days,
    learningSteps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    ...(c.last_review ? { lastReview: c.last_review.toISOString() } : {})
  };
}

function fromRow(r: CardRow): Card {
  return {
    due: new Date(r.due),
    stability: r.stability,
    difficulty: r.difficulty,
    elapsed_days: r.elapsedDays,
    scheduled_days: r.scheduledDays,
    learning_steps: r.learningSteps,
    reps: r.reps,
    lapses: r.lapses,
    state: r.state,
    ...(r.lastReview ? { last_review: new Date(r.lastReview) } : {})
  } as Card;
}

export async function createCardsForItem(item: Item, now = new Date()): Promise<void> {
  const kinds: CardRow['kind'][] = item.type === 'word' ? ['meaning', 'cloze'] : ['listen'];
  await db.cards.bulkPut(kinds.map((k) => toRow(`${item.id}:${k}`, item.id, k, createEmptyCard(now))));
}

export async function dueCards(now = new Date(), limit = 50): Promise<CardRow[]> {
  return db.cards.where('due').belowOrEqual(now.toISOString()).limit(limit).toArray();
}

/**
 * How many cards are due, for live views. It also reads the card count, so a live query runs
 * again when a card is added: a new card is due at a moment after the earlier query's "now",
 * which that query's range alone would not notice.
 */
export async function dueCount(now = new Date(), limit = 500): Promise<number> {
  await db.cards.count();
  return (await dueCards(now, limit)).length;
}

export const GRADES = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const;

export async function gradeCard(row: CardRow, grade: Grade, durationMs: number, now = new Date()): Promise<CardRow> {
  const result = scheduler.next(fromRow(row), now, grade);
  const updated = toRow(row.id, row.itemId, row.kind, result.card);
  await db.transaction('rw', db.cards, db.reviewLogs, async () => {
    await db.cards.put(updated);
    await db.reviewLogs.add({ cardId: row.id, rating: grade, at: nowIso(), durationMs });
  });
  return updated;
}
