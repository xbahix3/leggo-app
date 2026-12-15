import { beforeEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { strToU8, zipSync } from 'fflate';
import { db, useDatabase, type Item, type Position } from './db';
import { ensureStarterLibrary } from './seed';
import { restoreBackup } from './backup';

/**
 * Upgrades across versions (M9): a phone that last ran an older Leggo opens the new one with
 * nothing lost, and an older backup restores into the new one.
 */
let n = 0;
let name = '';
beforeEach(() => {
  db.close();
  name = `test-migration-${n++}`;
});

/** Writes a database the way schema version 1 (M1 to M5) laid it out. */
async function writeVersion1(rows: Record<string, object[]>) {
  const old = new Dexie(name);
  old.version(1).stores({
    books: 'id, title, level, source, updatedAt',
    chapters: '[bookId+idx], bookId',
    sentences: 'id, [bookId+chapter], hash',
    leggoNotes: 'sentenceId, bookId',
    items: 'id, lemmaId, sentenceId, origin, createdAt',
    cards: 'id, itemId, due',
    reviewLogs: '++id, cardId, at',
    encounters: '++id, sentenceId, bookId, lemmaId, kind, at',
    knowledge: 'lemmaId, status',
    highlights: 'id, bookId, sentenceId',
    notes: 'id, bookId, sentenceId',
    bookmarks: 'id, bookId, sentenceId',
    positions: '[bookId+mode], bookId',
    sessions: '++id, bookId, startedAt',
    settings: 'key',
    meta: 'key',
    audio: 'key, bookId'
  });
  await old.open();
  for (const [store, list] of Object.entries(rows)) await old.table(store).bulkPut(list);
  old.close();
}

const item: Item = { id: 'i1', type: 'word', lemmaId: 'caffè', text: 'caffè', sentenceId: 'starter-caffe-di-marco:0:0:0', origin: 'saved', createdAt: '2026-11-01T00:00:00Z' };
const card = { id: 'c1', itemId: 'i1', due: '2026-11-02T00:00:00Z' };
const position: Position = { bookId: 'starter-caffe-di-marco', mode: 'read', sentenceId: 'starter-caffe-di-marco:0:2:1', at: '2026-11-01T00:00:00Z' };

describe('upgrading from older versions', () => {
  it('opens a version 1 database with every row kept and the newer stores added', async () => {
    await writeVersion1({ items: [item], cards: [card], positions: [position], settings: [{ key: 'theme', value: 'notturno' }] });
    const now = useDatabase(name);
    await now.open();
    expect(now.verno).toBe(3);
    expect(await now.items.get('i1')).toEqual(item);
    expect(await now.cards.get('c1')).toEqual(card);
    expect(await now.positions.get(['starter-caffe-di-marco', 'read'])).toEqual(position);
    expect(await now.settings.get('theme')).toEqual({ key: 'theme', value: 'notturno' });
    expect(await now.lexicon.count()).toBe(0);
    expect(await now.collections.count()).toBe(0);
  });

  it('brings older starter stories up to date and keeps what you did with them', async () => {
    const now = useDatabase(name);
    await ensureStarterLibrary();
    // Make it look like a phone that last ran the first starter set, with one story archived.
    const easier = (await now.books.toArray()).filter((b) => b.versionOf);
    for (const b of easier) {
      await now.books.delete(b.id);
      await now.sentences.where('[bookId+chapter]').between([b.id, -Infinity], [b.id, Infinity]).delete();
    }
    const main = (await now.books.toArray()).find((b) => b.easierId)!;
    await now.books.put({ ...main, easierId: undefined, archived: true });
    await now.meta.put({ key: 'starterVersion', value: 1 });
    await now.items.put(item);
    await now.positions.put(position);

    await ensureStarterLibrary();
    expect((await now.books.toArray()).filter((b) => b.versionOf)).toHaveLength(easier.length);
    const after = (await now.books.get(main.id))!;
    expect(after.archived).toBe(true);
    expect(after.easierId).toBe(`${main.id}-easier`);
    expect(await now.items.get('i1')).toEqual(item);
    expect(await now.positions.get(['starter-caffe-di-marco', 'read'])).toEqual(position);
  });

  it('restores a backup made before the easier versions, and the easier versions come back', async () => {
    const now = useDatabase(name);
    await ensureStarterLibrary();
    const shelf = (await now.books.toArray()).filter((b) => !b.versionOf).map((b) => ({ ...b, easierId: undefined }));
    const file = (rows: object[]) => strToU8(rows.map((r) => JSON.stringify(r)).join('\n'));
    const zip = zipSync({
      'manifest.json': strToU8(JSON.stringify({ format: 'leggo-backup', appVersion: '0.5.0', schemaVersion: 1, createdAt: '2026-11-01T00:00:00Z', counts: {} })),
      'data/books.jsonl': file(shelf),
      'data/items.jsonl': file([item]),
      'data/positions.jsonl': file([position])
    });
    await restoreBackup(zip);
    expect(await now.items.get('i1')).toEqual(item);
    expect(await now.positions.get(['starter-caffe-di-marco', 'read'])).toEqual(position);
    const books = await now.books.toArray();
    expect(books.filter((b) => b.versionOf).length).toBeGreaterThan(0);
    expect(books.filter((b) => b.easierId).every((b) => books.some((e) => e.id === b.easierId))).toBe(true);
    // The stories can be read again: their sentences are back.
    expect(await now.sentences.where('[bookId+chapter]').between(['starter-caffe-di-marco', -Infinity], ['starter-caffe-di-marco', Infinity]).count()).toBeGreaterThan(0);
  });
});
