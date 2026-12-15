import { beforeEach, describe, expect, it } from 'vitest';
import { db, useDatabase } from '../store/db';
import { parseDictionary } from '../lang/dictionary';
import type { Book, Chapter, Sentence } from '../doc/model';
import { logActivity, timeSince, weeklyMinutes } from './activity';
import { bookWeather, noteChapterFinished, rereadSuggestions, weatherBand, wordsThatHelp } from './chapters';
import { progress } from './insights';
import { findPhrases, phrasesYouMet, savePhrase, savedPhraseKeys } from '../lang/frasario';

const dict = parseDictionary([
  [
    'il|art|m|A1|the|الـ||',
    'gatto|n|m|A1|cat|قطّ||',
    'dormire|v||A2|to sleep|نام||',
    'divano|n|m|B1|sofa|أريكة||',
    'sotto|prep||A1|under|تحت||',
    'finestra|n|f|B1|window|نافذة||',
    'lucerna|n|f|B1|oil lamp|سراج||'
  ].join('\n')
]);

let n = 0;
beforeEach(() => useDatabase(`test-insights-${n++}`));

const T0 = Date.UTC(2026, 11, 15, 9, 0);
const at = (min: number) => new Date(T0 + min * 60_000);

async function book(id: string, chapters: string[][]) {
  const b: Book = { id, title: `Libro ${id}`, author: 'Leggo', language: 'it', level: 'A1', source: 'import', format: 'paste', cover: { hue: 0, emblem: 0 }, wordCount: 0, chapterCount: chapters.length, archived: false, createdAt: at(0).toISOString(), updatedAt: at(0).toISOString() };
  await db.books.put(b);
  for (const [ci, texts] of chapters.entries()) {
    const sentences: Sentence[] = texts.map((text, i) => ({ id: `${id}:${ci}:0:${i}`, bookId: id, chapter: ci, block: 0, idx: i, text, hash: String(i) }));
    await db.sentences.bulkPut(sentences);
    await db.chapters.put({ bookId: id, idx: ci, title: `Capitolo ${ci + 1}`, blocks: [{ kind: 'p', sentenceIds: sentences.map((s) => s.id) }], sentenceCount: sentences.length, wordCount: 0 } as Chapter);
  }
}

describe('reading and listening time', () => {
  it('joins activity within two minutes and starts a new session after a longer gap', async () => {
    await logActivity('b', 'read', 30, 2, at(0));
    await logActivity('b', 'read', 30, 1, at(1));
    await logActivity('b', 'read', 60, 1, at(10));
    await logActivity('b', 'listen', 120, 0, at(11));
    expect(await db.sessions.count()).toBe(3);
    expect(await timeSince(at(-60))).toEqual({ readSeconds: 120, listenSeconds: 120 });
    const weeks = await weeklyMinutes(2, at(20));
    expect(weeks.at(-1)).toMatchObject({ read: 2, listen: 2 });
  });

  it('ignores zero seconds', async () => {
    await logActivity('b', 'read', 0, 0, at(0));
    expect(await db.sessions.count()).toBe(0);
  });
});

describe('chapter familiarity', () => {
  it('rates each chapter and bands it in five steps', async () => {
    await book('w', [['Il gatto dorme sotto il divano.'], ['La lucerna sotto la finestra.']]);
    const weather = await bookWeather('w', dict, 'A2');
    expect(weather.map((w) => w.chapter)).toEqual([0, 1]);
    expect(weather[0]!.ratio).toBeGreaterThan(weather[1]!.ratio);
    expect([1, 0.95, 0.9, 0.85, 0.75, 0.2].map(weatherBand)).toEqual([0, 0, 1, 2, 3, 4]);
  });

  it('names the words that would help most and how much', async () => {
    await book('h', [['Il divano sotto il divano.']]);
    const help = await wordsThatHelp('h', 0, dict, 'A2');
    expect(help.words[0]).toMatchObject({ lemmaId: 'divano', count: 2 });
    expect(help.after).toBeGreaterThan(help.before);
    expect(help.after).toBe(1);
  });

  it('remembers the first finish only and suggests a reread once the chapter is clearly easier', async () => {
    await book('r', [['Il gatto dorme sotto il divano vicino alla finestra.']]);
    await noteChapterFinished('r', 0, dict, 'A1', at(0));
    const first = (await db.meta.get('firstRead:r:0'))?.value as { ratio: number };
    await noteChapterFinished('r', 0, dict, 'A1', at(10));
    expect(((await db.meta.get('firstRead:r:0'))?.value as { ratio: number }).ratio).toBe(first.ratio);
    expect(await rereadSuggestions(dict, 'A1', at(60 * 24 * 4))).toEqual([]);
    const now = at(60 * 24 * 4).toISOString();
    await db.knowledge.bulkPut(['divano', 'finestra'].map((lemmaId) => ({ lemmaId, status: 'known' as const, lookups: 0, firstSeenAt: now, lastSeenAt: now, knownAt: now })));
    expect(await rereadSuggestions(dict, 'A1', at(60 * 24 * 2))).toEqual([]);
    const s = await rereadSuggestions(dict, 'A1', at(60 * 24 * 4));
    expect(s).toHaveLength(1);
    expect(s[0]!.now).toBeGreaterThan(s[0]!.then);
  });
});

describe('progress page', () => {
  it('counts only what happened, with no figures before there is data', async () => {
    const empty = await progress(at(0));
    expect(empty.recall).toBeNull();
    expect(empty.wordsKnown).toBe(0);
    expect(empty.conquered).toEqual([]);

    await book('p', [['Il gatto.'], ['Il divano.']]);
    await noteChapterFinished('p', 0, dict, 'A1', at(0));
    await noteChapterFinished('p', 1, dict, 'A1', at(1));
    const iso = at(0).toISOString();
    await db.knowledge.bulkPut([
      { lemmaId: 'divano', status: 'known', lookups: 3, firstSeenAt: iso, lastSeenAt: iso, knownAt: iso },
      { lemmaId: 'finestra', status: 'learning', lookups: 3, firstSeenAt: iso, lastSeenAt: iso }
    ]);
    for (const [lemmaId, day] of [['divano', 1], ['divano', 2], ['divano', 3], ['finestra', 1], ['finestra', 2], ['finestra', 3], ['finestra', 3]] as const)
      await db.encounters.add({ sentenceId: 'p:0:0:0', bookId: 'p', lemmaId, kind: 'lookup', mode: 'read', at: new Date(T0 - day * 86400000).toISOString() });
    await db.reviewLogs.bulkAdd([{ cardId: 'c', rating: 3, at: iso, durationMs: 1 }, { cardId: 'c', rating: 1, at: iso, durationMs: 1 }]);

    const p = await progress(at(5));
    expect(p.chaptersFinished).toBe(2);
    expect(p.booksFinished).toEqual([{ id: 'p', title: 'Libro p' }]);
    expect(p.wordsKnown).toBe(1);
    expect(p.wordsLearning).toBe(1);
    expect(p.knownByWeek.at(-1)!.count).toBe(1);
    expect(p.recall).toEqual({ share: 0.5, answers: 2 });
    expect(p.conquered).toEqual([{ lemmaId: 'divano', lookups: 3 }]);
    expect(p.struggling).toEqual([{ lemmaId: 'finestra', lookups: 3 }]);
  });
});

describe('frasario', () => {
  it('finds phrases with curly apostrophes and prefers the longer phrase', () => {
    const found = findPhrases('Non vedo l’ora! Ancora una volta, alla fine, va bene.');
    expect(found.map((f) => f.phrase.key)).toEqual(["non vedere l'ora", 'ancora una volta', 'alla fine', 'va bene']);
    expect(findPhrases('Alla finestra c’era un gatto.')).toEqual([]);
  });

  it('lists phrases only from chapters you reached, and saves one as a listening card', async () => {
    await book('f', [['Va bene, alla fine ha ragione.'], ['Per fortuna arriva.']]);
    await db.positions.put({ bookId: 'f', mode: 'read', sentenceId: 'f:0:0:0', at: at(0).toISOString() });
    const met = await phrasesYouMet();
    expect(met.map((m) => m.phrase.key).sort()).toEqual(['alla fine', 'avere ragione', 'va bene']);
    await savePhrase('va bene', 'f:0:0:0');
    await savePhrase('va bene', 'f:0:0:0');
    expect([...(await savedPhraseKeys())]).toEqual(['va bene']);
    expect((await db.cards.toArray()).map((c) => c.kind)).toEqual(['listen']);
  });
});
