import { db, nowIso, uid, type Item } from '../store/db';
import type { Sentence } from '../doc/model';
import { createCardsForItem } from './cards';

export async function saveWord(lemmaId: string, text: string, sentenceId: string, origin: Item['origin'] = 'saved'): Promise<Item> {
  const existing = await db.items.where('lemmaId').equals(lemmaId).filter((i) => !i.deletedAt).first();
  if (existing) return existing;
  const item: Item = { id: uid(), type: 'word', lemmaId, text, sentenceId, origin, createdAt: nowIso() };
  await db.transaction('rw', db.items, db.cards, db.knowledge, async () => {
    await db.items.add(item);
    await createCardsForItem(item);
    const k = await db.knowledge.get(lemmaId);
    const at = nowIso();
    if (!k) await db.knowledge.put({ lemmaId, status: 'learning', lookups: 0, firstSeenAt: at, lastSeenAt: at });
    else if (k.status === 'new') await db.knowledge.put({ ...k, status: 'learning', lastSeenAt: at });
  });
  return item;
}

export async function saveSentence(s: Sentence, origin: Item['origin'] = 'saved'): Promise<Item> {
  const existing = await db.items.where('sentenceId').equals(s.id).filter((i) => i.type === 'sentence' && !i.deletedAt).first();
  if (existing) return existing;
  const item: Item = { id: uid(), type: 'sentence', text: s.text, sentenceId: s.id, origin, createdAt: nowIso() };
  await db.transaction('rw', db.items, db.cards, async () => {
    await db.items.add(item);
    await createCardsForItem(item);
  });
  return item;
}

export async function isWordSaved(lemmaId: string): Promise<boolean> {
  return (await db.items.where('lemmaId').equals(lemmaId).filter((i) => !i.deletedAt).count()) > 0;
}

export async function deleteItem(id: string): Promise<void> {
  await db.transaction('rw', db.items, db.cards, async () => {
    await db.items.update(id, { deletedAt: nowIso() });
    await db.cards.where('itemId').equals(id).delete();
  });
}
