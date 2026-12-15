/**
 * Joins the text recognised on each photographed page. A sentence that runs over a page break
 * is joined; a word hyphenated at the bottom of a page is mended.
 */
export function joinPages(pages: string[]): string {
  let out = '';
  for (const raw of pages) {
    const page = raw.replace(/\r\n?/g, '\n').trim();
    if (!page) continue;
    if (!out) {
      out = page;
      continue;
    }
    const tail = out.trimEnd();
    if (/[\p{Ll}][-‐]$/u.test(tail) && /^[\p{Ll}]/u.test(page)) out = tail.slice(0, -1) + page;
    else if (!/[.!?…:»"”]$/.test(tail) && /^[\p{Ll}]/u.test(page)) out = `${tail} ${page}`;
    else out = `${tail}\n\n${page}`;
  }
  return out;
}

/** OCR confidence (0 to 100) below which a page is flagged for a second look. */
export const LOW_CONFIDENCE = 75;
