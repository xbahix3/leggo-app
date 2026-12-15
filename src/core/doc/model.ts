/** Document model shared by the reader, the player and memory (DATA_MODEL.md §2). */

export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type BlockKind = 'p' | 'h' | 'quote' | 'verse' | 'list';

/** A token as [start, end] character offsets inside its sentence, plus whether it is a word. */
export interface Token {
  start: number;
  end: number;
  text: string;
  isWord: boolean;
}

export interface Sentence {
  id: string; // `${bookId}:${chapter}:${block}:${idx}`
  bookId: string;
  chapter: number;
  block: number;
  idx: number;
  text: string;
  hash: string;
  /** Hand-written or checked translations, when the book ships them (starter library). */
  en?: string;
  ar?: string;
}

export interface Block {
  kind: BlockKind;
  sentenceIds: string[];
}

export interface Chapter {
  bookId: string;
  idx: number;
  title: string;
  blocks: Block[];
  sentenceCount: number;
  wordCount: number;
}

export interface CoverSpec {
  hue: number;
  emblem: number;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  language: 'it';
  level: Level;
  source: 'starter' | 'import';
  format: 'starter' | 'epub' | 'pdf' | 'txt' | 'paste' | 'photo';
  cover: CoverSpec;
  blurb?: { en: string; ar: string };
  wordCount: number;
  chapterCount: number;
  archived: boolean;
  /** Collections you put the book in (F-IM-05). */
  collectionIds?: string[];
  /** True when the book's own cover picture is stored in `covers`. */
  hasCover?: boolean;
  /** The level was estimated from the book's vocabulary at import. */
  levelEstimated?: boolean;
  /** A starter story's easier retelling points back to the story it retells; it stays off the shelves. */
  versionOf?: string;
  /** The story's easier retelling, when it has one. */
  easierId?: string;
  createdAt: string;
  updatedAt: string;
}

export function sentenceId(bookId: string, chapter: number, block: number, idx: number): string {
  return `${bookId}:${chapter}:${block}:${idx}`;
}

export function parseSentenceId(id: string): { bookId: string; chapter: number; block: number; idx: number } {
  const parts = id.split(':');
  const idx = Number(parts.pop());
  const block = Number(parts.pop());
  const chapter = Number(parts.pop());
  return { bookId: parts.join(':'), chapter, block, idx };
}
