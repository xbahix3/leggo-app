import { create } from 'zustand';
import type { Dictionary, Lemma, Pos } from './dictionary';
import { getDictionary } from './load';

/** The Wiktionary-based dictionary pack built by scripts/build-dict-pack.mjs. */
export interface DictPack {
  format: 'leggo-dict-pack';
  version: number;
  sources: { name: string; licence: string; url: string }[];
  tags: string[];
  lemmas: [lemma: string, pos: Pos, gender: '' | 'm' | 'f', en: string][];
  forms: Record<string, [lemmaIdx: number, tagIdx: number][]>;
}

export const PACK_FILE = 'packs/dict-it-v1.json';

/**
 * Adds a pack to a dictionary. Leggo's own entries win (they have checked Arabic and a level),
 * so a pack lemma that matches one only adds its forms to it. Returns the number of lemmas added.
 */
export function mergePack(dict: Dictionary, pack: DictPack): number {
  if (pack.format !== 'leggo-dict-pack' || pack.version !== 1) throw new Error('Unknown dictionary pack');
  const byText = new Map<string, Lemma>();
  for (const l of dict.lemmas.values()) byText.set(`${l.lemma.toLowerCase()}|${l.pos}`, l);

  let added = 0;
  const resolved: Lemma[] = pack.lemmas.map(([lemma, pos, gender, en]) => {
    const existing = byText.get(`${lemma.toLowerCase()}|${pos}`);
    if (existing) return existing;
    const base = pos === 'name' ? lemma : lemma.toLowerCase();
    let id = base;
    let n = 2;
    while (dict.lemmas.has(id)) id = `${base}#${n++}`;
    const entry: Lemma = { id, lemma, pos, level: '', en, ar: '', source: 'wiktionary', ...(gender ? { gender } : {}) };
    dict.lemmas.set(id, entry);
    byText.set(`${lemma.toLowerCase()}|${pos}`, entry);
    added++;
    return entry;
  });

  for (const [form, refs] of Object.entries(pack.forms)) {
    const list = dict.forms.get(form) ?? [];
    for (const [li, ti] of refs) {
      const lemma = resolved[li];
      const tag = pack.tags[ti] ?? 'listed form';
      if (!lemma) continue;
      // Leggo's entries already list their own forms; take only what is new.
      if (list.some((c) => c.lemma.id === lemma.id && (c.tag === tag || lemma.source !== 'wiktionary'))) continue;
      list.push({ lemma, tag });
    }
    if (list.length) dict.forms.set(form, list);
  }
  dict.size = dict.lemmas.size;
  return added;
}

/** Adds Leggo's fusha meanings (src/content/dict/ar-common.txt) to pack words that have none. */
export function applyArabic(dict: Dictionary, src: string): number {
  const byText = new Map<string, Lemma>();
  for (const l of dict.lemmas.values()) if (l.source === 'wiktionary') byText.set(`${l.lemma.toLowerCase()}|${l.pos}`, l);
  let n = 0;
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [lemma = '', pos = '', ar = ''] = line.split('|');
    const entry = byText.get(`${lemma.toLowerCase()}|${pos}`);
    if (entry && !entry.ar && ar) {
      entry.ar = ar;
      n++;
    }
  }
  return n;
}

interface PackState {
  status: 'idle' | 'loading' | 'ready' | 'missing';
  lemmas: number;
}

/** Re-renders word sheets once the pack has been added. */
export const usePack = create<PackState>(() => ({ status: 'idle', lemmas: 0 }));

/** Loads the pack from the app's own files (cached for offline use by the service worker). */
export async function loadDictionaryPack(): Promise<void> {
  if (usePack.getState().status !== 'idle') return;
  usePack.setState({ status: 'loading' });
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}${PACK_FILE}`);
    if (!res.ok) throw new Error(String(res.status));
    const dict = getDictionary();
    const added = mergePack(dict, (await res.json()) as DictPack);
    const { default: arabic } = await import('../../content/dict/ar-common.txt?raw');
    applyArabic(dict, arabic);
    usePack.setState({ status: 'ready', lemmas: added });
  } catch {
    usePack.setState({ status: 'missing' });
  }
}
