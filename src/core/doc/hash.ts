/**
 * cyrb53: a fast, well-distributed 53-bit string hash (public domain, by bryc).
 * Used to fingerprint normalised sentence text so notes, cards and audio timings
 * can be re-anchored when a book's text is corrected (DATA_MODEL.md §1).
 */
export function cyrb53(str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Normalise sentence text before hashing: Unicode NFC, unified quotes, collapsed whitespace, lower case. */
export function normaliseForHash(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function sentenceHash(text: string): string {
  return cyrb53(normaliseForHash(text)).toString(36);
}
