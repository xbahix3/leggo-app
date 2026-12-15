import type { DraftBlock, DraftChapter, ImportDraft, ImportWarning } from './draft';
import { ImportError } from './draft';
import { dehyphenate, textToDraft } from './text';

/**
 * Text-based PDF layout (F-IM-02): pdf.js gives positioned text; this turns lines into
 * paragraphs and chapters. Running headers, footers and page numbers are removed, words
 * hyphenated across lines are joined, and larger type or the PDF's outline marks chapters.
 */

export interface PdfLine {
  text: string;
  x: number;
  /** Baseline, from the top of the page (grows downwards). */
  y: number;
  /** Font size. */
  size: number;
  /** Width of the line, when known. */
  w?: number;
}

export interface PdfPage {
  lines: PdfLine[];
  height: number;
}

export interface PdfOutlineEntry {
  title: string;
  page: number;
  /** Where on the page the chapter starts, from the top, when the outline says. */
  y?: number;
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

const furniture = (t: string) => t.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
const PAGE_NUMBER = /^(pag\.?\s*)?(\d{1,4}|[ivxlc]{1,6})(\s*(\/|di)\s*\d{1,4})?$/i;

/** Lines that repeat at the top or bottom of many pages, and bare page numbers, are not reading text. */
export function stripFurniture(pages: PdfPage[]): { pages: PdfPage[]; removed: number } {
  const counts = new Map<string, number>();
  // Running heads and feet sit in the top or bottom tenth of the page.
  const edge = (p: PdfPage) => p.lines.filter((l) => l.y < p.height * 0.1 || l.y > p.height * 0.9);
  for (const p of pages) for (const key of new Set(edge(p).map((l) => furniture(l.text)))) counts.set(key, (counts.get(key) ?? 0) + 1);
  const threshold = Math.max(3, Math.ceil(pages.length * 0.4));
  let removed = 0;
  const out = pages.map((p) => {
    const edges = new Set(edge(p));
    const lines = p.lines.filter((l) => {
      if (!edges.has(l)) return true;
      const t = l.text.trim();
      const drop = PAGE_NUMBER.test(t) || (pages.length >= 3 && (counts.get(furniture(t)) ?? 0) >= threshold);
      if (drop) removed++;
      return !drop;
    });
    return { ...p, lines };
  });
  return { pages: out, removed };
}

interface Para {
  text: string;
  size: number;
  page: number;
  y: number;
}

const ENDS_SENTENCE = /[.!?…:»"”’)]$/;

function paragraphs(pages: PdfPage[]): { paras: Para[]; bodySize: number } {
  const all = pages.flatMap((p) => p.lines);
  const bodySize = median(all.map((l) => l.size));
  const bodyX = median(all.map((l) => l.x));
  const gaps: number[] = [];
  for (const p of pages) for (let i = 1; i < p.lines.length; i++) {
    const g = p.lines[i]!.y - p.lines[i - 1]!.y;
    if (g > 0) gaps.push(g);
  }
  const lineGap = median(gaps) || bodySize * 1.2;
  const right = (l: PdfLine) => l.x + (l.w ?? l.text.length * l.size * 0.5);
  const lineWidths = all.map(right);
  const fullWidth = median(lineWidths);

  const paras: Para[] = [];
  let cur: { lines: string[]; size: number; page: number; y: number } | null = null;
  const flush = () => {
    if (cur && cur.lines.length) {
      const text = dehyphenate(cur.lines.join('\n')).replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
      if (text) paras.push({ text, size: cur.size, page: cur.page, y: cur.y });
    }
    cur = null;
  };
  pages.forEach((p, pi) => {
    p.lines.forEach((l, li) => {
      const prev = li > 0 ? p.lines[li - 1] : undefined;
      const big = l.size > bodySize * 1.2;
      const sizeChange = cur !== null && Math.abs(cur.size - l.size) > bodySize * 0.15;
      const gap = prev ? l.y - prev.y : 0;
      const indent = l.x > bodyX + bodySize * 0.8;
      const prevShort = prev !== undefined && right(prev) < fullWidth * 0.85 && ENDS_SENTENCE.test(prev.text.trim());
      const newPara = !cur || sizeChange || big || gap > lineGap * 1.45 || (indent && prevShort) || (indent && !prev) || prevShort;
      // A paragraph that runs over a page break continues unless the next page starts a new one.
      const continuesFromPage = li === 0 && cur !== null && !big && !sizeChange && !indent && !ENDS_SENTENCE.test(cur.lines[cur.lines.length - 1]!.trim());
      if (newPara && !continuesFromPage) {
        flush();
        cur = { lines: [], size: l.size, page: pi, y: l.y - l.size };
      }
      cur!.lines.push(l.text);
    });
  });
  flush();
  return { paras, bodySize };
}

export function pdfToDraft(pagesIn: PdfPage[], opts: { title?: string; author?: string; outline?: PdfOutlineEntry[]; fileName?: string }): ImportDraft {
  const chars = pagesIn.reduce((n, p) => n + p.lines.reduce((m, l) => m + l.text.trim().length, 0), 0);
  if (chars < Math.max(80, pagesIn.length * 40)) throw new ImportError('scannedPdf');
  const { pages, removed } = stripFurniture(pagesIn);
  const { paras, bodySize } = paragraphs(pages);
  const warnings: ImportWarning[] = [];
  if (removed) warnings.push({ kind: 'headersRemoved', count: removed });
  const fileTitle = (opts.fileName ?? '').replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();

  let chapters: DraftChapter[] = [];
  const outline = (opts.outline ?? []).filter((o) => o.page >= 0).sort((a, b) => a.page - b.page);
  if (outline.length >= 2) {
    // Chapters start where the outline points; the heading there is the title, not text.
    const startsBefore = (o: PdfOutlineEntry, p: Para) => o.page < p.page || (o.page === p.page && (o.y ?? -Infinity) <= p.y + p.size);
    const same = (a: string, b: string) => a.replace(/\W+/gu, ' ').trim().toLowerCase() === b.replace(/\W+/gu, ' ').trim().toLowerCase();
    let oi = -1;
    for (const p of paras) {
      while (oi + 1 < outline.length && startsBefore(outline[oi + 1]!, p)) {
        oi++;
        chapters.push({ title: outline[oi]!.title, blocks: [] });
      }
      if (!chapters.length) chapters.push({ title: 'Inizio', blocks: [] });
      const ch = chapters[chapters.length - 1]!;
      const isTitle = ch.blocks.length === 0 && oi >= 0 && (same(p.text, ch.title) || (p.size > bodySize * 1.2 && p.text.length < 120));
      if (!isTitle) ch.blocks.push({ kind: 'p', text: p.text });
    }
  } else if (paras.some((p) => p.size > bodySize * 1.2)) {
    // No outline: larger type starts a chapter, and consecutive headings make one title.
    let pendingTitle: string[] = [];
    for (const p of paras) {
      if (p.size > bodySize * 1.2 && p.text.length < 120) {
        pendingTitle.push(p.text);
        continue;
      }
      if (pendingTitle.length || !chapters.length) {
        chapters.push({ title: pendingTitle.join('. ') || 'Inizio', blocks: [] });
        pendingTitle = [];
      }
      chapters[chapters.length - 1]!.blocks.push({ kind: 'p', text: p.text });
    }
  } else {
    // Plain text layout: the text importer finds "Capitolo" headings or splits by length.
    const d = textToDraft(paras.map((p) => p.text).join('\n\n'), { title: opts.title || fileTitle, format: 'pdf' });
    return { ...d, title: opts.title || d.title, author: opts.author || d.author, warnings: [...warnings, ...d.warnings] };
  }
  chapters = chapters.filter((c) => c.blocks.length);
  if (!chapters.length) throw new ImportError('empty');
  // A first chapter that holds only a title page is not a chapter.
  const first = chapters[0]!;
  let title = opts.title || '';
  if (chapters.length > 1 && first.blocks.length <= 3 && first.blocks.every((b: DraftBlock) => b.text.length < 80)) {
    if (!title) title = first.title !== 'Inizio' ? first.title : first.blocks[0]!.text;
    chapters.shift();
  }
  return { title: title || fileTitle || chapters[0]!.title, author: opts.author ?? '', format: 'pdf', chapters, warnings };
}
