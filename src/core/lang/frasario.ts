import src from '../../content/frasario/frasario.txt?raw';
import { db, nowIso, uid, type Item } from '../store/db';
import { parseSentenceId, type Sentence } from '../doc/model';
import { createCardsForItem } from '../memory/cards';

/**
 * Frasario (F-DF-04): set phrases from Leggo's list that turn up in what you have read,
 * each with the sentence where you met it. Saving one makes a listening card.
 */
export interface Phrase {
  key: string;
  en: string;
  ar: string;
  forms: string[];
}

export function parseFrasario(text: string): Phrase[] {
  const out: Phrase[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [key = '', en = '', ar = '', other = ''] = line.split('|');
    if (!key) continue;
    const forms = [key, ...other.split(';').map((s) => s.trim()).filter(Boolean)];
    out.push({ key, en, ar, forms: [...new Set(forms.map(norm))] });
  }
  return out;
}

const norm = (s: string) => s.replace(/[’‘`]/g, "'").toLowerCase();

let cache: { phrases: Phrase[]; byForm: Map<string, Phrase>; re: RegExp } | undefined;

function index() {
  if (cache) return cache;
  const phrases = parseFrasario(src);
  const byForm = new Map<string, Phrase>();
  for (const p of phrases) for (const f of p.forms) if (!byForm.has(f)) byForm.set(f, p);
  // Longest forms first, so "ancora una volta" wins over "una volta".
  const alts = [...byForm.keys()].sort((a, b) => b.length - a.length).map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(?<![\\p{L}'])(?:${alts.join('|')})(?![\\p{L}])`, 'gu');
  cache = { phrases, byForm, re };
  return cache;
}

export function allPhrases(): Phrase[] {
  return index().phrases;
}

export function phraseByKey(key: string): Phrase | undefined {
  return index().phrases.find((p) => p.key === key);
}

/** Every listed phrase in a piece of Italian, with where it stands. */
export function findPhrases(text: string): { phrase: Phrase; start: number; end: number }[] {
  const { byForm, re } = index();
  const lower = norm(text);
  const out: { phrase: Phrase; start: number; end: number }[] = [];
  for (const m of lower.matchAll(re)) {
    const p = byForm.get(m[0]);
    if (p && m.index !== undefined) out.push({ phrase: p, start: m.index, end: m.index + m[0].length });
  }
  return out;
}

export interface FoundPhrase {
  phrase: Phrase;
  count: number;
  example: Sentence;
  bookTitle: string;
}

/**
 * Phrases in the chapters you have reached, in books you have opened, most frequent first.
 * Only text already on this phone is read.
 */
export async function phrasesYouMet(): Promise<FoundPhrase[]> {
  const positions = await db.positions.toArray();
  const reached = new Map<string, number>();
  for (const p of positions) reached.set(p.bookId, Math.max(reached.get(p.bookId) ?? 0, parseSentenceId(p.sentenceId).chapter));
  const found = new Map<string, FoundPhrase>();
  for (const [bookId, upTo] of reached) {
    const book = await db.books.get(bookId);
    if (!book || book.archived) continue;
    const sentences = await db.sentences.where('[bookId+chapter]').between([bookId, 0], [bookId, upTo], true, true).toArray();
    for (const s of sentences)
      for (const { phrase } of findPhrases(s.text)) {
        const f = found.get(phrase.key);
        if (f) f.count++;
        else found.set(phrase.key, { phrase, count: 1, example: s, bookTitle: book.title });
      }
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.phrase.key.localeCompare(b.phrase.key, 'it'));
}

export async function savedPhraseKeys(): Promise<Set<string>> {
  const rows = await db.items.filter((i) => i.type === 'phrase' && !i.deletedAt).toArray();
  return new Set(rows.map((i) => i.text));
}

export async function savePhrase(key: string, sentenceId: string): Promise<Item> {
  const existing = await db.items.filter((i) => i.type === 'phrase' && i.text === key && !i.deletedAt).first();
  if (existing) return existing;
  const item: Item = { id: uid(), type: 'phrase', text: key, sentenceId, origin: 'saved', createdAt: nowIso() };
  await db.transaction('rw', db.items, db.cards, async () => {
    await db.items.add(item);
    await createCardsForItem(item);
  });
  return item;
}
