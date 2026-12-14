import { describe, expect, it } from "vitest";
import { formParam, idParam, quizSubmitBody, reviewBody, reviewQuery, saveWordBody } from "@/lib/validation";

describe("validation", () => {
  it("accepts positive integer ids and rejects the rest", () => {
    expect(idParam.parse({ id: "12" })).toEqual({ id: 12 });
    for (const id of ["0", "-1", "1.5", "abc", "99999999999"]) {
      expect(idParam.safeParse({ id }).success).toBe(false);
    }
  });

  it("accepts Italian word forms with accents and elision", () => {
    for (const form of ["gatto", "perché", "l'", "dell'", "città"]) {
      expect(formParam.safeParse({ form }).success).toBe(true);
    }
    for (const form of ["", "<script>", "a b", "1234", "x".repeat(80)]) {
      expect(formParam.safeParse({ form }).success).toBe(false);
    }
  });

  it("rejects unknown keys when saving a word", () => {
    expect(saveWordBody.safeParse({ form: "gatto", sentenceId: 1 }).success).toBe(true);
    expect(saveWordBody.safeParse({ form: "gatto", sentenceId: 1, admin: true }).success).toBe(false);
    expect(saveWordBody.safeParse({ form: "gatto", sentenceId: "1" }).success).toBe(false);
  });

  it("only accepts the four review grades", () => {
    expect(reviewBody.safeParse({ grade: "good" }).success).toBe(true);
    expect(reviewBody.safeParse({ grade: "great" }).success).toBe(false);
    expect(reviewBody.safeParse({ grade: "good", day: "yesterday" }).success).toBe(false);
  });

  it("bounds the review batch size", () => {
    expect(reviewQuery.parse({})).toEqual({ limit: 20 });
    expect(reviewQuery.safeParse({ limit: "0" }).success).toBe(false);
    expect(reviewQuery.safeParse({ limit: "51" }).success).toBe(false);
  });

  it("rejects duplicate quiz answers", () => {
    const answers = [
      { questionId: 1, answer: "a" },
      { questionId: 1, answer: "b" },
    ];
    expect(quizSubmitBody.safeParse({ answers }).success).toBe(false);
    expect(quizSubmitBody.safeParse({ answers: [] }).success).toBe(false);
  });
});
