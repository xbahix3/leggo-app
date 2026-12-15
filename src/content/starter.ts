import type { Book, Chapter, Level, Sentence } from '../core/doc/model';
import { sentenceId } from '../core/doc/model';
import { sentenceHash } from '../core/doc/hash';
import { countWords } from '../core/doc/segment';

/** Raw starter story file format (src/content/stories/*.json). */
export interface StoryFile {
  id: string;
  title: string;
  author: string;
  level: Level;
  cover: { hue: number; emblem: number };
  blurb: { en: string; ar: string };
  chapters: { title: string; paragraphs: [string, string, string][][] }[];
  notes: Record<string, { en: string; ar: string }>;
  /** A simpler retelling at a lower level, built as its own book (F-LIB easier versions). */
  easier?: { level: Level; chapters: StoryFile['chapters']; notes?: Record<string, { en: string; ar: string }> };
}

export interface BuiltBook {
  book: Book;
  chapters: Chapter[];
  sentences: Sentence[];
  notes: Record<string, { en: string; ar: string }>;
}

const files = import.meta.glob<StoryFile>('./stories/*.json', { eager: true, import: 'default' });

export { STARTER_VERSION } from './starter-version';

export function buildStory(story: StoryFile, now = new Date(0).toISOString(), bookId = `starter-${story.id}`): BuiltBook {
  const chapters: Chapter[] = [];
  const sentences: Sentence[] = [];
  const notes: Record<string, { en: string; ar: string }> = {};
  let totalWords = 0;
  story.chapters.forEach((ch, ci) => {
    let chapterWords = 0;
    const blocks = ch.paragraphs.map((para, bi) => {
      const ids = para.map(([it, en, ar], si) => {
        const id = sentenceId(bookId, ci, bi, si);
        sentences.push({ id, bookId, chapter: ci, block: bi, idx: si, text: it, hash: sentenceHash(it), en, ar });
        chapterWords += countWords(it);
        return id;
      });
      return { kind: 'p' as const, sentenceIds: ids };
    });
    totalWords += chapterWords;
    chapters.push({ bookId, idx: ci, title: ch.title, blocks, sentenceCount: blocks.reduce((n, b) => n + b.sentenceIds.length, 0), wordCount: chapterWords });
  });
  for (const [key, note] of Object.entries(story.notes)) {
    const [c, b, s] = key.split(':').map(Number);
    notes[sentenceId(bookId, c!, b!, s!)] = note;
  }
  const book: Book = {
    id: bookId,
    title: story.title,
    author: story.author,
    language: 'it',
    level: story.level,
    source: 'starter',
    format: 'starter',
    cover: story.cover,
    blurb: story.blurb,
    wordCount: totalWords,
    chapterCount: chapters.length,
    archived: false,
    createdAt: now,
    updatedAt: now
  };
  return { book, chapters, sentences, notes };
}

export function starterStories(): StoryFile[] {
  return Object.keys(files)
    .sort()
    .map((k) => files[k]!);
}

export function buildStarterLibrary(): BuiltBook[] {
  return starterStories().flatMap((s) => {
    const main = buildStory(s);
    if (!s.easier) return [main];
    const easierId = `${main.book.id}-easier`;
    const easy = buildStory({ ...s, level: s.easier.level, chapters: s.easier.chapters, notes: s.easier.notes ?? {} }, undefined, easierId);
    easy.book.versionOf = main.book.id;
    main.book.easierId = easierId;
    return [main, easy];
  });
}

/** The book a reader means when they pick a story: easier retellings fold into their original. */
export function isShelfBook(b: { versionOf?: string }): boolean {
  return !b.versionOf;
}
