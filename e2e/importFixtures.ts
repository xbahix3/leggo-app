import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync, strToU8 } from 'fflate';

const FIXTURES = fileURLToPath(new URL('../src/core/import/fixtures/', import.meta.url));

/** The small test EPUB from the unit-test fixtures, zipped with its mimetype first and stored. */
export function faroEpub(): Buffer {
  const root = join(FIXTURES, 'epub');
  const files: Record<string, Uint8Array> = {};
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name !== 'mimetype') files[relative(root, p).split('\\').join('/')] = readFileSync(p);
    }
  };
  walk(root);
  return Buffer.from(zipSync({ mimetype: [strToU8('application/epub+zip'), { level: 0 }], ...files }));
}

export function letterePdf(): Buffer {
  return readFileSync(join(FIXTURES, 'lettere.pdf'));
}

const SENTENCES = [
  'Il treno parte alle otto e arriva a Bologna prima di pranzo.',
  'Sara guarda la campagna dal finestrino e pensa alla sua famiglia.',
  'In città fa caldo, ma sotto i portici c’è sempre un po’ d’ombra.',
  'La sera gli amici mangiano insieme in una piccola trattoria.',
  'Dopo cena camminano fino alla piazza e parlano del lavoro.'
];

/** A long book, about 300 printed pages: 30 chapters of about 3,000 words. */
export function longEpub(chapters = 30, wordsPerChapter = 3000): Buffer {
  const files: Record<string, Uint8Array> = {};
  const manifest: string[] = [];
  const spine: string[] = [];
  const nav: string[] = [];
  for (let c = 1; c <= chapters; c++) {
    const paras: string[] = [];
    let words = 0;
    let i = c;
    while (words < wordsPerChapter) {
      const p = [0, 1, 2, 3].map((k) => SENTENCES[(i + k) % SENTENCES.length]).join(' ');
      paras.push(`<p>${p}</p>`);
      words += p.split(' ').length;
      i++;
    }
    files[`OEBPS/c${c}.xhtml`] = strToU8(
      `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xml:lang="it"><head><title>Capitolo ${c}</title></head><body><h1>Capitolo ${c}</h1>${paras.join('')}</body></html>`
    );
    manifest.push(`<item id="c${c}" href="c${c}.xhtml" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="c${c}"/>`);
    nav.push(`<li><a href="c${c}.xhtml">Capitolo ${c}</a></li>`);
  }
  files['OEBPS/nav.xhtml'] = strToU8(
    `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Indice</title></head><body><nav epub:type="toc"><ol>${nav.join('')}</ol></nav></body></html>`
  );
  files['OEBPS/content.opf'] = strToU8(
    `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">leggo-test-long</dc:identifier><dc:title>Un anno a Bologna</dc:title><dc:creator>Luca Bassi</dc:creator><dc:language>it</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${manifest.join('')}</manifest><spine>${spine.join('')}</spine></package>`
  );
  files['META-INF/container.xml'] = strToU8(
    `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`
  );
  return Buffer.from(zipSync({ mimetype: [strToU8('application/epub+zip'), { level: 0 }], ...files }));
}
