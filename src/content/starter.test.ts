import { describe, expect, it } from 'vitest';
import { buildStarterLibrary, isShelfBook, starterStories } from './starter';
import { getDictionary } from '../core/lang/load';
import { analyse } from '../core/lang/lemmatize';
import { tokenize } from '../core/doc/segment';

describe('starter library', () => {
  const books = buildStarterLibrary();

  it('ships 8 graded stories from A1 to B1', () => {
    const shelf = books.filter((b) => isShelfBook(b.book));
    expect(shelf).toHaveLength(8);
    expect(new Set(shelf.map((b) => b.book.level))).toEqual(new Set(['A1', 'A2', 'B1']));
  });

  it('gives every A2 and B1 story an easier retelling one level down, with the same chapters', () => {
    const order = ['A1', 'A2', 'B1', 'B2'];
    for (const s of starterStories()) {
      const main = books.find((b) => b.book.id === `starter-${s.id}`)!;
      const easy = books.find((b) => b.book.versionOf === main.book.id);
      if (s.level === 'A1') {
        expect(easy, s.id).toBeUndefined();
        continue;
      }
      expect(easy, s.id).toBeDefined();
      expect(main.book.easierId).toBe(easy!.book.id);
      expect(order.indexOf(easy!.book.level)).toBe(order.indexOf(main.book.level) - 1);
      expect(easy!.chapters.map((c) => c.title)).toEqual(main.chapters.map((c) => c.title));
      expect(easy!.book.title).toBe(main.book.title);
      // Shorter sentences on average: that is what makes it easier to read.
      const avg = (b: typeof main) => b.book.wordCount / b.sentences.length;
      expect(avg(easy!), s.id).toBeLessThan(avg(main));
      expect(easy!.sentences.every((x) => x.id.startsWith(`${easy!.book.id}:`))).toBe(true);
    }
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
