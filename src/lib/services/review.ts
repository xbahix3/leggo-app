import { prisma } from "../db";
import { notFound } from "../api";
import { schedule, type CardState, type Grade, type MasteryStatus } from "../srs";
import { logActivity, resolveDay } from "./activity";
import { toVocabCardDTO, vocabInclude } from "./vocabulary";
import type { VocabCardDTO } from "./types";

export async function dueCards(
  limit: number,
  now: Date = new Date(),
): Promise<{ cards: VocabCardDTO[]; dueCount: number; totalSaved: number; nextDueAt: string | null }> {
  const where = { dueAt: { lte: now } };
  const [rows, dueCount, totalSaved, next] = await Promise.all([
    prisma.savedVocabulary.findMany({
      where,
      orderBy: [{ dueAt: "asc" }, { id: "asc" }],
      take: limit,
      include: vocabInclude,
    }),
    prisma.savedVocabulary.count({ where }),
    prisma.savedVocabulary.count(),
    prisma.savedVocabulary.findFirst({ where: { dueAt: { gt: now } }, orderBy: { dueAt: "asc" } }),
  ]);
  return {
    cards: rows.map(toVocabCardDTO),
    dueCount,
    totalSaved,
    nextDueAt: next?.dueAt.toISOString() ?? null,
  };
}

export async function gradeCard(
  id: number,
  grade: Grade,
  opts: { now?: Date; day?: string } = {},
): Promise<VocabCardDTO> {
  const now = opts.now ?? new Date();
  const row = await prisma.savedVocabulary.findUnique({ where: { id } });
  if (!row) throw notFound("Saved word");
  const state: CardState = {
    ease: row.ease,
    intervalDays: row.intervalDays,
    repetitions: row.repetitions,
    lapses: row.lapses,
    status: row.status as MasteryStatus,
    dueAt: row.dueAt,
    lastReviewedAt: row.lastReviewedAt,
  };
  const next = schedule(state, grade, now);
  const day = resolveDay(opts.day, now);
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.savedVocabulary.update({
      where: { id },
      data: {
        ease: next.ease,
        intervalDays: next.intervalDays,
        repetitions: next.repetitions,
        lapses: next.lapses,
        status: next.status,
        dueAt: next.dueAt,
        lastReviewedAt: next.lastReviewedAt,
      },
      include: vocabInclude,
    });
    await logActivity(tx, day, "reviews");
    return u;
  });
  return toVocabCardDTO(updated);
}
