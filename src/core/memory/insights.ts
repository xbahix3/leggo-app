import { db } from '../store/db';
import { timeSince, weeklyMinutes } from './activity';

/**
 * The progress page (F-TD-02). Every line is a count of something that happened on this phone;
 * there are no streaks, scores or targets, and nothing is shown until there is data behind it.
 */
export interface Progress {
  week: { readMinutes: number; listenMinutes: number; sentencesRead: number };
  weeks: { start: string; read: number; listen: number }[];
  chaptersFinished: number;
  booksFinished: { id: string; title: string }[];
  wordsKnown: number;
  wordsLearning: number;
  knownByWeek: { start: string; count: number }[];
  /** Share of review answers that weren't "Again", last 30 days, and how many answers. */
  recall: { share: number; answers: number } | null;
  /** Words you looked up three or more times that you now know. */
  conquered: { lemmaId: string; lookups: number }[];
  /** Words you keep looking up and haven't learnt yet. */
  struggling: { lemmaId: string; lookups: number }[];
}

const DAY = 86400000;

export async function progress(now = new Date()): Promise<Progress> {
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const [time, weeks, seenRows, knowledge, logs, books, chapters, snaps, lookupRows] = await Promise.all([
    timeSince(weekAgo),
    weeklyMinutes(8, now),
    db.encounters.where('at').aboveOrEqual(weekAgo.toISOString()).filter((e) => e.kind === 'seen').toArray(),
    db.knowledge.toArray(),
    db.reviewLogs.where('at').aboveOrEqual(new Date(now.getTime() - 30 * DAY).toISOString()).toArray(),
    db.books.toArray(),
    db.chapters.toArray(),
    db.meta.where('key').startsWith('firstRead:').toArray(),
    db.encounters.where('kind').equals('lookup').toArray()
  ]);

  const finishedByBook = new Map<string, number>();
  for (const r of snaps) {
    const rest = r.key.slice('firstRead:'.length);
    const bookId = rest.slice(0, rest.lastIndexOf(':'));
    finishedByBook.set(bookId, (finishedByBook.get(bookId) ?? 0) + 1);
  }
  const chapterCount = new Map<string, number>();
  for (const c of chapters) chapterCount.set(c.bookId, (chapterCount.get(c.bookId) ?? 0) + 1);
  const booksFinished = books.filter((b) => (finishedByBook.get(b.id) ?? 0) >= (chapterCount.get(b.id) ?? Infinity)).map((b) => ({ id: b.id, title: b.title }));

  const start = new Date(now.getTime() - 8 * 7 * DAY);
  const knownByWeek = Array.from({ length: 8 }, (_, i) => ({ start: new Date(start.getTime() + i * 7 * DAY).toISOString(), count: 0 }));
  for (const k of knowledge) {
    if (k.status !== 'known' || !k.knownAt) continue;
    const i = Math.floor((Date.parse(k.knownAt) - start.getTime()) / (7 * DAY));
    const slot = knownByWeek[i];
    if (slot) slot.count++;
  }

  // Lookups counted from the record of lookups, one per sentence, so re-opening the same sheet isn't counted twice.
  const lookups = new Map<string, Set<string>>();
  for (const e of lookupRows) {
    if (!e.lemmaId) continue;
    const set = lookups.get(e.lemmaId) ?? new Set<string>();
    set.add(`${e.sentenceId}|${e.at.slice(0, 10)}`);
    lookups.set(e.lemmaId, set);
  }
  const status = new Map(knowledge.map((k) => [k.lemmaId, k.status]));
  const conquered: Progress['conquered'] = [];
  const struggling: Progress['struggling'] = [];
  for (const [lemmaId, set] of lookups) {
    if (set.size < 3) continue;
    const st = status.get(lemmaId);
    if (st === 'known') conquered.push({ lemmaId, lookups: set.size });
    else if (st !== 'ignored') struggling.push({ lemmaId, lookups: set.size });
  }
  conquered.sort((a, b) => b.lookups - a.lookups);
  struggling.sort((a, b) => b.lookups - a.lookups);

  return {
    week: { readMinutes: Math.round(time.readSeconds / 60), listenMinutes: Math.round(time.listenSeconds / 60), sentencesRead: new Set(seenRows.map((e) => e.sentenceId)).size },
    weeks,
    chaptersFinished: snaps.length,
    booksFinished,
    wordsKnown: knowledge.filter((k) => k.status === 'known').length,
    wordsLearning: knowledge.filter((k) => k.status === 'learning').length,
    knownByWeek,
    recall: logs.length ? { share: logs.filter((l) => l.rating > 1).length / logs.length, answers: logs.length } : null,
    conquered: conquered.slice(0, 10),
    struggling: struggling.slice(0, 10)
  };
}
