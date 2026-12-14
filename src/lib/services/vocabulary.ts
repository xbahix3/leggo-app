import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "../db";
import { notFound, unprocessable } from "../api";
import { newCard, type MasteryStatus } from "../srs";
import { normalise, wordForms } from "../tokenize";
import { logActivity, resolveDay } from "./activity";
import { toAnnotationDTO } from "./mappers";
import type { VocabCardDTO } from "./types";

export const vocabInclude = {
  annotation: true,
  sentence: { include: { chapter: { include: { book: { select: { title: true } } } } } },
} satisfies Prisma.SavedVocabularyInclude;

type SavedRow = Prisma.SavedVocabularyGetPayload<{ include: typeof vocabInclude }>;

export function toVocabCardDTO(row: SavedRow): VocabCardDTO {
  return {
    id: row.id,
    status: row.status as MasteryStatus,
    ease: row.ease,
    intervalDays: row.intervalDays,
    repetitions: row.repetitions,
    lapses: row.lapses,
    dueAt: row.dueAt.toISOString(),
    lastReviewedAt: row.lastReviewedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    annotation: toAnnotationDTO(row.annotation),
    context: {
      sentenceId: row.sentence.id,
      it: row.sentence.it,
      en: row.sentence.en,
      ar: row.sentence.ar,
      chapterId: row.sentence.chapter.id,
      chapterTitle: row.sentence.chapter.title,
      bookTitle: row.sentence.chapter.book.title,
    },
  };
}

export async function listVocabulary(status?: MasteryStatus): Promise<VocabCardDTO[]> {
  const rows = await prisma.savedVocabulary.findMany({
    where: status ? { status } : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: vocabInclude,
  });
  return rows.map(toVocabCardDTO);
}

export async function saveWord(input: {
  form: string;
  sentenceId: number;
  day?: string;
}): Promise<{ card: VocabCardDTO; created: boolean }> {
  const form = normalise(input.form);
  const [annotation, sentence] = await Promise.all([
    prisma.wordAnnotation.findUnique({ where: { form }, include: { saved: { include: vocabInclude } } }),
    prisma.sentence.findUnique({ where: { id: input.sentenceId } }),
  ]);
  if (!annotation) throw notFound("Word");
  if (!sentence) throw notFound("Sentence");
  if (!wordForms(sentence.it).includes(form)) {
    throw unprocessable(`"${form}" does not appear in that sentence`);
  }
  if (annotation.saved) return { card: toVocabCardDTO(annotation.saved), created: false };

  const now = new Date();
  const fresh = newCard(now);
  const day = resolveDay(input.day, now);
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.savedVocabulary.create({
      data: {
        annotationId: annotation.id,
        sentenceId: sentence.id,
        ease: fresh.ease,
        intervalDays: fresh.intervalDays,
        repetitions: fresh.repetitions,
        lapses: fresh.lapses,
        status: fresh.status,
        dueAt: fresh.dueAt,
      },
      include: vocabInclude,
    });
    await logActivity(tx, day, "wordsSaved");
    return created;
  });
  return { card: toVocabCardDTO(row), created: true };
}

export async function deleteSaved(id: number): Promise<void> {
  const existing = await prisma.savedVocabulary.findUnique({ where: { id } });
  if (!existing) throw notFound("Saved word");
  await prisma.savedVocabulary.delete({ where: { id } });
}
