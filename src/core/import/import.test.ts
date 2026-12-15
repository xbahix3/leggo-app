import { beforeEach, describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { textToDraft, dehyphenate, editedTextToChapters } from './text';
import { epubToDraft } from './epub';
import { ImportError } from './draft';
import { stripFurniture, pdfToDraft, type PdfPage } from './pdfLayout';
import { joinPages } from './ocrText';
import { buildImported, profileText } from './build';
import { summarise } from './golden';
import { getDictionary } from '../lang/load';
import { db, useDatabase } from '../store/db';
import { deleteBook, matchesQuery, saveImported, setInCollection, createCollection, deleteCollection, storageByBook } from '../library/library';
import racconto from './fixtures/racconto.txt?raw';
import raccontoGolden from './fixtures/racconto.txt.golden.json';
import faroGolden from './fixtures/faro.epub.golden.json';

/** The golden files are the expected drafts. After a deliberate change, update them from the test's diff. */
const epubText = import.meta.glob<string>('./fixtures/epub/**/*.{xml,opf,xhtml,ncx}', { query: '?raw', import: 'default', eager: true });
const epubPng = import.meta.glob<string>('./fixtures/epub/**/*.png', { query: '?inline', import: 'default', eager: true });

function epubFixture(extra: Record<string, Uint8Array> = {}): Uint8Array {
  const files: Record<string, Uint8Array> = { mimetype: strToU8('application/epub+zip') };
  for (const [k, v] of Object.entries(epubText)) files[k.replace('./fixtures/epub/', '')] = strToU8(v);
  for (const [k, v] of Object.entries(epubPng)) files[k.replace('./fixtures/epub/', '')] = Uint8Array.from(atob(v.split(',')[1]!), (c) => c.charCodeAt(0));
  return zipSync({ ...files, ...extra });
}

describe('text import', () => {
  it('matches the golden file: title page, chapters, unwrapped lines, mended hyphens', () => {
    const d = textToDraft(racconto, { title: 'racconto', format: 'txt' });
    expect(summarise(d)).toEqual(raccontoGolden);
    expect(d.title).toBe('La casa sul lago');
    expect(d.author).toBe('Anna Ferri');
    expect(d.chapters.map((c) => c.title)).toEqual(['Capitolo 1. L’arrivo'.replace('’', "'"), 'Capitolo 2. Il segreto della zia']);
    expect(d.chapters[0]!.blocks[1]!.text).toContain('Giulia prese la valigia');
  });

  it('mends a word hyphenated across lines, and leaves real hyphens alone', () => {
    expect(dehyphenate('una pa-\nrola')).toBe('una parola');
    expect(dehyphenate('italo-\nAmericano')).toBe('italo-\nAmericano');
  });

  it('splits long text without headings into parts, and says so', () => {
    const para = 'Il treno parte alle otto e arriva a Roma alle dieci. '.repeat(40);
    const d = textToDraft(Array.from({ length: 12 }, () => para).join('\n\n'), { format: 'paste' });
    expect(d.chapters.length).toBeGreaterThan(1);
    expect(d.warnings).toContainEqual({ kind: 'autoSplit' });
  });

  it('a pasted paragraph is one chapter', () => {
    const d = textToDraft('Oggi piove. Resto a casa e leggo un libro.', { title: 'Pioggia', format: 'paste' });
    expect(d.chapters).toHaveLength(1);
    expect(d.title).toBe('Pioggia');
  });

  it('refuses empty text', () => {
    expect(() => textToDraft('   \n\n ', { format: 'paste' })).toThrow(ImportError);
  });

  it('a line starting with "# " in the editor starts a new chapter; verse lines stay', () => {
    const chs = editedTextToChapters('Uno', 'Primo paragrafo.\n\n# Due\nSecondo paragrafo.\n\nTorna la barca,\ntorna la luce.');
    expect(chs.map((c) => c.title)).toEqual(['Uno', 'Due']);
    expect(chs[1]!.blocks.map((b) => b.kind)).toEqual(['p', 'verse']);
  });
});

describe('EPUB import', () => {
  it('matches the golden file: contents titles, split files joined, notes left out, verse kept', () => {
    const d = epubToDraft(epubFixture(), { fileName: 'faro.epub' });
    expect(summarise(d)).toEqual(faroGolden);
    expect(d.title).toBe('Il faro di Capo Nero');
    expect(d.author).toBe('Marta Lanzi');
    expect(d.cover?.type).toBe('image/png');
    expect(d.chapters.map((c) => c.title)).toEqual(['Uno. La tempesta', 'Due. La canzone del guardiano']);
    const all = d.chapters.flatMap((c) => c.blocks.map((b) => b.text)).join(' ');
    expect(all).not.toContain('nota che non fa parte');
    expect(all).not.toContain('1881');
    expect(all).toContain('Alle tre la luce si spense.');
    expect(d.chapters[1]!.blocks.some((b) => b.kind === 'verse' && b.text.split('\n').length === 4)).toBe(true);
    expect(d.warnings).toContainEqual({ kind: 'footnotes', count: 3 });
  });

  it('refuses a book with DRM, and accepts font obfuscation', () => {
    const drm = strToU8('<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></enc:EncryptedData></encryption>');
    expect(() => epubToDraft(epubFixture({ 'META-INF/encryption.xml': drm }))).toThrow(expect.objectContaining({ code: 'drm' }));
    const fonts = strToU8('<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/></enc:EncryptedData></encryption>');
    expect(epubToDraft(epubFixture({ 'META-INF/encryption.xml': fonts })).chapters).toHaveLength(2);
  });

  it('refuses a file that is not an EPUB', () => {
    expect(() => epubToDraft(strToU8('hello'))).toThrow(expect.objectContaining({ code: 'notEpub' }));
  });
});

describe('PDF layout', () => {
  const line = (text: string, y: number, size = 11, x = 72) => ({ text, y, size, x });
  const page = (lines: ReturnType<typeof line>[]): PdfPage => ({ lines, height: 842 });

  it('removes running headers and page numbers', () => {
    const pages = [1, 2, 3, 4].map((n) =>
      page([line('Lettere da Trieste', 40, 9), line(`Testo della pagina ${n}, che continua.`, 100), line('Fine.', 114), line(String(n), 800, 9)])
    );
    const { pages: out, removed } = stripFurniture(pages);
    expect(removed).toBe(8);
    expect(out[0]!.lines.map((l) => l.text)).toEqual(['Testo della pagina 1, che continua.', 'Fine.']);
  });

  it('larger type starts a chapter; a paragraph runs on over a page break', () => {
    const pages = [
      page([line('Primo', 80, 18), line('Il sole era alto e la piazza era vuota. Un cane dormiva sotto la', 120), line('fontana, e nessuno', 134)]),
      page([line('passava di lì.', 80), line('Secondo', 140, 18), line('La sera arrivò presto.', 180)])
    ];
    const d = pdfToDraft(pages, { fileName: 'x.pdf' });
    expect(d.chapters.map((c) => c.title)).toEqual(['Primo', 'Secondo']);
    expect(d.chapters[0]!.blocks[0]!.text).toBe('Il sole era alto e la piazza era vuota. Un cane dormiva sotto la fontana, e nessuno passava di lì.');
  });

  it('a PDF with no text is a scan', () => {
    expect(() => pdfToDraft([page([]), page([])], {})).toThrow(expect.objectContaining({ code: 'scannedPdf' }));
  });
});

describe('photo text', () => {
  it('joins a sentence and a hyphenated word across pages', () => {
    expect(joinPages(['Il gatto dorme sul', 'divano. Fuori pio-', 've forte.'])).toBe('Il gatto dorme sul divano. Fuori piove forte.');
    expect(joinPages(['Fine del capitolo.', 'Capitolo 2'])).toBe('Fine del capitolo.\n\nCapitolo 2');
  });
});

describe('building and saving', () => {
  let n = 0;
  beforeEach(() => {
    useDatabase(`test-import-${n++}`);
  });

  it('estimates an easy text as A1 or A2, and notices text that is not Italian', () => {
    const dict = getDictionary();
    const easy = profileText(['Il caffè è caldo. Marco beve il caffè al bar. La casa è grande e bella.'], dict);
    expect(['A1', 'A2']).toContain(easy.level);
    expect(easy.italian).toBe(true);
    const english = profileText(['The weather was cold and the people in the street were walking quickly to their homes, because the rain was coming from the sea and nobody had an umbrella with them that evening.'], dict);
    expect(english.italian).toBe(false);
  });

  it('builds sentence ids like the starter books, and saves and deletes in one go', async () => {
    const d = epubToDraft(epubFixture());
    const built = buildImported(d, getDictionary(), { id: 'imp-1', now: '2026-12-15T08:00:00.000Z' });
    expect(built.sentences[0]!.id).toBe('imp-1:0:0:0');
    expect(built.book.chapterCount).toBe(2);
    expect(built.chapters[0]!.blocks.some((b) => b.kind === 'quote')).toBe(true);
    // "Il sig. Bruni" stays one sentence.
    expect(built.sentences.some((s) => s.text.startsWith('Dalla finestra') && s.text.endsWith('Bruni, il vecchio guardiano, dormiva ancora.'))).toBe(false);
    expect(built.sentences.some((s) => s.text === 'Il sig. Bruni, il vecchio guardiano, dormiva ancora.')).toBe(true);

    await saveImported(built, { cover: d.cover!, original: { name: 'faro.epub', mime: 'application/epub+zip', blob: new Blob(['x']) } });
    expect(await db.sentences.count()).toBe(built.sentences.length);
    const kept = built.sentences[2]!;
    await db.items.add({ id: 'i1', type: 'word', text: 'faro', sentenceId: kept.id, origin: 'saved', createdAt: '2026-12-15T08:00:00.000Z' });
    await db.positions.put({ bookId: 'imp-1', mode: 'read', sentenceId: kept.id, at: '2026-12-15T08:00:00.000Z' });
    const sizes = await storageByBook();
    expect(sizes[0]!.original).toBe(1);

    await deleteBook('imp-1');
    expect(await db.books.get('imp-1')).toBeUndefined();
    expect(await db.positions.count()).toBe(0);
    expect(await db.covers.count()).toBe(0);
    expect(await db.sourceFiles.count()).toBe(0);
    // The sentence a saved word points to stays, so review still has its context.
    expect((await db.sentences.toArray()).map((s) => s.id)).toEqual([kept.id]);
  });

  it('collections and search', async () => {
    const built = buildImported(textToDraft('Oggi piove.', { title: 'Pioggia', format: 'paste' }), getDictionary(), { id: 'b1', now: '2026-12-15T08:00:00.000Z' });
    await saveImported(built, {});
    const c = await createCollection('Estate');
    await setInCollection('b1', c.id, true);
    expect((await db.books.get('b1'))!.collectionIds).toEqual([c.id]);
    await deleteCollection(c.id);
    expect((await db.books.get('b1'))!.collectionIds).toEqual([]);
    expect(matchesQuery({ title: 'Il caffè di Marco', author: '' }, 'caffe')).toBe(true);
    expect(matchesQuery({ title: 'Il caffè di Marco', author: 'Leggo' }, 'LEGGO')).toBe(true);
    expect(matchesQuery({ title: 'Il caffè di Marco', author: '' }, 'treno')).toBe(false);
  });
});
