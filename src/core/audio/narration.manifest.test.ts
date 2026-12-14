import { describe, expect, it } from 'vitest';
import manifest from '../../../public/audio/starter/manifest.json';
import { buildStarterLibrary } from '../../content/starter';
import type { NarrationManifest } from './narration';

describe('starter narration manifest', () => {
  const m = manifest as unknown as NarrationManifest;
  const library = buildStarterLibrary();

  it('has every chapter of every starter story', () => {
    for (const b of library) {
      expect(Object.keys(m.books[b.book.id]?.chapters ?? {}).length, b.book.id).toBe(b.chapters.length);
    }
  });

  it('times every sentence, in reading order, without overlaps', () => {
    for (const b of library) {
      for (const ch of b.chapters) {
        const n = m.books[b.book.id]!.chapters[String(ch.idx)]!;
        const ids = ch.blocks.flatMap((bl) => bl.sentenceIds);
        expect(n.marks.map((x) => x[0])).toEqual(ids);
        let last = 0;
        for (const [, start, end] of n.marks) {
          expect(start).toBeGreaterThanOrEqual(last);
          expect(end).toBeGreaterThan(start);
          last = end;
        }
        expect(n.durationMs).toBeGreaterThanOrEqual(last);
      }
    }
  });
});
