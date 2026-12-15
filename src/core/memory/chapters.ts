import { db, type Knowledge } from '../store/db';
import type { Dictionary } from '../lang/dictionary';
import type { Level } from '../doc/model';
import { tokenize } from '../doc/segment';
import { analyse } from '../lang/lemmatize';
import { coverageOf, isFamiliar } from './coverage';

/**
 * Per-chapter views of familiarity: the difficulty strip (F-DF-01), the first-read snapshot
 * behind Rileggi (F-DF-05), and the words that would most help with the next chapter.
 */

async function knowledgeMap(): Promise<Map<string, Knowledge['status']>> {
  return new Map((await db.knowledge.toArray()).map((k) => [k.lemmaId, k.status]));
}

/** Familiarity of every chapter of a book, in chapter order. One pass over the book's sentences. */
export async function bookWeather(bookId: string, dict: Dictionary, level: Level): Promise<{ chapter: number; ratio: number; words: number }[]> {
  const [sentences, knowledge] = await Promise.all([db.sentences.where('[bookId+chapter]').between([bookId, -Infinity], [bookId, Infinity]).toArray(), knowledgeMap()]);
  const by = new Map<number, string[]>();
  for (const s of sentences) {
    const list = by.get(s.chapter) ?? [];
    list.push(s.text);
    by.set(s.chapter, list);
  }
  return [...by.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([chapter, texts]) => {
      const c = coverageOf(texts, dict, knowledge, level);
      return { chapter, ratio: c.ratio, words: c.words };
    });
}

/** Five steps from easy to hard, so the strip never relies on colour alone. */
export function weatherBand(ratio: number): 0 | 1 | 2 | 3 | 4 {
  if (ratio >= 0.95) return 0;
  if (ratio >= 0.9) return 1;
  if (ratio >= 0.85) return 2;
  if (ratio >= 0.75) return 3;
  return 4;
}

export interface HelpWord {
  lemmaId: string;
  lemma: string;
  count: number;
  /** The first sentence of the chapter that uses it, so a saved word has its context. */
  sentenceId: string;
}

/**
 * The unfamiliar words that appear most often in a chapter, and how familiar the chapter would
 * be if you knew them ("These 12 words would take the next chapter from 82% to 90%").
 */
export async function wordsThatHelp(bookId: string, chapter: number, dict: Dictionary, level: Level, limit = 12): Promise<{ words: HelpWord[]; before: number; after: number }> {
  const [sentences, knowledge] = await Promise.all([db.sentences.where('[bookId+chapter]').equals([bookId, chapter]).toArray(), knowledgeMap()]);
  const counts = new Map<string, number>();
  const firstSeen = new Map<string, string>();
  let total = 0;
  let familiar = 0;
  for (const s of sentences)
    for (const t of tokenize(s.text)) {
      if (!t.isWord || /^\d/.test(t.text)) continue;
      const first = analyse(dict, t.text).candidates[0];
      if (!first || first.lemma.pos === 'name' || first.lemma.pos === 'num') {
        if (!first) total++;
        continue;
      }
      total++;
      if (isFamiliar(first.lemma.id, dict, knowledge, level)) familiar++;
      else {
        counts.set(first.lemma.id, (counts.get(first.lemma.id) ?? 0) + 1);
        if (!firstSeen.has(first.lemma.id)) firstSeen.set(first.lemma.id, s.id);
      }
    }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
  const gained = ranked.reduce((n, [, c]) => n + c, 0);
  return {
    words: ranked.map(([lemmaId, count]) => ({ lemmaId, lemma: dict.lemmas.get(lemmaId)?.lemma ?? lemmaId, count, sentenceId: firstSeen.get(lemmaId) ?? '' })),
    before: total ? familiar / total : 0,
    after: total ? (familiar + gained) / total : 0
  };
}

interface ChapterSnapshot {
  at: string;
  ratio: number;
}

const snapKey = (bookId: string, chapter: number) => `firstRead:${bookId}:${chapter}`;

/** Remembers how familiar a chapter was the first time you finished it. Later finishes change nothing. */
export async function noteChapterFinished(bookId: string, chapter: number, dict: Dictionary, level: Level, now = new Date()): Promise<void> {
  if (await db.meta.get(snapKey(bookId, chapter))) return;
  const sentences = await db.sentences.where('[bookId+chapter]').equals([bookId, chapter]).toArray();
  const c = coverageOf(sentences.map((s) => s.text), dict, await knowledgeMap(), level);
  await db.meta.put({ key: snapKey(bookId, chapter), value: { at: now.toISOString(), ratio: c.ratio } satisfies ChapterSnapshot });
}

export interface RereadSuggestion {
  bookId: string;
  chapter: number;
  title: string;
  bookTitle: string;
  firstAt: string;
  then: number;
  now: number;
}

/**
 * Rileggi: a chapter you finished at least three days ago that has become clearly easier since,
 * because you've learnt its words. Only measured changes are shown; nothing is promised.
 */
export async function rereadSuggestions(dict: Dictionary, level: Level, now = new Date(), minDays = 3, minGain = 0.05): Promise<RereadSuggestion[]> {
  const rows = await db.meta.where('key').startsWith('firstRead:').toArray();
  if (!rows.length) return [];
  const knowledge = await knowledgeMap();
  const out: RereadSuggestion[] = [];
  for (const r of rows) {
    const snap = r.value as ChapterSnapshot;
    if (now.getTime() - Date.parse(snap.at) < minDays * 86400000) continue;
    const rest = r.key.slice('firstRead:'.length);
    const cut = rest.lastIndexOf(':');
    const bookId = rest.slice(0, cut);
    const chapter = Number(rest.slice(cut + 1));
    const [book, ch, sentences] = await Promise.all([db.books.get(bookId), db.chapters.get([bookId, chapter]), db.sentences.where('[bookId+chapter]').equals([bookId, chapter]).toArray()]);
    if (!book || !ch || book.archived) continue;
    const ratio = coverageOf(sentences.map((s) => s.text), dict, knowledge, level).ratio;
    if (ratio - snap.ratio >= minGain) out.push({ bookId, chapter, title: ch.title, bookTitle: book.title, firstAt: snap.at, then: snap.ratio, now: ratio });
  }
  return out.sort((a, b) => b.now - b.then - (a.now - a.then));
}
