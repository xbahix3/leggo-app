import { db, type Mode } from '../store/db';
import { parseSentenceId } from '../doc/model';

export interface ResumeInfo {
  bookId: string;
  mode: Mode;
  sentenceId: string;
  chapter: number;
  at: string;
  /** Share of the book's sentences before this position, 0..1. */
  progress: number;
}

/** The most recent reading or listening position across all books. */
export async function lastPosition(): Promise<ResumeInfo | undefined> {
  const all = await db.positions.toArray();
  all.sort((a, b) => b.at.localeCompare(a.at));
  const p = all[0];
  if (!p) return undefined;
  return { ...p, chapter: parseSentenceId(p.sentenceId).chapter, progress: await bookProgress(p.bookId, p.sentenceId) };
}

export async function bookProgress(bookId: string, sentenceId: string): Promise<number> {
  const chapters = await db.chapters.where('bookId').equals(bookId).sortBy('idx');
  const total = chapters.reduce((n, c) => n + c.sentenceCount, 0);
  if (!total) return 0;
  const { chapter, block, idx } = parseSentenceId(sentenceId);
  let before = 0;
  for (const c of chapters) {
    if (c.idx < chapter) before += c.sentenceCount;
    else if (c.idx === chapter) {
      for (let b = 0; b < c.blocks.length && b <= block; b++) {
        const blk = c.blocks[b]!;
        before += b < block ? blk.sentenceIds.length : idx;
      }
    }
  }
  return Math.min(1, before / total);
}
