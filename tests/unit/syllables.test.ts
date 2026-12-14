import { describe, expect, it } from "vitest";
import { defaultStress, pronounce, syllabify } from "@/lib/syllables";

describe("syllabify", () => {
  it.each([
    ["gatto", ["gat", "to"]],
    ["casa", ["ca", "sa"]],
    ["famiglia", ["fa", "mi", "glia"]],
    ["finestra", ["fi", "ne", "stra"]],
    ["mercato", ["mer", "ca", "to"]],
    ["amico", ["a", "mi", "co"]],
    ["sono", ["so", "no"]],
    ["è", ["è"]],
  ])("%s → %j", (word, expected) => {
    expect(syllabify(word)).toEqual(expected);
  });

  it("never loses letters", () => {
    for (const w of ["stazione", "biglietto", "chiamano", "pomeriggio", "quaderno"]) {
      expect(syllabify(w).join("")).toBe(w);
    }
  });
});

describe("stress", () => {
  it("defaults to the penultimate syllable", () => {
    expect(defaultStress(["ga", "to"])).toBe(0);
    expect(defaultStress(["mer", "ca", "to"])).toBe(1);
  });

  it("puts stress on a written accent", () => {
    expect(defaultStress(["cit", "tà"])).toBe(1);
    expect(defaultStress(["per", "ché"])).toBe(1);
  });

  it("builds a readable guide with the stressed syllable in capitals", () => {
    expect(pronounce("gatto").guide).toBe("GAT-to");
    expect(pronounce("città").guide).toBe("cit-TÀ");
  });

  it("uses dictionary overrides for irregular stress", () => {
    const p = pronounce("telefono", { syllables: "te-le-fo-no", stress: 1 });
    expect(p).toEqual({ syllables: ["te", "le", "fo", "no"], stress: 1, guide: "te-LE-fo-no" });
  });

  it("clamps an out-of-range override", () => {
    expect(pronounce("casa", { stress: 9 }).stress).toBe(1);
  });

  it("does not capitalise a one-syllable word", () => {
    expect(pronounce("sì").guide).toBe("sì");
  });
});
