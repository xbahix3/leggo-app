import { beforeEach, describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { useDatabase, db } from './db';
import { ensureStarterLibrary } from './seed';
import { exportBackup, restoreBackup, BackupError } from './backup';

let n = 0;
beforeEach(() => {
  useDatabase(`test-backup-${n++}`);
});

describe('backup and restore', () => {
  it('round-trips user data exactly', async () => {
    await ensureStarterLibrary();
    await db.items.put({ id: 'i1', type: 'word', lemmaId: 'caffè', text: 'caffè', sentenceId: 'starter-caffe-di-marco:0:0:0', origin: 'saved', createdAt: '2026-12-14T00:00:00Z' });
    await db.positions.put({ bookId: 'starter-caffe-di-marco', mode: 'read', sentenceId: 'starter-caffe-di-marco:0:2:1', at: '2026-12-14T00:00:00Z' });
    await db.settings.put({ key: 'theme', value: 'notturno' });
    const zip = await exportBackup();

    await db.items.clear();
    await db.positions.clear();
    await db.settings.clear();
    const manifest = await restoreBackup(zip);

    expect(manifest.counts.items).toBe(1);
    expect(await db.items.get('i1')).toMatchObject({ text: 'caffè' });
    expect(await db.positions.get(['starter-caffe-di-marco', 'read'])).toMatchObject({ sentenceId: 'starter-caffe-di-marco:0:2:1' });
    expect((await db.settings.get('theme'))?.value).toBe('notturno');
    expect(await db.books.count()).toBe(14); // 8 stories and 6 easier retellings
  });

  it('keeps a snapshot of the data it replaced', async () => {
    await db.settings.put({ key: 'theme', value: 'piazza' });
    const zip = await exportBackup();
    await restoreBackup(zip);
    const snap = await db.meta.get('preRestoreSnapshot');
    expect(snap).toBeTruthy();
  });

  it('rejects a corrupted file and changes nothing', async () => {
    await db.settings.put({ key: 'theme', value: 'piazza' });
    await expect(restoreBackup(new Uint8Array([1, 2, 3, 4]))).rejects.toBeInstanceOf(BackupError);
    const bad = zipSync({ 'manifest.json': strToU8('{"format":"leggo-backup","schemaVersion":1}'), 'data/items.jsonl': strToU8('{not json') });
    await expect(restoreBackup(bad)).rejects.toThrow(/damaged/);
    expect((await db.settings.get('theme'))?.value).toBe('piazza');
  });

  it('refuses a backup from a newer schema', async () => {
    const future = zipSync({ 'manifest.json': strToU8('{"format":"leggo-backup","schemaVersion":99}') });
    await expect(restoreBackup(future)).rejects.toThrow(/newer version/);
  });
});
