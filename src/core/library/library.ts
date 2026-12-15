import { db, nowIso, uid, type Collection } from '../store/db';
import type { BuiltBook } from '../../content/starter';
import type { Book } from '../doc/model';

/** Library organisation (F-IM-05): saving imports, collections, archive, delete and storage. */

export interface KeepOriginal {
  name: string;
  mime: string;
  blob?: Blob;
  pages?: Blob[];
}

/** Writes an imported book in one transaction, so a failed import leaves nothing behind. */
export async function saveImported(built: BuiltBook, extras: { cover?: Blob; original?: KeepOriginal }): Promise<string> {
  const id = built.book.id;
  // Read the files into bytes before the transaction: awaiting anything else inside it would end it.
  const cover = extras.cover ? { bookId: id, data: await extras.cover.arrayBuffer(), mime: extras.cover.type || 'image/jpeg' } : null;
  const o = extras.original;
  const data = o?.blob ? await o.blob.arrayBuffer() : undefined;
  const pages = o?.pages ? await Promise.all(o.pages.map((p) => p.arrayBuffer())) : undefined;
  await db.transaction('rw', [db.books, db.chapters, db.sentences, db.covers, db.sourceFiles], async () => {
    await db.books.put(built.book);
    await db.chapters.bulkPut(built.chapters);
    await db.sentences.bulkPut(built.sentences);
    if (cover) await db.covers.put(cover);
    if (o) {
      const bytes = (data?.byteLength ?? 0) + (pages ?? []).reduce((n, p) => n + p.byteLength, 0);
      await db.sourceFiles.put({ bookId: id, name: o.name, mime: o.mime, bytes, ...(data ? { data } : {}), ...(pages ? { pages } : {}), createdAt: nowIso() });
    }
  });
  return id;
}

/**
 * Removes a book and everything tied to its pages: positions, marks, notes, audio and the
 * original file. Words you saved from it stay in review, with the sentences they were saved in.
 */
export async function deleteBook(bookId: string): Promise<void> {
  const stores = [db.books, db.chapters, db.sentences, db.positions, db.highlights, db.notes, db.bookmarks, db.audio, db.covers, db.sourceFiles, db.encounters, db.items, db.lexicon];
  await db.transaction('rw', stores, async () => {
    const kept = new Set((await db.items.filter((i) => i.sentenceId.startsWith(`${bookId}:`) && !i.deletedAt).toArray()).map((i) => i.sentenceId));
    await db.sentences.where('[bookId+chapter]').between([bookId, -Infinity], [bookId, Infinity]).filter((s) => !kept.has(s.id)).delete();
    await db.chapters.where('bookId').equals(bookId).delete();
    for (const t of [db.highlights, db.notes, db.bookmarks, db.audio, db.encounters]) await t.where('bookId').equals(bookId).delete();
    await db.positions.where('bookId').equals(bookId).delete();
    await db.lexicon.where('scope').equals(bookId).delete();
    await db.covers.delete(bookId);
    await db.sourceFiles.delete(bookId);
    await db.books.delete(bookId);
  });
}

export async function setArchived(bookId: string, archived: boolean): Promise<void> {
  await db.books.update(bookId, { archived, updatedAt: nowIso() });
}

export async function createCollection(name: string): Promise<Collection> {
  const c: Collection = { id: uid(), name: name.trim(), createdAt: nowIso() };
  await db.collections.add(c);
  return c;
}

export async function deleteCollection(id: string): Promise<void> {
  await db.transaction('rw', [db.collections, db.books], async () => {
    await db.collections.delete(id);
    await db.books.toCollection().modify((b: Book) => {
      if (b.collectionIds?.includes(id)) b.collectionIds = b.collectionIds.filter((x) => x !== id);
    });
  });
}

export async function setInCollection(bookId: string, collectionId: string, on: boolean): Promise<void> {
  await db.books.where('id').equals(bookId).modify((b: Book) => {
    const set = new Set(b.collectionIds ?? []);
    if (on) set.add(collectionId);
    else set.delete(collectionId);
    b.collectionIds = [...set];
  });
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Title and author search that ignores accents and case. */
export function matchesQuery(book: Pick<Book, 'title' | 'author'>, query: string): boolean {
  const q = fold(query.trim());
  if (!q) return true;
  return fold(`${book.title} ${book.author}`).includes(q);
}

export interface BookStorage {
  bookId: string;
  title: string;
  source: Book['source'];
  text: number;
  audio: number;
  original: number;
  cover: number;
}

/** Sizes per book. Text is estimated from the stored sentences; files are counted exactly. */
export async function storageByBook(): Promise<BookStorage[]> {
  const [books, audio, originals, covers] = await Promise.all([db.books.toArray(), db.audio.toArray(), db.sourceFiles.toArray(), db.covers.toArray()]);
  const out: BookStorage[] = [];
  for (const b of books) {
    let text = 0;
    await db.sentences.where('[bookId+chapter]').between([b.id, -Infinity], [b.id, Infinity]).each((s) => {
      text += s.text.length * 2 + 120;
    });
    out.push({
      bookId: b.id,
      title: b.title,
      source: b.source,
      text,
      audio: audio.filter((a) => a.bookId === b.id).reduce((n, a) => n + (a.blob?.size ?? 0), 0),
      original: originals.find((o) => o.bookId === b.id)?.bytes ?? 0,
      cover: covers.find((c) => c.bookId === b.id)?.data.byteLength ?? 0
    });
  }
  return out.sort((a, b) => b.text + b.audio + b.original + b.cover - (a.text + a.audio + a.original + a.cover));
}

export async function removeAudio(bookId: string): Promise<void> {
  await db.audio.where('bookId').equals(bookId).delete();
}

export async function removeOriginal(bookId: string): Promise<void> {
  await db.sourceFiles.delete(bookId);
}

/** Fixes a sentence's text in place. Its id stays, so notes, marks and saved words stay with it. */
export async function correctSentence(sentenceId: string, text: string): Promise<void> {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return;
  const { sentenceHash } = await import('../doc/hash');
  await db.sentences.update(sentenceId, { text: clean, hash: sentenceHash(clean) });
}
