import { db, nowIso, uid, type Highlight } from '../store/db';

export async function setHighlight(bookId: string, sentenceId: string, colour: Highlight['colour'] | null): Promise<void> {
  const existing = await db.highlights.where('sentenceId').equals(sentenceId).first();
  if (!colour) {
    if (existing) await db.highlights.delete(existing.id);
    return;
  }
  await db.highlights.put({ id: existing?.id ?? uid(), bookId, sentenceId, colour, createdAt: existing?.createdAt ?? nowIso() });
}

export async function toggleBookmark(bookId: string, sentenceId: string): Promise<boolean> {
  const existing = await db.bookmarks.where('sentenceId').equals(sentenceId).first();
  if (existing) {
    await db.bookmarks.delete(existing.id);
    return false;
  }
  await db.bookmarks.add({ id: uid(), bookId, sentenceId, createdAt: nowIso() });
  return true;
}

export async function saveNote(bookId: string, sentenceId: string, text: string): Promise<void> {
  const existing = await db.notes.where('sentenceId').equals(sentenceId).first();
  const trimmed = text.trim();
  if (!trimmed) {
    if (existing) await db.notes.delete(existing.id);
    return;
  }
  const at = nowIso();
  await db.notes.put({ id: existing?.id ?? uid(), bookId, sentenceId, text: trimmed, createdAt: existing?.createdAt ?? at, updatedAt: at });
}
