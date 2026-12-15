import { strFromU8, unzipSync } from 'fflate';
import type { BlockKind } from '../doc/model';
import type { DraftBlock, DraftChapter, ImportDraft, ImportWarning } from './draft';
import { ImportError } from './draft';

/**
 * EPUB 2 and 3 import (F-IM-01): container, OPF metadata, spine order and table of contents,
 * then XHTML to blocks. Footnotes are left out of the reading text; verse keeps its lines.
 * Books with DRM are refused: the encrypted text can't be read without the seller's app.
 */

/** Font obfuscation is not DRM: these algorithms only scramble embedded fonts. */
const FONT_OBFUSCATION = new Set(['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC']);

type Files = Record<string, Uint8Array>;

function resolve(base: string, href: string): string {
  const clean = decodeURIComponent(href.split('#')[0]!);
  const parts = base.split('/').slice(0, -1);
  for (const seg of clean.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.' && seg !== '') parts.push(seg);
  }
  return parts.join('/');
}

function parseXml(text: string, type: DOMParserSupportedType = 'application/xml'): Document {
  const doc = new DOMParser().parseFromString(text, type);
  if (doc.getElementsByTagName('parsererror').length && type !== 'text/html') return new DOMParser().parseFromString(text, 'text/html');
  return doc;
}

function byLocal(root: Document | Element, name: string): Element[] {
  return Array.from(root.getElementsByTagName('*')).filter((e) => e.localName === name);
}

function file(files: Files, path: string): string | undefined {
  const bytes = files[path] ?? files[Object.keys(files).find((k) => k.toLowerCase() === path.toLowerCase()) ?? ''];
  return bytes ? strFromU8(bytes) : undefined;
}

function checkDrm(files: Files): void {
  if (files['META-INF/rights.xml']) throw new ImportError('drm');
  const enc = file(files, 'META-INF/encryption.xml');
  if (!enc) return;
  const doc = parseXml(enc);
  for (const m of byLocal(doc, 'EncryptionMethod')) {
    const alg = m.getAttribute('Algorithm') ?? '';
    if (!FONT_OBFUSCATION.has(alg)) throw new ImportError('drm');
  }
}

interface ManifestItem {
  id: string;
  path: string;
  mediaType: string;
  properties: string;
}

/** Table of contents: file path to the first title that points into it. */
function readToc(files: Files, opfPath: string, manifest: Map<string, ManifestItem>, tocId: string | null): Map<string, string> {
  const titles = new Map<string, string>();
  const nav = [...manifest.values()].find((m) => m.properties.split(/\s+/).includes('nav'));
  if (nav) {
    const doc = parseXml(file(files, nav.path) ?? '', 'application/xhtml+xml');
    const tocNav = byLocal(doc, 'nav').find((n) => (n.getAttribute('epub:type') ?? n.getAttributeNS('http://www.idpf.org/2007/ops', 'type') ?? '').includes('toc')) ?? byLocal(doc, 'nav')[0];
    for (const a of tocNav ? byLocal(tocNav, 'a') : []) {
      const href = a.getAttribute('href');
      const text = (a.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (href && text) {
        const p = resolve(nav.path, href);
        if (!titles.has(p)) titles.set(p, text);
      }
    }
    if (titles.size) return titles;
  }
  const ncx = (tocId && manifest.get(tocId)) || [...manifest.values()].find((m) => m.mediaType === 'application/x-dtbncx+xml');
  if (ncx) {
    const doc = parseXml(file(files, ncx.path) ?? '');
    for (const point of byLocal(doc, 'navPoint')) {
      const label = byLocal(point, 'text')[0]?.textContent?.replace(/\s+/g, ' ').trim();
      const src = byLocal(point, 'content')[0]?.getAttribute('src');
      if (label && src) {
        const p = resolve(ncx.path, src);
        if (!titles.has(p)) titles.set(p, label);
      }
    }
  }
  void opfPath;
  return titles;
}

const BLOCK_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'li', 'pre', 'dd', 'dt', 'figcaption', 'tr']);
const CONTAINER_TAGS = new Set(['body', 'section', 'article', 'div', 'main', 'header', 'footer', 'ul', 'ol', 'dl', 'blockquote', 'table', 'tbody', 'thead', 'figure', 'hgroup']);
const SKIP_TAGS = new Set(['script', 'style', 'nav', 'img', 'svg', 'math', 'audio', 'video', 'head', 'title']);
const NOTE_TYPES = /\b(footnote|endnote|rearnote|note|footnotes|endnotes|rearnotes)\b/;
const VERSE_CLASS = /\b(poem|poetry|verse|poesia|stanza|versi|lg)\b/i;

function epubType(el: Element): string {
  return el.getAttribute('epub:type') ?? el.getAttributeNS('http://www.idpf.org/2007/ops', 'type') ?? el.getAttribute('role') ?? '';
}

function isNote(el: Element): boolean {
  const t = epubType(el);
  if (el.localName === 'aside' && (NOTE_TYPES.test(t) || /doc-(foot|end)note/.test(t))) return true;
  return /doc-(footnote|endnote|endnotes)/.test(t) || /\b(footnote|endnote|endnotes|footnotes)\b/.test(t);
}

function isNoteRef(el: Element): boolean {
  if (/noteref|doc-noteref/.test(epubType(el))) return true;
  if (el.localName === 'sup') {
    const text = (el.textContent ?? '').trim();
    return /^[\d*†‡§]{1,3}$/.test(text);
  }
  if (el.localName === 'a' && (el.getAttribute('href') ?? '').includes('#')) {
    const text = (el.textContent ?? '').trim();
    return /^\[?[\d*]{1,3}\]?$/.test(text);
  }
  return false;
}

interface Walk {
  blocks: DraftBlock[];
  headings: string[];
  notes: number;
}

/** Text of an inline run, with <br> as a newline and footnote markers removed. */
function inlineText(el: Node, w: Walk): string {
  let out = '';
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === 3) out += child.nodeValue ?? '';
    else if (child.nodeType === 1) {
      const e = child as Element;
      if (SKIP_TAGS.has(e.localName)) continue;
      if (e.localName === 'br') out += '\n';
      else if (isNoteRef(e)) w.notes++;
      else out += inlineText(e, w);
    }
  }
  return out;
}

function hasBlockChild(el: Element): boolean {
  return Array.from(el.children).some((c) => BLOCK_TAGS.has(c.localName) || CONTAINER_TAGS.has(c.localName));
}

function pushBlock(w: Walk, kind: BlockKind, raw: string): void {
  if (kind === 'verse' || kind === 'list') {
    const lines = raw.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (lines.length) w.blocks.push({ kind, text: lines.join('\n') });
    return;
  }
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text) w.blocks.push({ kind, text });
}

function walk(el: Element, w: Walk, verse: boolean, quote = false): void {
  for (const child of Array.from(el.children)) {
    const tag = child.localName;
    if (SKIP_TAGS.has(tag)) continue;
    if (isNote(child)) {
      w.notes++;
      continue;
    }
    const inVerse = verse || VERSE_CLASS.test(child.getAttribute('class') ?? '') || /\bz3998:(poem|verse)/.test(epubType(child));
    if (/^h[1-6]$/.test(tag)) {
      const text = inlineText(child, w).replace(/\s+/g, ' ').trim();
      if (text) {
        w.headings.push(text);
        w.blocks.push({ kind: 'h', text });
      }
      continue;
    }
    const inQuote = quote || tag === 'blockquote';
    if (CONTAINER_TAGS.has(tag) && hasBlockChild(child)) {
      walk(child, w, inVerse, inQuote);
      continue;
    }
    if (BLOCK_TAGS.has(tag) || CONTAINER_TAGS.has(tag) || tag === 'span' || tag === 'a') {
      const raw = inlineText(child, w);
      const lines = raw.split('\n').filter((l) => l.trim());
      const kind: BlockKind = inVerse || (lines.length >= 3 && lines.every((l) => l.trim().length <= 60)) ? 'verse' : tag === 'li' ? 'list' : inQuote ? 'quote' : 'p';
      pushBlock(w, kind, raw);
    }
  }
}

export interface EpubOptions {
  fileName?: string;
}

export function epubToDraft(bytes: Uint8Array, opts: EpubOptions = {}): ImportDraft {
  let files: Files;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new ImportError('notEpub');
  }
  const container = file(files, 'META-INF/container.xml');
  if (!container) throw new ImportError('notEpub');
  checkDrm(files);
  const opfPath = byLocal(parseXml(container), 'rootfile')[0]?.getAttribute('full-path');
  const opfText = opfPath ? file(files, opfPath) : undefined;
  if (!opfPath || !opfText) throw new ImportError('damaged');
  const opf = parseXml(opfText);

  const meta = (name: string) => byLocal(opf, name)[0]?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const manifest = new Map<string, ManifestItem>();
  for (const it of byLocal(opf, 'item')) {
    const id = it.getAttribute('id');
    const href = it.getAttribute('href');
    if (id && href) manifest.set(id, { id, path: resolve(opfPath, href), mediaType: it.getAttribute('media-type') ?? '', properties: it.getAttribute('properties') ?? '' });
  }
  const spineEl = byLocal(opf, 'spine')[0];
  const toc = readToc(files, opfPath, manifest, spineEl?.getAttribute('toc') ?? null);

  const chapters: DraftChapter[] = [];
  let notes = 0;
  for (const ref of spineEl ? byLocal(spineEl, 'itemref') : []) {
    if (ref.getAttribute('linear') === 'no') continue;
    const item = manifest.get(ref.getAttribute('idref') ?? '');
    if (!item || !/html|xml/.test(item.mediaType)) continue;
    const src = file(files, item.path);
    if (!src) continue;
    const doc = parseXml(src, 'application/xhtml+xml');
    const body = byLocal(doc, 'body')[0];
    if (!body) continue;
    const w: Walk = { blocks: [], headings: [], notes: 0 };
    walk(body, w, false);
    notes += w.notes;
    const tocTitle = toc.get(item.path);
    let blocks = w.blocks;
    // Headings at the top of the file are the chapter title, not blocks of their own.
    let lead = 0;
    while (blocks[lead]?.kind === 'h') lead++;
    let title = tocTitle ?? '';
    if (lead) {
      if (!title) title = blocks.slice(0, lead).map((h) => h.text).join('. ');
      blocks = blocks.slice(lead);
    }
    const hasText = blocks.some((b) => b.kind !== 'h');
    if (!hasText) continue;
    // A file with no heading and no entry in the contents continues the previous chapter.
    if (!title && chapters.length) {
      chapters[chapters.length - 1]!.blocks.push(...blocks);
      continue;
    }
    chapters.push({ title: title || `Capitolo ${chapters.length + 1}`, blocks });
  }
  if (!chapters.length) throw new ImportError('empty');

  const warnings: ImportWarning[] = [];
  if (notes) warnings.push({ kind: 'footnotes', count: notes });

  let cover: Blob | undefined;
  const coverItem =
    [...manifest.values()].find((m) => m.properties.split(/\s+/).includes('cover-image')) ??
    manifest.get(byLocal(opf, 'meta').find((m) => m.getAttribute('name') === 'cover')?.getAttribute('content') ?? '');
  if (coverItem && coverItem.mediaType.startsWith('image/')) {
    const data = files[coverItem.path];
    if (data) cover = new Blob([data as BlobPart], { type: coverItem.mediaType });
  }

  const fallbackTitle = (opts.fileName ?? '').replace(/\.epub$/i, '').replace(/[_-]+/g, ' ').trim();
  return {
    title: meta('title') || fallbackTitle || 'Senza titolo',
    author: meta('creator'),
    format: 'epub',
    chapters,
    warnings,
    ...(cover ? { cover } : {})
  };
}
