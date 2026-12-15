// @vitest-environment node
import { expect, it } from 'vitest';
import { readPdf } from './pdf';
import { summarise } from './golden';
import pdfData from './fixtures/lettere.pdf?inline';
import golden from './fixtures/lettere.pdf.golden.json';

it('reads a text PDF made by LibreOffice: outline chapters, title and author (golden file)', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;
  const bytes = Uint8Array.from(atob(pdfData.split(',')[1]!), (c) => c.charCodeAt(0));
  const d = await readPdf(bytes, 'lettere.pdf');
  expect(summarise(d)).toEqual(golden);
  expect(d.chapters.map((c) => c.title)).toEqual(['Prima lettera', 'Seconda lettera']);
}, 30000);
