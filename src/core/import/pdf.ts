import type { ImportDraft } from './draft';
import { ImportError } from './draft';
import { pdfToDraft, type PdfLine, type PdfOutlineEntry, type PdfPage } from './pdfLayout';

/**
 * Reads a text-based PDF with pdf.js, on this device. pdf.js is loaded only when you import a
 * PDF, and its worker runs off the main thread. Scanned PDFs (pages that are only pictures)
 * are refused with a pointer to photo import.
 */

interface TextItem {
  str: string;
  transform: number[];
  width: number;
  hasEOL?: boolean;
}

export async function readPdf(bytes: Uint8Array, fileName: string, onProgress?: (done: number, total: number) => void): Promise<ImportDraft> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.min.mjs');
  if (!pdfjs.GlobalWorkerOptions.workerPort && typeof Worker !== 'undefined') {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url), { type: 'module' });
  }
  const task = pdfjs.getDocument({ data: bytes, disableFontFace: true, useSystemFonts: false });
  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    const name = (e as { name?: string }).name ?? '';
    if (name === 'PasswordException') throw new ImportError('pdfPassword');
    throw new ImportError('damaged');
  }
  const pages: PdfPage[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const lines: PdfLine[] = [];
    let cur: PdfLine | null = null;
    for (const raw of content.items as TextItem[]) {
      if (!('str' in raw)) continue;
      const [a, b, , , e, f] = raw.transform as [number, number, number, number, number, number];
      // pdf.js marks line ends with empty items; their position belongs to the next line.
      if (!raw.str.trim()) {
        if (cur && raw.str && !/\s$/.test(cur.text)) cur.text += ' ';
        if (raw.hasEOL && cur) {
          lines.push(cur);
          cur = null;
        }
        continue;
      }
      const size = Math.hypot(a, b);
      const y = vp.height - f;
      if (cur && Math.abs(cur.y - y) > size * 0.5) {
        lines.push(cur);
        cur = null;
      }
      if (!cur) cur = { text: raw.str, x: e, y, size, w: raw.width };
      else {
        const gap = e - (cur.x + (cur.w ?? 0));
        if (gap > size * 0.15 && !/\s$/.test(cur.text) && !/^\s/.test(raw.str)) cur.text += ' ';
        cur.text += raw.str;
        cur.w = e + raw.width - cur.x;
        cur.size = Math.max(cur.size, size);
      }
      if (raw.hasEOL) {
        lines.push(cur);
        cur = null;
      }
    }
    if (cur) lines.push(cur);
    pages.push({ lines: lines.map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ') })).filter((l) => l.text.trim()), height: vp.height });
    page.cleanup();
    onProgress?.(i, doc.numPages);
  }

  const outline: PdfOutlineEntry[] = [];
  try {
    for (const item of (await doc.getOutline()) ?? []) {
      const dest = (typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest) as unknown[] | null;
      const ref = dest?.[0];
      const page = ref && typeof ref === 'object' ? await doc.getPageIndex(ref as never) : typeof ref === 'number' ? ref : -1;
      if (page < 0) continue;
      const mode = (dest?.[1] as { name?: string } | undefined)?.name;
      const top = mode === 'XYZ' ? dest?.[3] : mode === 'FitH' || mode === 'FitBH' ? dest?.[2] : null;
      const height = pages[page]?.height ?? 0;
      outline.push({ title: item.title.trim(), page, ...(typeof top === 'number' && height ? { y: height - top } : {}) });
    }
  } catch {
    // An outline that can't be read is ignored; headings are used instead.
  }
  const info = ((await doc.getMetadata().catch(() => null))?.info ?? {}) as { Title?: string; Author?: string };
  await task.destroy();
  return pdfToDraft(pages, { title: info.Title?.trim() ?? '', author: info.Author?.trim() ?? '', outline, fileName });
}
