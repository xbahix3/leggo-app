import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Book } from '../core/doc/model';
import { db } from '../core/store/db';
import './cover.css';

/** Generated covers: a shared grid, the title in the reading font, a level badge and a geometric emblem. */
const EMBLEMS = [
  'M20 70 A30 30 0 0 1 80 70', // cup / arch
  'M25 75 V40 L50 22 L75 40 V75 Z', // house
  'M15 60 H85 M25 60 L35 45 H65 L75 60', // train
  'M30 30 C30 60 70 60 70 30 M50 55 V80', // whisk
  'M50 20 L75 50 L50 80 L25 50 Z', // tile
  'M25 30 H75 V70 H25 Z M25 30 L50 52 L75 30', // envelope
  'M15 65 Q50 35 85 65 M30 65 V75 M70 65 V75', // bridge
  'M50 18 C66 30 66 45 56 52 C70 60 66 80 50 82 C34 80 30 60 44 52 C34 45 34 30 50 18 Z' // violin body
];

/** An imported book's own cover picture, when it has one. */
function useCoverUrl(bookId: string | undefined, has: boolean | undefined): string | null {
  const row = useLiveQuery(async () => (bookId && has ? ((await db.covers.get(bookId)) ?? null) : null), [bookId, has]);
  const url = useMemo(() => (row ? URL.createObjectURL(new Blob([row.data], { type: row.mime })) : null), [row]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

export function Cover({ book, size = 'md' }: { book: Pick<Book, 'title' | 'level' | 'cover' | 'author'> & Partial<Pick<Book, 'id' | 'hasCover'>>; size?: 'sm' | 'md' | 'lg' }) {
  const url = useCoverUrl(book.id, book.hasCover);
  const hue = book.cover.hue;
  const emblem = EMBLEMS[book.cover.emblem % EMBLEMS.length]!;
  if (url) {
    return (
      <div className={`cover cover-${size} cover-image`} role="img" aria-label={`${book.title}, ${book.level}`}>
        <img src={url} alt="" />
        <span className="cover-level">{book.level}</span>
      </div>
    );
  }
  return (
    <div
      className={`cover cover-${size}`}
      style={{ ['--cover-hue' as string]: String(hue) }}
      role="img"
      aria-label={`${book.title}, ${book.level}`}
    >
      <svg className="cover-emblem" viewBox="0 0 100 100" aria-hidden="true">
        <path d={emblem} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="cover-level">{book.level}</span>
      <span className="cover-title" lang="it">{book.title}</span>
    </div>
  );
}
