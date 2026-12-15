import Dexie, { type Table } from 'dexie';
import type { Book, Chapter, Sentence } from '../doc/model';

/** User and content stores (DATA_MODEL.md §2). Language packs are bundled, not stored, in this version. */

export type Mode = 'read' | 'listen';

export interface Position {
  bookId: string;
  mode: Mode;
  sentenceId: string;
  offsetMs?: number;
  at: string;
}

export interface Item {
  id: string;
  type: 'word' | 'phrase' | 'sentence';
  lemmaId?: string;
  text: string;
  sentenceId: string;
  origin: 'saved' | 'auto' | 'segna';
  note?: string;
  createdAt: string;
  deletedAt?: string;
}

export interface CardRow {
  id: string;
  itemId: string;
  kind: 'meaning' | 'cloze' | 'listen';
  due: string;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: number;
  lastReview?: string;
}

export interface ReviewLog {
  id?: number;
  cardId: string;
  rating: number;
  at: string;
  durationMs: number;
}

export interface Encounter {
  id?: number;
  sentenceId: string;
  bookId: string;
  lemmaId?: string;
  kind: 'seen' | 'lookup' | 'replay' | 'slowReplay' | 'mark' | 'translate' | 'fogClear';
  mode: Mode;
  at: string;
}

export interface Knowledge {
  lemmaId: string;
  status: 'new' | 'learning' | 'known' | 'ignored';
  lookups: number;
  firstSeenAt: string;
  lastSeenAt: string;
  knownSource?: 'review' | 'marked' | 'inferred';
  /** When the word first became known; used for the growth chart. */
  knownAt?: string;
}

export interface Highlight {
  id: string;
  bookId: string;
  sentenceId: string;
  colour: 'yellow' | 'green' | 'blue' | 'pink';
  createdAt: string;
}

export interface Note {
  id: string;
  bookId: string;
  sentenceId: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export interface Bookmark {
  id: string;
  bookId: string;
  sentenceId: string;
  createdAt: string;
}

export interface SessionRow {
  id?: number;
  bookId: string;
  mode: Mode;
  startedAt: string;
  endedAt: string;
  sentencesCovered: number;
  /** Active seconds, which can be less than the span from start to end. */
  seconds?: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

export interface StoredNote {
  sentenceId: string;
  bookId: string;
  en: string;
  ar: string;
}

export interface AudioAsset {
  key: string; // `${bookId}:${chapter}:${voiceId}`
  bookId: string;
  chapter: number;
  voiceId: string;
  mime: string;
  bytes: number;
  durationMs: number;
  status: 'partial' | 'ready';
  /** [sentenceId, startMs, endMs][] */
  timings: [string, number, number][];
  createdAt: string;
  /** The rendered chapter file, for voices made on this device. */
  blob?: Blob;
}

/** How a word should be read aloud: everywhere, or in one book only. */
export interface LexiconEntry {
  /** 'global' or a book id. */
  scope: string;
  /** The written word or phrase, as it appears in the text. */
  term: string;
  /** What the voice should read instead, in Italian spelling (stress with an accent: àncora). */
  spoken: string;
  updatedAt: string;
}

/** A shelf you name yourself (F-IM-05). */
export interface Collection {
  id: string;
  name: string;
  createdAt: string;
}

/** The file you imported, kept so you can check the text against it (optional; not in backups). */
export interface SourceFile {
  bookId: string;
  name: string;
  mime: string;
  bytes: number;
  /**
   * File contents as plain bytes, not a Blob: Safari can refuse Blobs in IndexedDB (private
   * browsing, and the WebKit test browser), while bytes always store.
   */
  data?: ArrayBuffer;
  /** Photo imports keep each page, made smaller, as JPEG bytes. */
  pages?: ArrayBuffer[];
  createdAt: string;
}

export interface CoverImage {
  bookId: string;
  data: ArrayBuffer;
  mime: string;
}

export const SCHEMA_VERSION = 3;

/** Stores the user owns: these go into a backup. */
export const USER_STORES = [
  'books', 'chapters', 'sentences', 'leggoNotes', 'items', 'cards', 'reviewLogs', 'encounters', 'knowledge',
  'highlights', 'notes', 'bookmarks', 'positions', 'sessions', 'settings', 'lexicon', 'collections'
] as const;

export class LeggoDB extends Dexie {
  books!: Table<Book, string>;
  chapters!: Table<Chapter, [string, number]>;
  sentences!: Table<Sentence, string>;
  leggoNotes!: Table<StoredNote, string>;
  items!: Table<Item, string>;
  cards!: Table<CardRow, string>;
  reviewLogs!: Table<ReviewLog, number>;
  encounters!: Table<Encounter, number>;
  knowledge!: Table<Knowledge, string>;
  highlights!: Table<Highlight, string>;
  notes!: Table<Note, string>;
  bookmarks!: Table<Bookmark, string>;
  positions!: Table<Position, [string, Mode]>;
  sessions!: Table<SessionRow, number>;
  settings!: Table<SettingRow, string>;
  meta!: Table<MetaRow, string>;
  audio!: Table<AudioAsset, string>;
  lexicon!: Table<LexiconEntry, [string, string]>;
  collections!: Table<Collection, string>;
  sourceFiles!: Table<SourceFile, string>;
  covers!: Table<CoverImage, string>;

  constructor(name = 'leggo') {
    super(name);
    this.version(1).stores({
      books: 'id, title, level, source, updatedAt',
      chapters: '[bookId+idx], bookId',
      sentences: 'id, [bookId+chapter], hash',
      leggoNotes: 'sentenceId, bookId',
      items: 'id, lemmaId, sentenceId, origin, createdAt',
      cards: 'id, itemId, due',
      reviewLogs: '++id, cardId, at',
      encounters: '++id, sentenceId, bookId, lemmaId, kind, at',
      knowledge: 'lemmaId, status',
      highlights: 'id, bookId, sentenceId',
      notes: 'id, bookId, sentenceId',
      bookmarks: 'id, bookId, sentenceId',
      positions: '[bookId+mode], bookId',
      sessions: '++id, bookId, startedAt',
      settings: 'key',
      meta: 'key',
      audio: 'key, bookId'
    });
    this.version(2).stores({
      lexicon: '[scope+term], scope'
    });
    this.version(3).stores({
      collections: 'id, name',
      sourceFiles: 'bookId',
      covers: 'bookId'
    });
  }
}

export let db = new LeggoDB();

/** Tests use a fresh database per case. */
export function useDatabase(name: string): LeggoDB {
  db.close();
  db = new LeggoDB(name);
  return db;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
