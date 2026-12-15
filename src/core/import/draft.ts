import type { BlockKind, Book } from '../doc/model';

/**
 * What an importer produces before anything is stored (F-IM-04): you see it in the preview,
 * fix titles and chapters, and only then is it written to the library in one transaction.
 */
export interface DraftBlock {
  kind: BlockKind;
  /** For verse and list blocks, one line or item per line. */
  text: string;
}

export interface DraftChapter {
  title: string;
  blocks: DraftBlock[];
}

export type ImportWarning =
  | { kind: 'footnotes'; count: number }
  | { kind: 'notItalian' }
  | { kind: 'autoSplit' }
  | { kind: 'headersRemoved'; count: number }
  | { kind: 'lowConfidence'; pages: number[] };

export interface ImportDraft {
  title: string;
  author: string;
  format: Exclude<Book['format'], 'starter'>;
  chapters: DraftChapter[];
  warnings: ImportWarning[];
  cover?: Blob;
}

export type ImportErrorCode = 'drm' | 'notEpub' | 'pdfPassword' | 'scannedPdf' | 'empty' | 'unsupported' | 'damaged';

export class ImportError extends Error {
  constructor(public code: ImportErrorCode, message?: string) {
    super(message ?? code);
  }
}

/** Text of a chapter as one string, for word counts and the editor. */
export function chapterText(ch: DraftChapter): string {
  return ch.blocks.map((b) => b.text).join('\n\n');
}

export function draftWordCount(chs: DraftChapter[]): number {
  let n = 0;
  for (const ch of chs) for (const b of ch.blocks) n += (b.text.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) ?? []).length;
  return n;
}
