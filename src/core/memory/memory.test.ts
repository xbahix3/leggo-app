import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyCard, fsrs, generatorParameters, Rating } from 'ts-fsrs';
import { db, useDatabase, type CardRow, type Encounter } from '../store/db';
import { parseDictionary } from '../lang/dictionary';
import { deckCandidates, refreshDeck, newFromReading, DAILY_NEW_CAP } from './deck';
import { orderQueue, buildSession, DAILY_REVIEW_CAP } from './queue';
import { coverageOf } from './coverage';
import { createCardsForItem, gradeCard } from './cards';
import { deleteItem, saveWord } from './items';
import { ankiCsv, ankiRows } from './anki';

const dict = parseDictionary([
  [
    'il|art|m|A1|the|الـ||',
    'gatto|n|m|A1|cat|قطّ||',
    'dormire|v||A2|to sleep|نام||',
    'divano|n|m|A2|sofa|أريكة||',
    'sotto|prep||A1|under|تحت||',
    'finestra|n|f|B1|window|نافذة||',
    'Marco|name|m|A1|Marco (name)|ماركو||'
  ].join('\n')
]);

let n = 0;
beforeEach(() => {
  useDatabase(`test-memory-${n++}`);
});

const at = (min: number) => new Date(Date.UTC(2026, 11, 15, 8, min)).toISOString();
const lookup = (lemmaId: string, min: number, sentenceId = 'b:0:0:0'): Encounter => ({ sentenceId, bookId: 'b', lemmaId, kind: 'lookup', mode: 'read', at: at(min) });
const none = { lemmas: new Set<string>(), sentences: new Set<string>() };

describe('zero-tap deck rules', () => {
  it('makes a word item after two separate lookups, not one', () => {
    expect(deckCandidates([lookup('gatto', 0)], dict, none, new Set(), () => undefined)).toEqual([]);
    const two = deckCandidates([lookup('gatto', 0), lookup('gatto', 5)], dict, none, new Set(), () => undefined);
    expect(two).toMatchObject([{ type: 'word', lemmaId: 'gatto', text: 'gatto', origin: 'auto' }]);
  });

  it('counts a reopened sheet within 30 seconds once', () => {
    const e = [lookup('gatto', 0), { ...lookup('gatto', 0), at: new Date(Date.parse(at(0)) + 10_000).toISOString() }];
    expect(deckCandidates(e, dict, none, new Set(), () => undefined)).toEqual([]);
  });

  it('leaves out names, known words and anything already taken, deleted or not', () => {
    const e = [lookup('Marco', 0), lookup('Marco', 5), lookup('gatto', 0), lookup('gatto', 5), lookup('divano', 0), lookup('divano', 5)];
    const out = deckCandidates(e, dict, { lemmas: new Set(['gatto']), sentences: new Set() }, new Set(['divano']), () => undefined);
    expect(out).toEqual([]);
  });

  it('turns slow replays and marks into sentence items', () => {
    const e: Encounter[] = [
      { sentenceId: 'b:0:0:1', bookId: 'b', kind: 'slowReplay', mode: 'listen', at: at(1) },
      { sentenceId: 'b:0:0:2', bookId: 'b', kind: 'mark', mode: 'listen', at: at(2) }
    ];
    const out = deckCandidates(e, dict, none, new Set(), (id) => `testo ${id}`);
    expect(out.map((c) => [c.sentenceId, c.origin])).toEqual([['b:0:0:1', 'auto'], ['b:0:0:2', 'segna']]);
  });

  it('keeps a deletion permanent and caps new items at 20 a day', async () => {
    await db.sentences.put({ id: 'b:0:0:0', bookId: 'b', chapter: 0, block: 0, idx: 0, text: 'Il gatto dorme sotto il divano.', hash: 'h' });
    await db.encounters.bulkAdd([lookup('gatto', 0), lookup('gatto', 5)]);
    expect(await refreshDeck(dict)).toBe(1);
    const [item] = await newFromReading();
    expect(item?.lemmaId).toBe('gatto');
    await deleteItem(item!.id);
    await db.encounters.bulkAdd([lookup('gatto', 10), lookup('gatto', 15)]);
    expect(await refreshDeck(dict)).toBe(0);
    expect(await newFromReading()).toEqual([]);

    const many: Encounter[] = [];
    for (let i = 0; i < 30; i++)
      many.push({ sentenceId: `b:0:1:${i}`, bookId: 'b', kind: 'slowReplay', mode: 'listen', at: at(20 + i) });
    await db.sentences.bulkPut(many.map((e, i) => ({ id: e.sentenceId, bookId: 'b', chapter: 0, block: 1, idx: i, text: `Frase ${i}.`, hash: `${i}` })));
    await db.encounters.bulkAdd(many);
    expect(await refreshDeck(dict)).toBe(DAILY_NEW_CAP - 1);
    expect(await refreshDeck(dict)).toBe(0);
  });
});

describe('review queue', () => {
  const card = (id: string, itemId: string, due: string): CardRow => ({ id, itemId, kind: 'meaning', due, stability: 0, difficulty: 0, elapsedDays: 0, scheduledDays: 0, learningSteps: 0, reps: 0, lapses: 0, state: 0 });

  it('puts words from your next chapters first, then the oldest due', () => {
    const due = [card('a', 'i1', at(3)), card('b', 'i2', at(1)), card('c', 'i3', at(2))];
    expect(orderQueue(due, new Set(['i3']), 10).map((c) => c.id)).toEqual(['c', 'b', 'a']);
    expect(orderQueue(due, new Set(), 2).map((c) => c.id)).toEqual(['b', 'c']);
  });

  it('stops at 50 cards a day after a long break', async () => {
    const now = new Date(Date.UTC(2026, 11, 15, 12));
    const old = new Date(Date.UTC(2026, 9, 1));
    for (let i = 0; i < 80; i++) {
      await db.items.put({ id: `i${i}`, type: 'sentence', text: `F ${i}`, sentenceId: `b:0:0:${i}`, origin: 'saved', createdAt: old.toISOString() });
      await createCardsForItem((await db.items.get(`i${i}`))!, old);
    }
    let reviewed = 0;
    for (;;) {
      const session = await buildSession(dict, now);
      if (!session.length) break;
      expect(session.length).toBeLessThanOrEqual(15);
      for (const c of session) await gradeCard(c, Rating.Good, 1000, now);
      reviewed += session.length;
    }
    expect(reviewed).toBe(DAILY_REVIEW_CAP);
  });
});

describe('FSRS scheduling and knowledge', () => {
  it('matches the ts-fsrs reference for a new card', async () => {
    const now = new Date(Date.UTC(2026, 11, 15, 9));
    await db.sentences.put({ id: 'b:0:0:0', bookId: 'b', chapter: 0, block: 0, idx: 0, text: 'Il gatto dorme.', hash: 'h' });
    const item = await saveWord('gatto', 'gatto', 'b:0:0:0');
    const row = (await db.cards.where('itemId').equals(item.id).first())!;
    const mine = await gradeCard(row, Rating.Good, 1200, now);
    const ref = fsrs(generatorParameters({ enable_fuzz: true, request_retention: 0.9 })).next(createEmptyCard(new Date(row.due)), now, Rating.Good).card;
    expect(mine.due).toBe(ref.due.toISOString());
    expect(mine.stability).toBeCloseTo(ref.stability, 10);
    expect(mine.difficulty).toBeCloseTo(ref.difficulty, 10);
    expect((await db.knowledge.get('gatto'))?.status).toBe('learning');
  });

  it('marks a word known once a card is stable in review', async () => {
    const item = await saveWord('gatto', 'gatto', 'b:0:0:0');
    let row = (await db.cards.where('itemId').equals(item.id).first())!;
    let t = new Date(Date.UTC(2026, 0, 1));
    for (let i = 0; i < 6; i++) {
      row = await gradeCard(row, Rating.Easy, 1000, t);
      t = new Date(row.due);
    }
    expect(row.stability).toBeGreaterThanOrEqual(21);
    expect(await db.knowledge.get('gatto')).toMatchObject({ status: 'known', knownSource: 'review' });
  });
});

describe('chapter familiarity', () => {
  it('matches a hand count', () => {
    // "Il gatto dorme sotto il divano vicino alla finestra di Marco."
    // Words: il gatto dorme sotto il divano vicino alla finestra di = 10 (Marco is a name, left out).
    // A2 reader: below A2 counts (il, gatto, sotto, il = 4); divano is learning (+1); dorme is A2 and
    // unknown; vicino, alla, di are not in this test dictionary; finestra is B1.
    // Familiar 5 of 10. New lemmas: dormire, vicino, alla, finestra, di = 5.
    const k = new Map([['divano', 'learning' as const]]);
    const c = coverageOf(['Il gatto dorme sotto il divano vicino alla finestra di Marco.'], dict, k, 'A2');
    expect(c).toEqual({ words: 10, familiar: 5, newLemmas: 5, ratio: 0.5 });
    expect(coverageOf(['Il gatto dorme.'], dict, new Map([['gatto', 'ignored' as const]]), 'B1').familiar).toBe(2);
  });
});

describe('Anki export', () => {
  it('writes Anki header lines, bolds the word and quotes fields', () => {
    const s = { id: 'b:0:0:0', bookId: 'b', chapter: 0, block: 0, idx: 0, text: 'Il gatto, "nero", dorme.', hash: 'h', en: 'The black cat sleeps.' };
    const rows = ankiRows(
      [
        { id: '1', type: 'word', lemmaId: 'gatto', text: 'gatto', sentenceId: s.id, origin: 'saved', createdAt: at(0) },
        { id: '2', type: 'word', lemmaId: 'divano', text: 'divano', sentenceId: s.id, origin: 'auto', createdAt: at(0), deletedAt: at(1) }
      ],
      new Map([[s.id, s]]),
      dict
    );
    const csv = ankiCsv(rows).split('\n');
    expect(csv.slice(0, 4)).toEqual(['#separator:Comma', '#html:true', '#columns:Italian,English,Arabic,Sentence,Translation,Tags', '#tags column:6']);
    expect(csv[4]).toBe('gatto,cat,قطّ,"Il <b>gatto</b>, ""nero"", dorme.",The black cat sleeps.,leggo word saved b');
    expect(csv).toHaveLength(6);
  });
});

describe('dictation feedback', () => {
  it('ignores case and punctuation, but not accents', async () => {
    const { compareDictation } = await import('./dictation');
    const r = compareDictation('Marco beve il caffè, in piedi.', 'marco beve il caffe in piedi');
    expect(r.words.map((w) => `${w.text}:${w.ok ? 1 : 0}`)).toEqual(['Marco:1', 'beve:1', 'il:1', 'caffè:0', 'in:1', 'piedi:1']);
    expect(r.extra).toEqual(['caffe']);
    expect(compareDictation("L'ho visto.", "l'ho visto").words.every((w) => w.ok)).toBe(true);
  });
});
