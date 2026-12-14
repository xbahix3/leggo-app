/**
 * Italian tokenizer. Pure and deterministic; see ARCHITECTURE.md §5.
 *
 * Joining every token's `text` rebuilds the input exactly.
 */

export type TokenKind = "word" | "punct" | "space";

export interface Token {
  kind: TokenKind;
  /** The text exactly as it appears in the sentence. */
  text: string;
  /** Normalised dictionary key (words only). */
  norm?: string;
  /** Position of the token within the sentence. */
  index: number;
}

const LETTER = "\\p{L}\\p{M}";
// A word is letters, optionally followed by an elision apostrophe (l', dell', c', un').
// Internal hyphens join compounds (e.g. "dopo-cena") but a word never starts with one.
const TOKEN_RE = new RegExp(
  `([${LETTER}]+(?:-[${LETTER}]+)*['’](?=[${LETTER}]))|([${LETTER}]+(?:-[${LETTER}]+)*)|(\\s+)|([^${LETTER}\\s])`,
  "gu",
);

/** Lowercase, NFC, typographic apostrophe → ASCII. Used as the dictionary key. */
export function normalise(form: string): string {
  return form.normalize("NFC").replace(/’/g, "'").toLocaleLowerCase("it-IT").trim();
}

export function tokenize(input: string): Token[] {
  const text = input.normalize("NFC");
  const tokens: Token[] = [];
  let index = 0;
  for (const match of text.matchAll(TOKEN_RE)) {
    const [whole, elided, word, space] = match;
    if (elided !== undefined || word !== undefined) {
      tokens.push({ kind: "word", text: whole, norm: normalise(whole), index: index++ });
    } else if (space !== undefined) {
      tokens.push({ kind: "space", text: whole, index: index++ });
    } else {
      tokens.push({ kind: "punct", text: whole, index: index++ });
    }
  }
  return tokens;
}

/** Unique normalised word forms in a text, in order of first appearance. */
export function wordForms(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tokenize(input)) {
    if (t.kind === "word" && t.norm && !seen.has(t.norm)) {
      seen.add(t.norm);
      out.push(t.norm);
    }
  }
  return out;
}
