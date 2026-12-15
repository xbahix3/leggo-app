import { db, nowIso, uid, type Encounter, type Item } from '../store/db';
import type { Dictionary } from '../lang/dictionary';
import { createCardsForItem } from './cards';

/**
 * The zero-tap deck (F-ME-01): what you looked up twice, slowed down or marked becomes a review
 * item by itself. You only ever delete, and a deleted word or sentence never comes back on its own.
 */

/** New automatic items allowed per day, so a long reading session doesn't flood review. */
export const DAILY_NEW_CAP = 20;
/** Two lookups closer than this count once (the sheet reopening, a double tap). */
const SAME_LOOKUP_MS = 30_000;

export interface DeckCandidate {
  type: 'word' | 'sentence';
  lemmaId?: string;
  text: string;
  sentenceId: string;
  origin: Item['origin'];
  /** When the rule first matched, for ordering: oldest first. */
  at: string;
}

/**
 * Pure rules over encounters. `taken` holds every lemma id and sentence id that already has an
 * item, deleted ones included, which is what makes a deletion permanent.
 */
export function deckCandidates(
  encounters: Encounter[],
  dict: Dictionary,
  taken: { lemmas: Set<string>; sentences: Set<string> },
  known: Set<string>,
  sentenceText: (id: string) => string | undefined
): DeckCandidate[] {
  const out: DeckCandidate[] = [];
  const lookups = new Map<string, { count: number; last: number; sentenceId: string; at: string }>();
  for (const e of [...encounters].sort((x, y) => x.at.localeCompare(y.at))) {
    if (e.kind === 'lookup' && e.lemmaId) {
      const t = Date.parse(e.at);
      const prev = lookups.get(e.lemmaId);
      if (!prev) lookups.set(e.lemmaId, { count: 1, last: t, sentenceId: e.sentenceId, at: e.at });
      else if (t - prev.last >= SAME_LOOKUP_MS) lookups.set(e.lemmaId, { count: prev.count + 1, last: t, sentenceId: e.sentenceId, at: e.at });
      else prev.last = t;
    }
  }
  for (const [lemmaId, l] of lookups) {
    if (l.count < 2 || taken.lemmas.has(lemmaId) || known.has(lemmaId)) continue;
    const lemma = dict.lemmas.get(lemmaId);
    if (!lemma || lemma.pos === 'name' || lemma.pos === 'num') continue;
    out.push({ type: 'word', lemmaId, text: lemma.lemma, sentenceId: l.sentenceId, origin: 'auto', at: l.at });
  }
  const sentences = new Map<string, DeckCandidate>();
  for (const e of encounters) {
    if (e.kind !== 'slowReplay' && e.kind !== 'mark') continue;
    if (taken.sentences.has(e.sentenceId)) continue;
    const text = sentenceText(e.sentenceId);
    if (!text) continue;
    const prev = sentences.get(e.sentenceId);
    if (!prev || e.at < prev.at) sentences.set(e.sentenceId, { type: 'sentence', text, sentenceId: e.sentenceId, origin: e.kind === 'mark' ? 'segna' : 'auto', at: e.at });
  }
  out.push(...sentences.values());
  return out.sort((x, y) => x.at.localeCompare(y.at));
}

function startOfDay(now: Date): string {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

/** Turns new matches into items with cards, within the daily cap. Returns how many were added. */
export async function refreshDeck(dict: Dictionary, now = new Date()): Promise<number> {
  const [encounters, items, knowledge] = await Promise.all([
    db.encounters.where('kind').anyOf('lookup', 'slowReplay', 'mark').toArray(),
    db.items.toArray(),
    db.knowledge.where('status').anyOf('known', 'ignored').primaryKeys()
  ]);
  const taken = {
    lemmas: new Set(items.flatMap((i) => (i.lemmaId ? [i.lemmaId] : []))),
    sentences: new Set(items.filter((i) => i.type === 'sentence').map((i) => i.sentenceId))
  };
  const sentenceIds = [...new Set(encounters.filter((e) => e.kind !== 'lookup').map((e) => e.sentenceId))];
  const texts = new Map((await db.sentences.bulkGet(sentenceIds)).flatMap((s) => (s ? [[s.id, s.text] as const] : [])));
  const candidates = deckCandidates(encounters, dict, taken, new Set(knowledge), (id) => texts.get(id));
  const today = startOfDay(now);
  const addedToday = items.filter((i) => i.origin !== 'saved' && i.createdAt >= today).length;
  const room = Math.max(0, DAILY_NEW_CAP - addedToday);
  const take = candidates.slice(0, room);
  if (!take.length) return 0;
  await db.transaction('rw', db.items, db.cards, async () => {
    for (const c of take) {
      const item: Item = {
        id: uid(),
        type: c.type,
        text: c.text,
        sentenceId: c.sentenceId,
        origin: c.origin,
        createdAt: nowIso(),
        ...(c.lemmaId ? { lemmaId: c.lemmaId } : {})
      };
      await db.items.add(item);
      await createCardsForItem(item, now);
    }
  });
  return take.length;
}

/** Items the deck made that you haven't reviewed yet: "New from your reading". */
export async function newFromReading(): Promise<Item[]> {
  const items = await db.items.where('origin').anyOf('auto', 'segna').filter((i) => !i.deletedAt).toArray();
  const out: Item[] = [];
  for (const i of items) {
    const reviewed = await db.cards.where('itemId').equals(i.id).filter((c) => c.reps > 0).count();
    if (!reviewed) out.push(i);
  }
  return out.sort((x, y) => y.createdAt.localeCompare(x.createdAt));
}
