import { LOW_CONFIDENCE } from './ocrText';

/**
 * Photo and scan import (F-IM-03): Tesseract runs in a worker on this device. Its files
 * (about 6 MB) come from Leggo's own site the first time, then stay cached for offline use.
 * Photos are never sent anywhere.
 */

export interface OcrPage {
  /** The photo, made smaller, kept so you can check the text against it. */
  image: Blob;
  text: string;
  confidence: number;
}

export const OCR_PACK_MB = 6;
const MAX_SIDE = 2200;

function asset(path: string): string {
  return new URL(path, document.baseURI).href;
}

async function toCanvas(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas;
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', 0.82));
}

export interface OcrProgress {
  page: number;
  pages: number;
  /** 0 to 1 within the current step. */
  progress: number;
  stage: 'loading' | 'recognising';
}

export async function recognisePhotos(files: Blob[], onProgress?: (p: OcrProgress) => void): Promise<OcrPage[]> {
  const { createWorker, OEM, PSM } = await import('tesseract.js');
  let page = 0;
  const worker = await createWorker('ita', OEM.LSTM_ONLY, {
    workerPath: asset('ocr/worker.min.js'),
    corePath: asset('ocr/'),
    langPath: asset('ocr/'),
    gzip: true,
    workerBlobURL: false,
    cacheMethod: 'none',
    logger: (m) => {
      const loading = m.status.startsWith('loading') || m.status.startsWith('initializ');
      onProgress?.({ page: page + 1, pages: files.length, progress: m.progress, stage: loading ? 'loading' : 'recognising' });
    }
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: '0' });
    const out: OcrPage[] = [];
    for (; page < files.length; page++) {
      const canvas = await toCanvas(files[page]!);
      const { data } = await worker.recognize(canvas);
      out.push({ image: await canvasBlob(canvas), text: data.text.trim(), confidence: Math.round(data.confidence) });
    }
    return out;
  } finally {
    await worker.terminate();
  }
}

export function lowConfidencePages(pages: OcrPage[]): number[] {
  return pages.map((p, i) => (p.confidence < LOW_CONFIDENCE ? i : -1)).filter((i) => i >= 0);
}
