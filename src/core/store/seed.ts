import { STARTER_VERSION } from '../../content/starter-version';
import { db } from './db';

/** Installs or updates the bundled starter library. Never touches user data. */
export async function ensureStarterLibrary(): Promise<void> {
  const current = await db.meta.get('starterVersion');
  if (current?.value === STARTER_VERSION) return;
  // The stories load only when they need writing, so later starts don't carry them.
  const { buildStarterLibrary } = await import('../../content/starter');
  const built = buildStarterLibrary();
  await db.transaction('rw', [db.books, db.chapters, db.sentences, db.leggoNotes, db.meta], async () => {
    for (const b of built) {
      const existing = await db.books.get(b.book.id);
      await db.books.put(existing ? { ...b.book, archived: existing.archived, createdAt: existing.createdAt } : b.book);
      await db.chapters.where('bookId').equals(b.book.id).delete();
      await db.chapters.bulkPut(b.chapters);
      await db.sentences.where('[bookId+chapter]').between([b.book.id, -Infinity], [b.book.id, Infinity]).delete();
      await db.sentences.bulkPut(b.sentences);
      await db.leggoNotes.where('bookId').equals(b.book.id).delete();
      await db.leggoNotes.bulkPut(Object.entries(b.notes).map(([sentenceId, n]) => ({ sentenceId, bookId: b.book.id, ...n })));
    }
    await db.meta.put({ key: 'starterVersion', value: STARTER_VERSION });
  });
}
