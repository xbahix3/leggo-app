import { describe, expect, it } from 'vitest';
import { getDictionary } from './load';
import { isCognate, parsePonte, ponteFor } from './ponte';
import type { Lemma } from './dictionary';

const L = (lemma: string, en: string, pos: Lemma['pos'] = 'n'): Lemma => ({ id: lemma, lemma, pos, level: 'A1', en, ar: '' });

describe('ponte', () => {
  it('parses the list and keeps both notes for a word with two', () => {
    const m = parsePonte('# c\nmagazzino|arabic|1|From Arabic.|x\nmagazzino|false|1|A warehouse.|y\nbad|other|1|x|y');
    expect(m.get('magazzino')?.map((n) => n.kind)).toEqual(['arabic', 'false']);
    expect(m.has('bad')).toBe(false);
  });

  it('spots spelling matches and leaves unrelated words alone', () => {
    expect(isCognate(L('nazione', 'nation'))).toBe(true);
    expect(isCognate(L('città', 'city'))).toBe(true);
    expect(isCognate(L('famoso', 'famous', 'adj'))).toBe(true);
    expect(isCognate(L('importante', 'important', 'adj'))).toBe(true);
    expect(isCognate(L('finestra', 'window'))).toBe(false);
    expect(isCognate(L('mano', 'hand'))).toBe(false);
  });

  it('puts false friends first and never calls a false friend a cognate', () => {
    const dict = getDictionary();
    for (const id of ['camera', 'parenti', 'libreria', 'fattoria']) {
      const lemma = dict.lemmas.get(id);
      if (!lemma) continue;
      const notes = ponteFor(lemma);
      expect(notes[0]?.kind).toBe('false');
      expect(notes.some((n) => n.kind === 'cognate')).toBe(false);
    }
    const zucchero = dict.lemmas.get('zucchero');
    expect(zucchero && ponteFor(zucchero)[0]).toMatchObject({ kind: 'arabic', sure: true, source: 'list' });
  });

  it('marks uncertain origins', () => {
    const notes = parsePonte('ragazzo|arabic|0|Possibly…|ربّما…').get('ragazzo');
    expect(notes?.[0]?.sure).toBe(false);
  });
});
