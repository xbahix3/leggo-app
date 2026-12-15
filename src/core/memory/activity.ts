import { db, type Mode } from '../store/db';

/**
 * Reading and listening time (F-TD-02). The reader adds time only while the page is visible and
 * you touched or scrolled it in the last minute; the player adds time only while it plays.
 * A gap of more than two minutes starts a new session.
 */
const JOIN_GAP_MS = 2 * 60_000;

export async function logActivity(bookId: string, mode: Mode, seconds: number, sentencesCovered = 0, now = new Date()): Promise<void> {
  if (seconds <= 0) return;
  const end = now.toISOString();
  await db.transaction('rw', db.sessions, async () => {
    const last = await db.sessions.where('bookId').equals(bookId).filter((s) => s.mode === mode).reverse().sortBy('endedAt').then((r) => r[0]);
    if (last && now.getTime() - Date.parse(last.endedAt) <= JOIN_GAP_MS) {
      await db.sessions.update(last.id!, { endedAt: end, sentencesCovered: last.sentencesCovered + sentencesCovered, seconds: (last.seconds ?? 0) + seconds });
    } else {
      await db.sessions.add({ bookId, mode, startedAt: new Date(now.getTime() - seconds * 1000).toISOString(), endedAt: end, sentencesCovered, seconds });
    }
  });
}

export interface TimeTotals {
  readSeconds: number;
  listenSeconds: number;
}

export async function timeSince(since: Date): Promise<TimeTotals> {
  const rows = await db.sessions.filter((s) => s.endedAt >= since.toISOString()).toArray();
  let readSeconds = 0;
  let listenSeconds = 0;
  for (const s of rows) {
    const secs = s.seconds ?? Math.max(0, (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000);
    if (s.mode === 'read') readSeconds += secs;
    else listenSeconds += secs;
  }
  return { readSeconds, listenSeconds };
}

/** Minutes of reading and listening per week, oldest first, for the last `weeks` weeks. */
export async function weeklyMinutes(weeks: number, now = new Date()): Promise<{ start: string; read: number; listen: number }[]> {
  const start = new Date(now.getTime() - weeks * 7 * 86400000);
  const rows = await db.sessions.filter((s) => s.endedAt >= start.toISOString()).toArray();
  const out = Array.from({ length: weeks }, (_, i) => ({ start: new Date(start.getTime() + i * 7 * 86400000).toISOString(), read: 0, listen: 0 }));
  for (const s of rows) {
    const i = Math.min(weeks - 1, Math.floor((Date.parse(s.endedAt) - start.getTime()) / (7 * 86400000)));
    const slot = out[i];
    if (!slot) continue;
    const mins = (s.seconds ?? 0) / 60;
    if (s.mode === 'read') slot.read += mins;
    else slot.listen += mins;
  }
  return out;
}
