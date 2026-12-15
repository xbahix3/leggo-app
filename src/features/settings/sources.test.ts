import { describe, expect, it } from 'vitest';
import pkg from '../../../package.json';
import source from './SourcesPage.tsx?raw';

/** Every library that ships inside Leggo is named on the Sources and licences page. */
const ALIASES: Record<string, string> = {
  '@huggingface/tokenizers': 'Tokenizers.js',
  '@tesseract.js-data/ita': 'Tesseract',
  'tesseract.js': 'Tesseract.js',
  'pdfjs-dist': 'PDF.js',
  'onnxruntime-web': 'ONNX Runtime Web',
  'react-dom': 'React',
  'react-router': 'React Router'
};

const squash = (s: string) => s.toLowerCase().replace(/[\s-]/g, '');

describe('Sources and licences page', () => {
  it('names every runtime dependency', () => {
    const deps = Object.keys(pkg.dependencies);
    const page = squash(source);
    const missing = deps.filter((d) => !page.includes(squash(ALIASES[d] ?? d.replace('@fontsource-variable/', ''))));
    expect(missing).toEqual([]);
  });
});
