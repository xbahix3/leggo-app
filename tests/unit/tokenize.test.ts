import { describe, expect, it } from "vitest";
import { normalise, tokenize, wordForms } from "@/lib/tokenize";

describe("tokenize", () => {
  it("rebuilds the sentence exactly from its tokens", () => {
    const s = "Il gatto è nero e ha gli occhi verdi.";
    expect(tokenize(s).map((t) => t.text).join("")).toBe(s);
  });

  it("splits words, spaces and punctuation with sequential indexes", () => {
    const tokens = tokenize("Ciao, Sofia!");
    expect(tokens.map((t) => [t.kind, t.text])).toEqual([
      ["word", "Ciao"],
      ["punct", ","],
      ["space", " "],
      ["word", "Sofia"],
      ["punct", "!"],
    ]);
    expect(tokens.map((t) => t.index)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps elided articles and prepositions as their own word", () => {
    const words = tokenize("L'amico dell'uomo c'è").filter((t) => t.kind === "word");
    expect(words.map((t) => t.text)).toEqual(["L'", "amico", "dell'", "uomo", "c'", "è"]);
    expect(words.map((t) => t.norm)).toEqual(["l'", "amico", "dell'", "uomo", "c'", "è"]);
  });

  it("normalises typographic apostrophes and case", () => {
    const [first] = tokenize("L’arrivo");
    expect(first).toMatchObject({ kind: "word", text: "L’", norm: "l'" });
    expect(normalise("  Perché ")).toBe("perché");
  });

  it("treats a trailing apostrophe not followed by a letter as punctuation", () => {
    const tokens = tokenize("po' di pane");
    expect(tokens[0]).toMatchObject({ kind: "word", text: "po" });
    expect(tokens[1]).toMatchObject({ kind: "punct", text: "'" });
  });

  it("normalises decomposed accents to NFC", () => {
    const decomposed = "città";
    const [t] = tokenize(decomposed);
    expect(t?.norm).toBe("città");
  });

  it("keeps hyphenated compounds together", () => {
    expect(wordForms("un dopo-cena")).toEqual(["un", "dopo-cena"]);
  });

  it("returns unique forms in first-seen order", () => {
    expect(wordForms("Il gatto e il cane e il gatto.")).toEqual(["il", "gatto", "e", "cane"]);
  });

  it("handles empty and punctuation-only input", () => {
    expect(tokenize("")).toEqual([]);
    expect(wordForms("… !? —")).toEqual([]);
  });
});
