import { prisma } from "../db";
import { notFound, unprocessable } from "../api";
import { quizOptions } from "../validation";
import { logActivity, resolveDay } from "./activity";
import type { QuizQuestionDTO, QuizResultDTO } from "./types";

export const PASS_RATIO = 0.6;

function parseOptions(raw: string): string[] {
  try {
    const parsed = quizOptions.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

const sameAnswer = (a: string, b: string) =>
  a.normalize("NFC").replace(/’/g, "'").trim().toLocaleLowerCase("it-IT") ===
  b.normalize("NFC").replace(/’/g, "'").trim().toLocaleLowerCase("it-IT");

export async function getQuiz(chapterId: number): Promise<{
  chapter: {
    id: number;
    number: number;
    title: string;
    titleEn: string;
    bookSlug: string;
    bookTitle: string;
    nextChapterId: number | null;
  };
  questions: QuizQuestionDTO[];
} | null> {
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    include: {
      book: { include: { chapters: { select: { id: true, number: true }, orderBy: { number: "asc" } } } },
      questions: { orderBy: { index: "asc" } },
    },
  });
  if (!chapter) return null;
  const next = chapter.book.chapters.find((c) => c.number > chapter.number);
  return {
    chapter: {
      id: chapter.id,
      number: chapter.number,
      nextChapterId: next?.id ?? null,
      title: chapter.title,
      titleEn: chapter.titleEn,
      bookSlug: chapter.book.slug,
      bookTitle: chapter.book.title,
    },
    // Answers and explanations are deliberately left out until submission.
    questions: chapter.questions.map((q) => ({
      id: q.id,
      index: q.index,
      kind: q.kind,
      prompt: q.prompt,
      promptEn: q.promptEn,
      options: parseOptions(q.options),
    })),
  };
}

export async function submitQuiz(
  chapterId: number,
  answers: { questionId: number; answer: string }[],
  day?: string,
): Promise<QuizResultDTO> {
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    include: { questions: { orderBy: { index: "asc" } }, progress: true },
  });
  if (!chapter) throw notFound("Chapter");

  const byId = new Map(chapter.questions.map((q) => [q.id, q]));
  const unknown = answers.filter((a) => !byId.has(a.questionId));
  if (unknown.length > 0) {
    throw unprocessable(`Question ${unknown[0]!.questionId} is not part of this chapter`);
  }
  const given = new Map(answers.map((a) => [a.questionId, a.answer]));

  const results = chapter.questions.map((q) => {
    const g = given.get(q.id) ?? "";
    return {
      questionId: q.id,
      correct: g.length > 0 && sameAnswer(g, q.answer),
      given: g,
      answer: q.answer,
      explanation: q.explanation,
      explanationAr: q.explanationAr,
    };
  });
  const score = results.filter((r) => r.correct).length;
  const total = chapter.questions.length;
  const passed = total > 0 && score / total >= PASS_RATIO;

  const now = new Date();
  const d = resolveDay(day, now);
  await prisma.$transaction(async (tx) => {
    const prev = chapter.progress;
    const best = prev?.quizScore != null && prev.quizScore > score ? prev.quizScore : score;
    await tx.userProgress.upsert({
      where: { chapterId },
      create: { chapterId, readAt: now, quizScore: score, quizTotal: total, completedAt: passed ? now : null },
      update: {
        readAt: prev?.readAt ?? now,
        quizScore: best,
        quizTotal: total,
        completedAt: prev?.completedAt ?? (passed ? now : null),
      },
    });
    await logActivity(tx, d, "quizzes");
  });

  return { score, total, passed, results };
}
