import { db } from '../store/db';

export interface WeekStats {
  sentencesRead: number;
  wordsLookedUp: number;
  wordsSaved: number;
}

/** Honest numbers for the last 7 days. No streaks. */
export async function weekStats(now = new Date()): Promise<WeekStats> {
  const since = new Date(now.getTime() - 7 * 86400000).toISOString();
  const encounters = await db.encounters.where('at').aboveOrEqual(since).toArray();
  const seen = new Set<string>();
  const looked = new Set<string>();
  for (const e of encounters) {
    if (e.kind === 'seen') seen.add(e.sentenceId);
    if (e.kind === 'lookup' && e.lemmaId) looked.add(e.lemmaId);
  }
  const wordsSaved = await db.items.where('createdAt').aboveOrEqual(since).filter((i) => i.type === 'word' && !i.deletedAt).count();
  return { sentencesRead: seen.size, wordsLookedUp: looked.size, wordsSaved };
}
