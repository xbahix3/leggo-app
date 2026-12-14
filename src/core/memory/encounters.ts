import { db, nowIso, type Encounter } from '../store/db';

/** Records what you meet while reading and listening. Feeds the zero-tap deck and honest progress. */
export async function recordEncounter(e: Omit<Encounter, 'id' | 'at'>): Promise<void> {
  try {
    await db.encounters.add({ ...e, at: nowIso() });
    if (e.lemmaId && e.kind === 'lookup') {
      const k = await db.knowledge.get(e.lemmaId);
      const at = nowIso();
      await db.knowledge.put(
        k
          ? { ...k, lookups: k.lookups + 1, lastSeenAt: at, status: k.status === 'new' ? 'learning' : k.status }
          : { lemmaId: e.lemmaId, status: 'learning', lookups: 1, firstSeenAt: at, lastSeenAt: at }
      );
    }
  } catch {
    // Recording is best-effort; reading never fails because of it.
  }
}
