import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { db, nowIso, SCHEMA_VERSION, USER_STORES } from './db';

/**
 * The .leggo backup: a zip with manifest.json and one JSON-lines file per user store
 * (DATA_MODEL.md §4). Restore is all-or-nothing and keeps a copy of the current data first.
 */

export const APP_VERSION = '0.1.0';
const FIRST_READ = 'firstRead:';
const META_FILE = 'meta-firstRead';

export interface Manifest {
  format: 'leggo-backup';
  appVersion: string;
  schemaVersion: number;
  createdAt: string;
  counts: Record<string, number>;
}

export async function exportBackup(): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const counts: Record<string, number> = {};
  for (const name of USER_STORES) {
    const rows = await db.table(name).toArray();
    counts[name] = rows.length;
    files[`data/${name}.jsonl`] = strToU8(rows.map((r) => JSON.stringify(r)).join('\n'));
  }
  // Rileggi's first-read snapshots live in the meta store, beside settings that aren't yours to keep.
  const firstReads = await db.meta.where('key').startsWith(FIRST_READ).toArray();
  counts[META_FILE] = firstReads.length;
  files[`data/${META_FILE}.jsonl`] = strToU8(firstReads.map((r) => JSON.stringify(r)).join('\n'));
  const manifest: Manifest = { format: 'leggo-backup', appVersion: APP_VERSION, schemaVersion: SCHEMA_VERSION, createdAt: nowIso(), counts };
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  return zipSync(files, { level: 6 });
}

export class BackupError extends Error {}

export function readManifest(zip: Uint8Array): { manifest: Manifest; files: Record<string, Uint8Array> } {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(zip);
  } catch {
    throw new BackupError('This file is not a Leggo backup (it is not a valid zip).');
  }
  const raw = files['manifest.json'];
  if (!raw) throw new BackupError('This file is not a Leggo backup (manifest missing).');
  let manifest: Manifest;
  try {
    manifest = JSON.parse(strFromU8(raw)) as Manifest;
  } catch {
    throw new BackupError('The backup manifest is damaged.');
  }
  if (manifest.format !== 'leggo-backup') throw new BackupError('This file is not a Leggo backup.');
  if (manifest.schemaVersion > SCHEMA_VERSION) throw new BackupError('This backup comes from a newer version of Leggo. Update the app first.');
  return { manifest, files };
}

/** Upgrades rows from an older schema version. Add a case for each new version. */
export function migrateRows(store: string, rows: unknown[], fromVersion: number): unknown[] {
  let out = rows;
  if (fromVersion < 1) out = out.map((r) => r); // version 1 is the first schema
  void store;
  return out;
}

export async function restoreBackup(zip: Uint8Array): Promise<Manifest> {
  const { manifest, files } = readManifest(zip);
  const parsed: Record<string, unknown[]> = {};
  for (const name of USER_STORES) {
    const f = files[`data/${name}.jsonl`];
    const text = f ? strFromU8(f) : '';
    try {
      parsed[name] = migrateRows(name, text ? text.split('\n').filter(Boolean).map((l) => JSON.parse(l) as unknown) : [], manifest.schemaVersion);
    } catch {
      throw new BackupError(`The backup is damaged (${name}). Nothing was changed.`);
    }
  }
  let firstReads: { key: string; value: unknown }[] = [];
  const mf = files[`data/${META_FILE}.jsonl`];
  if (mf) {
    try {
      firstReads = strFromU8(mf).split('\n').filter(Boolean).map((l) => JSON.parse(l) as { key: string; value: unknown }).filter((r) => typeof r.key === 'string' && r.key.startsWith(FIRST_READ));
    } catch {
      throw new BackupError('The backup is damaged (first reads). Nothing was changed.');
    }
  }
  const safety = await exportBackup();
  await db.meta.put({ key: 'preRestoreSnapshot', value: { at: nowIso(), bytes: safety } });
  await db.transaction('rw', [...USER_STORES.map((n) => db.table(n)), db.meta], async () => {
    for (const name of USER_STORES) {
      await db.table(name).clear();
      if (parsed[name]!.length) await db.table(name).bulkAdd(parsed[name]!);
    }
    // Backups from before M8 have no first reads: keep the ones on this device then.
    if (mf) {
      await db.meta.where('key').startsWith(FIRST_READ).delete();
      if (firstReads.length) await db.meta.bulkPut(firstReads);
    }
  });
  return manifest;
}

export function downloadBytes(bytes: Uint8Array, filename: string, mime = 'application/octet-stream'): void {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
