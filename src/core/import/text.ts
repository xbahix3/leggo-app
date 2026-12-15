import type { DraftBlock, DraftChapter, ImportDraft, ImportWarning } from './draft';
import { ImportError, draftWordCount } from './draft';

/**
 * Plain text to chapters: used for .txt files, pasted text and the text that OCR recognises.
 * It repairs hard-wrapped lines and words hyphenated across lines, then finds chapter headings.
 */

const HEADING_WORD = /^(capitolo|cap\.|parte|libro|prologo|epilogo|introduzione|prefazione|premessa|postfazione|appendice|chapter|part)\b/i;
const ROMAN = /^[IVXLC]{1,7}\.?$/;
const NUMBER = /^\d{1,3}\.?$/;
const ENDS_SENTENCE = /[.!?…:;»"”’)]\s*$/;

export function normaliseText(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    .replace(/\u00AD/g, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n');
}

/** "parola-\nseguente" becomes "parolaseguente" when both sides are lower-case letters. */
export function dehyphenate(text: string): string {
  return text.replace(/([\p{Ll}])[-‐]\n[ \t]*([\p{Ll}])/gu, '$1$2');
}

function isHeadingLine(line: string): boolean {
  const s = line.trim();
  if (!s || s.length > 70) return false;
  if (/^#{1,3}\s+\S/.test(s)) return true;
  if (HEADING_WORD.test(s) && !/[.!?]\s*\S/.test(s.slice(0, -1))) return s.split(/\s+/).length <= 10;
  return ROMAN.test(s) || NUMBER.test(s);
}

function isShortTitle(line: string): boolean {
  const s = line.trim();
  return s.length > 0 && s.length <= 70 && !ENDS_SENTENCE.test(s.replace(/[.]$/, '')) && !/^[\p{Ll}]/u.test(s) && s.split(/\s+/).length <= 10;
}

/**
 * Lines inside a paragraph are joined unless the text keeps one paragraph per line
 * (most lines end a sentence), in which case each line is its own paragraph.
 */
function toParagraphs(text: string): string[] {
  const chunks = text.split(/\n\s*\n/).map((c) => c.trim()).filter(Boolean);
  const singleChunk = chunks.length <= 2 && text.split('\n').length > 6;
  const out: string[] = [];
  for (const chunk of chunks) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    const endings = lines.filter((l) => ENDS_SENTENCE.test(l)).length;
    // A title page: a few short lines with no sentence in them.
    const titleLines = lines.length > 1 && lines.length <= 4 && endings === 0 && lines.every((l) => l.length <= 60);
    const onePerLine = singleChunk || titleLines || (lines.length > 2 && endings / lines.length > 0.8);
    if (onePerLine) {
      for (const l of lines) out.push(l);
      continue;
    }
    // Keep a heading line apart from the paragraph that follows it.
    const current: string[] = [];
    for (const l of lines) {
      if (isHeadingLine(l) && current.length === 0) {
        out.push(l);
        continue;
      }
      current.push(l);
    }
    if (current.length) out.push(current.join(' ').replace(/\s+/g, ' '));
  }
  return out;
}

function headingTitle(h: string): string {
  return h.replace(/^#{1,3}\s+/, '').trim();
}

/** Split paragraphs into chapters at headings. Returns front matter (before the first heading) separately. */
function chaptersFromParagraphs(paras: string[]): { front: string[]; chapters: DraftChapter[] } {
  const front: string[] = [];
  const chapters: DraftChapter[] = [];
  let current: DraftChapter | null = null;
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i]!;
    if (isHeadingLine(p)) {
      let title = headingTitle(p);
      const next = paras[i + 1];
      if (next !== undefined && isShortTitle(next) && !isHeadingLine(next)) {
        title = ROMAN.test(title) || NUMBER.test(title) ? next.trim() : `${title.replace(/[.:]$/, '')}. ${next.trim()}`;
        i++;
      }
      current = { title, blocks: [] };
      chapters.push(current);
      continue;
    }
    const block: DraftBlock = { kind: 'p', text: p };
    if (current) current.blocks.push(block);
    else front.push(p);
  }
  return { front, chapters };
}

const PART_WORDS = 2500;

function splitBySize(blocks: DraftBlock[]): DraftChapter[] {
  const out: DraftChapter[] = [];
  let cur: DraftBlock[] = [];
  let words = 0;
  for (const b of blocks) {
    cur.push(b);
    words += draftWordCount([{ title: '', blocks: [b] }]);
    if (words >= PART_WORDS) {
      out.push({ title: `Parte ${out.length + 1}`, blocks: cur });
      cur = [];
      words = 0;
    }
  }
  if (cur.length) {
    if (out.length && words < PART_WORDS / 4) out[out.length - 1]!.blocks.push(...cur);
    else out.push({ title: `Parte ${out.length + 1}`, blocks: cur });
  }
  return out;
}

function looksLikeName(s: string): boolean {
  return /^(di\s+)?[\p{Lu}][\p{L}'’.-]+(\s+[\p{Lu}][\p{L}'’.-]+){0,3}$/u.test(s.trim()) && s.length < 50;
}

export function textToDraft(raw: string, opts: { title?: string; format: ImportDraft['format'] }): ImportDraft {
  const text = dehyphenate(normaliseText(raw));
  const paras = toParagraphs(text);
  if (!paras.length) throw new ImportError('empty');
  const { front, chapters } = chaptersFromParagraphs(paras);
  const warnings: ImportWarning[] = [];
  let title = opts.title?.trim() ?? '';
  let author = '';

  // Short lines before the first heading are a title page: title, then perhaps the author.
  const frontBlocks: DraftBlock[] = [];
  const shortFront = chapters.length > 0 && front.length <= 4 && front.every((f) => f.length <= 80);
  if (shortFront) {
    const [first, second] = front;
    if (first && (!title || opts.format === 'txt')) title = first.replace(/^#\s+/, '');
    if (second && looksLikeName(second)) author = second.replace(/^di\s+/i, '');
  } else {
    for (const f of front) frontBlocks.push({ kind: 'p', text: f });
  }

  let result: DraftChapter[];
  if (chapters.length === 0) {
    const words = draftWordCount([{ title: '', blocks: frontBlocks }]);
    if (words > PART_WORDS * 1.4) {
      result = splitBySize(frontBlocks);
      warnings.push({ kind: 'autoSplit' });
    } else {
      result = [{ title: title || 'Testo', blocks: frontBlocks }];
    }
  } else {
    result = chapters;
    if (frontBlocks.length) result.unshift({ title: 'Inizio', blocks: frontBlocks });
  }
  result = result.filter((c) => c.blocks.length > 0);
  if (!result.length) throw new ImportError('empty');
  return { title: title || result[0]!.title, author, format: opts.format, chapters: result, warnings };
}

/** Split a chapter's edited text back into blocks; a line that starts with "# " begins a new chapter. */
export function editedTextToChapters(title: string, text: string): DraftChapter[] {
  const out: DraftChapter[] = [{ title, blocks: [] }];
  for (const chunk of normaliseText(text).split(/\n\s*\n/)) {
    const lines = chunk.split('\n');
    let rest: string[] = [];
    const flush = () => {
      const lines = rest.map((l) => l.trim()).filter(Boolean);
      rest = [];
      if (!lines.length) return;
      // Several short lines kept apart are verse (or a list), as the chapter showed them.
      if (lines.length >= 2 && lines.every((l) => l.length <= 60)) {
        out[out.length - 1]!.blocks.push({ kind: 'verse', text: lines.join('\n') });
        return;
      }
      out[out.length - 1]!.blocks.push({ kind: 'p', text: lines.join(' ').replace(/\s+/g, ' ') });
    };
    for (const l of lines) {
      const m = /^#\s+(.+)$/.exec(l.trim());
      if (m) {
        flush();
        out.push({ title: m[1]!.trim(), blocks: [] });
      } else rest.push(l.trim());
    }
    flush();
  }
  return out.filter((c, i) => i === 0 || c.blocks.length > 0 || c.title);
}
