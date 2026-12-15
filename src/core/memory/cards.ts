import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs';
import { db, type CardRow, type Item, type Knowledge } from '../store/db';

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
  await db.transaction('rw', [db.cards, db.reviewLogs, db.items, db.knowledge], async () => {
    await db.cards.put(updated);
    await db.reviewLogs.add({ cardId: row.id, rating: grade, at: now.toISOString(), durationMs });
    const lemmaId = (await db.items.get(row.itemId))?.lemmaId;
    if (lemmaId) await updateKnowledge(lemmaId, updated, grade, now);
  });
  return updated;
}

/** A word counts as known once a card for it is in review with at least three weeks' stability. */
export const KNOWN_STABILITY_DAYS = 21;

async function updateKnowledge(lemmaId: string, card: CardRow, grade: Grade, now: Date): Promise<void> {
  const k = await db.knowledge.get(lemmaId);
  if (k?.status === 'ignored') return;
  const at = now.toISOString();
  const known = card.state === 2 && card.stability >= KNOWN_STABILITY_DAYS && grade !== Rating.Again;
  const next: Knowledge = k
    ? { ...k, lastSeenAt: at, status: known ? 'known' : grade === Rating.Again || k.status === 'new' ? 'learning' : k.status }
    : { lemmaId, status: known ? 'known' : 'learning', lookups: 0, firstSeenAt: at, lastSeenAt: at };
  if (known) {
    next.knownSource = 'review';
    next.knownAt ??= at;
  }
  else if (next.status === 'learning') delete next.knownSource;
  await db.knowledge.put(next);
}
