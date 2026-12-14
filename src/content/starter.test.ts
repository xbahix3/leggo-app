import { describe, expect, it } from 'vitest';
import { buildStarterLibrary, starterStories } from './starter';
import { getDictionary } from '../core/lang/load';
import { analyse } from '../core/lang/lemmatize';
import { tokenize } from '../core/doc/segment';

describe('starter library', () => {
  const books = buildStarterLibrary();

  it('ships 8 graded stories from A1 to B1', () => {
    expect(books).toHaveLength(8);
    expect(new Set(books.map((b) => b.book.level))).toEqual(new Set(['A1', 'A2', 'B1']));
  });

  it('gives every sentence an English and an Arabic translation', () => {
    for (const b of books) for (const s of b.sentences) {
      expect(s.en, s.id).toBeTruthy();
      expect(s.ar, s.id).toMatch(/[؀-ۿ]/);
    }
  });

  it('anchors every grammar note to an existing sentence', () => {
    for (const b of books) {
      const ids = new Set(b.sentences.map((s) => s.id));
      for (const id of Object.keys(b.notes)) expect(ids.has(id), id).toBe(true);
    }
  });

  it('resolves every word of every story in the dictionary', () => {
    const dict = getDictionary();
    const missing: string[] = [];
    for (const b of books) for (const s of b.sentences) for (const t of tokenize(s.text)) {
      if (t.isWord && !/^\d/.test(t.text) && analyse(dict, t.text).candidates.length === 0) missing.push(`${t.text} (${s.id})`);
    }
    expect(missing).toEqual([]);
  });

  it('keeps sentence ids stable', () => {
    expect(books[0]!.sentences[0]!.id).toBe('starter-caffe-di-marco:0:0:0');
    expect(starterStories()[0]!.id).toBe('caffe-di-marco');
  });
});
