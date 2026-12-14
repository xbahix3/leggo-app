import { describe, expect, it } from "vitest";
import { books, dictionary } from "../../prisma/content";
import { validateContent } from "../../prisma/seed";
import { normalise, wordForms } from "@/lib/tokenize";

describe("course content", () => {
  it("has no problems: every word annotated, every answer among the options", () => {
    expect(validateContent()).toEqual([]);
  });

  it("ships at least two multi-chapter books with quizzes", () => {
    expect(books.length).toBeGreaterThanOrEqual(2);
    for (const b of books) {
      expect(b.chapters.length).toBeGreaterThan(1);
      for (const c of b.chapters) {
        expect(c.sentences.length).toBeGreaterThan(0);
        expect(c.quiz.length).toBeGreaterThan(0);
      }
    }
  });

  it("gives every sentence and word both an English and an Arabic gloss", () => {
    const arabic = /[؀-ۿ]/;
    for (const b of books)
      for (const c of b.chapters)
        for (const s of c.sentences) {
          expect(s.en.trim()).not.toBe("");
          expect(s.ar).toMatch(arabic);
        }
    for (const d of dictionary) {
      expect(d.en.trim(), d.form).not.toBe("");
      expect(d.ar, d.form).toMatch(arabic);
      expect(d.grammarNote.trim(), d.form).not.toBe("");
    }
  });

  it("has no unused dictionary entries", () => {
    const used = new Set(books.flatMap((b) => b.chapters.flatMap((c) => c.sentences.flatMap((s) => wordForms(s.it)))));
    expect(dictionary.filter((d) => !used.has(normalise(d.form))).map((d) => d.form)).toEqual([]);
  });

  it("keeps syllable overrides consistent with the word", () => {
    for (const d of dictionary) {
      if (d.syllables) expect(d.syllables.replace(/[-']/g, ""), d.form).toBe(normalise(d.form).replace(/'/g, ""));
      if (d.stress !== undefined && d.syllables) expect(d.stress).toBeLessThan(d.syllables.split("-").length);
    }
  });
});
