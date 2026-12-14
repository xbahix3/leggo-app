import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as books from "@/app/api/books/route";
import * as book from "@/app/api/books/[slug]/route";
import * as chapter from "@/app/api/chapters/[id]/route";
import * as chapterRead from "@/app/api/chapters/[id]/read/route";
import * as quiz from "@/app/api/chapters/[id]/quiz/route";
import * as words from "@/app/api/words/[form]/route";
import * as vocabulary from "@/app/api/vocabulary/route";
import * as vocabularyItem from "@/app/api/vocabulary/[id]/route";
import * as review from "@/app/api/review/route";
import * as reviewItem from "@/app/api/review/[id]/route";
import * as stats from "@/app/api/stats/route";
import { prisma, resetDatabase } from "../support/db";
import { call } from "../support/http";

const TODAY = "2026-12-14";

async function firstChapter(slug = "il-gatto-di-sofia") {
  return prisma.chapter.findFirstOrThrow({
    where: { book: { slug }, number: 1 },
    include: { sentences: { orderBy: { index: "asc" } }, questions: { orderBy: { index: "asc" } } },
  });
}

async function sentenceWith(form: string) {
  const all = await prisma.sentence.findMany({ orderBy: { id: "asc" } });
  const s = all.find((x) => x.it.toLowerCase().split(/[^\p{L}']+/u).includes(form));
  if (!s) throw new Error(`no sentence with ${form}`);
  return s;
}

beforeAll(async () => {
  await resetDatabase();
});
beforeEach(async () => {
  await prisma.savedVocabulary.deleteMany();
  await prisma.userProgress.deleteMany();
  await prisma.activityDay.deleteMany();
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("GET /api/books", () => {
  it("lists books in order with progress", async () => {
    const res = await call(books.GET, { path: "/api/books" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.json.books.map((b: { slug: string }) => b.slug)).toEqual(["il-gatto-di-sofia", "il-viaggio-di-karim"]);
    expect(res.json.books[0]).toMatchObject({ level: "A1", chapterCount: 3, progress: 0 });
  });

  it("filters by CEFR level", async () => {
    const res = await call(books.GET, { path: "/api/books?level=A2" });
    expect(res.json.books).toHaveLength(1);
    expect(res.json.books[0].level).toBe("A2");
    const none = await call(books.GET, { path: "/api/books?level=B1" });
    expect(none.json.books).toEqual([]);
  });

  it("rejects an unknown level with a validation error", async () => {
    const res = await call(books.GET, { path: "/api/books?level=C2" });
    expect(res.status).toBe(400);
    expect(res.json.error.code).toBe("VALIDATION_ERROR");
    expect(res.json.error.issues[0].path).toBe("level");
  });
});

describe("GET /api/books/:slug", () => {
  it("returns the book with its chapters", async () => {
    const res = await call(book.GET, { params: { slug: "il-gatto-di-sofia" } });
    expect(res.status).toBe(200);
    expect(res.json.book.chapters.map((c: { number: number }) => c.number)).toEqual([1, 2, 3]);
  });

  it("404s for an unknown slug and 400s for a malformed one", async () => {
    expect((await call(book.GET, { params: { slug: "nope" } })).status).toBe(404);
    const bad = await call(book.GET, { params: { slug: "../etc/passwd" } });
    expect(bad.status).toBe(400);
  });
});

describe("GET /api/chapters/:id", () => {
  it("returns tokenised sentences with every word annotated", async () => {
    const ch = await firstChapter();
    const res = await call(chapter.GET, { params: { id: String(ch.id) } });
    expect(res.status).toBe(200);
    const { chapter: dto } = res.json;
    expect(dto.sentences).toHaveLength(ch.sentences.length);
    for (const s of dto.sentences) {
      for (const t of s.tokens) if (t.kind === "word") expect(dto.annotations[t.norm], t.norm).toBeDefined();
    }
    const gatto = dto.annotations["gatto"];
    expect(gatto).toMatchObject({ en: expect.any(String), ar: expect.stringMatching(/[؀-ۿ]/) });
    expect(gatto.pronunciation.guide).toBe("GAT-to");
    expect(dto.prevChapterId).toBeNull();
    expect(dto.nextChapterId).toEqual(expect.any(Number));
  });

  it("validates and 404s ids", async () => {
    expect((await call(chapter.GET, { params: { id: "abc" } })).status).toBe(400);
    expect((await call(chapter.GET, { params: { id: "999999" } })).status).toBe(404);
  });
});

describe("GET /api/words/:form", () => {
  it("looks up a word case-insensitively and decodes accents", async () => {
    const res = await call(words.GET, { params: { form: encodeURIComponent("Perché") } });
    expect(res.status).toBe(200);
    expect(res.json.word.form).toBe("perché");
  });

  it("404s for a word not in the dictionary and 400s for junk", async () => {
    expect((await call(words.GET, { params: { form: "zzzz" } })).status).toBe(404);
    expect((await call(words.GET, { params: { form: "<b>" } })).status).toBe(400);
  });
});

describe("vocabulary", () => {
  it("saves a word tied to its sentence and is idempotent", async () => {
    const s = await sentenceWith("gatto");
    const first = await call(vocabulary.POST, { method: "POST", body: { form: "Gatto", sentenceId: s.id, day: TODAY } });
    expect(first.status).toBe(201);
    expect(first.json.created).toBe(true);
    expect(first.json.word).toMatchObject({ status: "new", context: { sentenceId: s.id, it: s.it } });

    const again = await call(vocabulary.POST, { method: "POST", body: { form: "gatto", sentenceId: s.id } });
    expect(again.status).toBe(200);
    expect(again.json.created).toBe(false);
    expect(await prisma.savedVocabulary.count()).toBe(1);

    const list = await call(vocabulary.GET, { path: "/api/vocabulary" });
    expect(list.json.words).toHaveLength(1);
    const filtered = await call(vocabulary.GET, { path: "/api/vocabulary?status=mastered" });
    expect(filtered.json.words).toHaveLength(0);
  });

  it("refuses a word that is not in the given sentence", async () => {
    const s = await sentenceWith("gatto");
    const res = await call(vocabulary.POST, { method: "POST", body: { form: "trattoria", sentenceId: s.id } });
    expect(res.status).toBe(422);
    expect(res.json.error.code).toBe("UNPROCESSABLE");
  });

  it("404s for an unknown word or sentence", async () => {
    const s = await sentenceWith("gatto");
    expect((await call(vocabulary.POST, { method: "POST", body: { form: "zzzz", sentenceId: s.id } })).status).toBe(404);
    expect((await call(vocabulary.POST, { method: "POST", body: { form: "gatto", sentenceId: 999999 } })).status).toBe(404);
  });

  it("rejects bad bodies", async () => {
    const wrongType = await call(vocabulary.POST, {
      method: "POST",
      rawBody: "form=gatto",
      contentType: "application/x-www-form-urlencoded",
    });
    expect(wrongType.status).toBe(400);
    expect(wrongType.json.error.code).toBe("BAD_JSON");
    const malformed = await call(vocabulary.POST, { method: "POST", rawBody: "{nope" });
    expect(malformed.json.error.code).toBe("BAD_JSON");
    const extra = await call(vocabulary.POST, { method: "POST", body: { form: "gatto", sentenceId: 1, x: 1 } });
    expect(extra.status).toBe(400);
    expect(extra.json.error.code).toBe("VALIDATION_ERROR");
    const huge = await call(vocabulary.POST, { method: "POST", rawBody: JSON.stringify({ form: "a".repeat(70_000) }) });
    expect(huge.json.error.code).toBe("BAD_JSON");
  });

  it("deletes a saved word, then 404s", async () => {
    const s = await sentenceWith("gatto");
    const saved = await call(vocabulary.POST, { method: "POST", body: { form: "gatto", sentenceId: s.id } });
    const id = String(saved.json.word.id);
    expect((await call(vocabularyItem.DELETE, { method: "DELETE", params: { id } })).status).toBe(200);
    expect((await call(vocabularyItem.DELETE, { method: "DELETE", params: { id } })).status).toBe(404);
  });
});

describe("review", () => {
  it("serves due cards and reschedules them after grading", async () => {
    const s = await sentenceWith("gatto");
    const saved = await call(vocabulary.POST, { method: "POST", body: { form: "gatto", sentenceId: s.id } });
    const due = await call(review.GET, { path: "/api/review" });
    expect(due.json).toMatchObject({ dueCount: 1, totalSaved: 1 });
    expect(due.json.cards[0].annotation.form).toBe("gatto");

    const graded = await call(reviewItem.POST, {
      method: "POST",
      params: { id: String(saved.json.word.id) },
      body: { grade: "good", day: TODAY },
    });
    expect(graded.status).toBe(200);
    expect(graded.json.word).toMatchObject({ repetitions: 1, intervalDays: 1, status: "learning" });

    const after = await call(review.GET, { path: "/api/review" });
    expect(after.json.dueCount).toBe(0);
    expect(after.json.nextDueAt).toEqual(expect.any(String));
  });

  it("validates grades, limits and ids", async () => {
    expect((await call(review.GET, { path: "/api/review?limit=500" })).status).toBe(400);
    expect((await call(reviewItem.POST, { method: "POST", params: { id: "1" }, body: { grade: "meh" } })).status).toBe(400);
    expect((await call(reviewItem.POST, { method: "POST", params: { id: "999999" }, body: { grade: "good" } })).status).toBe(404);
  });
});

describe("quiz", () => {
  it("hides answers until submission", async () => {
    const ch = await firstChapter();
    const res = await call(quiz.GET, { params: { id: String(ch.id) } });
    expect(res.status).toBe(200);
    expect(res.json.questions).toHaveLength(ch.questions.length);
    for (const q of res.json.questions) {
      expect(q).not.toHaveProperty("answer");
      expect(q).not.toHaveProperty("explanation");
      expect(q.options.length).toBeGreaterThan(1);
    }
  });

  it("scores answers, marks the chapter complete and keeps the best score", async () => {
    const ch = await firstChapter();
    const all = ch.questions.map((q) => ({ questionId: q.id, answer: q.answer }));
    const perfect = await call(quiz.POST, { method: "POST", params: { id: String(ch.id) }, body: { answers: all, day: TODAY } });
    expect(perfect.status).toBe(200);
    expect(perfect.json.result).toMatchObject({ score: all.length, total: all.length, passed: true });
    expect(perfect.json.result.results[0].explanation).toEqual(expect.any(String));

    const wrong = ch.questions.map((q) => ({ questionId: q.id, answer: "sbagliato" }));
    const worse = await call(quiz.POST, { method: "POST", params: { id: String(ch.id) }, body: { answers: wrong } });
    expect(worse.json.result).toMatchObject({ score: 0, passed: false });

    const progress = await prisma.userProgress.findUniqueOrThrow({ where: { chapterId: ch.id } });
    expect(progress.quizScore).toBe(all.length);
    expect(progress.completedAt).not.toBeNull();
  });

  it("matches answers regardless of case and apostrophe style", async () => {
    const ch = await firstChapter();
    const q = ch.questions[0]!;
    const res = await call(quiz.POST, {
      method: "POST",
      params: { id: String(ch.id) },
      body: { answers: [{ questionId: q.id, answer: `  ${q.answer.toUpperCase()} ` }] },
    });
    expect(res.json.result.results[0].correct).toBe(true);
  });

  it("rejects questions from another chapter", async () => {
    const a = await firstChapter();
    const b = await firstChapter("il-viaggio-di-karim");
    const res = await call(quiz.POST, {
      method: "POST",
      params: { id: String(a.id) },
      body: { answers: [{ questionId: b.questions[0]!.id, answer: "x" }] },
    });
    expect(res.status).toBe(422);
  });
});

describe("reading progress and stats", () => {
  it("marks a chapter read once and builds a streak", async () => {
    const ch = await firstChapter();
    const read = await call(chapterRead.POST, { method: "POST", params: { id: String(ch.id) }, body: { day: "2026-12-13" } });
    expect(read.status).toBe(200);
    expect(read.json.progress.readAt).toEqual(expect.any(String));
    await call(chapterRead.POST, { method: "POST", params: { id: String(ch.id) }, body: { day: "2026-12-13" } });
    const activity = await prisma.activityDay.findUniqueOrThrow({ where: { day: "2026-12-13" } });
    expect(activity.chaptersRead).toBe(1);

    const s = await sentenceWith("gatto");
    await call(vocabulary.POST, { method: "POST", body: { form: "gatto", sentenceId: s.id, day: TODAY } });

    const res = await call(stats.GET, { path: `/api/stats?day=${TODAY}` });
    expect(res.json.stats).toMatchObject({
      streak: 2,
      today: TODAY,
      activeToday: true,
      savedWords: 1,
      dueWords: 1,
      totalChapters: 6,
    });
  });

  it("accepts a read with no body and rejects a bad day", async () => {
    const ch = await firstChapter();
    expect((await call(chapterRead.POST, { method: "POST", params: { id: String(ch.id) } })).status).toBe(200);
    const bad = await call(chapterRead.POST, { method: "POST", params: { id: String(ch.id) }, body: { day: "soon" } });
    expect(bad.status).toBe(400);
    expect((await call(stats.GET, { path: "/api/stats?day=2026-1-1" })).status).toBe(400);
  });
});

describe("unexpected failures", () => {
  it("returns a generic 500 without leaking details", async () => {
    const spy = vi.spyOn(prisma.book, "findMany").mockRejectedValueOnce(new Error("disk on fire"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call(books.GET, { path: "/api/books" });
    expect(res.status).toBe(500);
    expect(res.json).toEqual({ error: { code: "INTERNAL_ERROR", message: "Something went wrong" } });
    spy.mockRestore();
    quiet.mockRestore();
  });
});
