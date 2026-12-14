import { prisma } from "../db";
import { computeStreak } from "../streak";
import { resolveDay } from "./activity";
import type { StatsDTO } from "./types";

export async function getStats(opts: { day?: string; now?: Date } = {}): Promise<StatsDTO> {
  const now = opts.now ?? new Date();
  const today = resolveDay(opts.day, now);
  const [days, savedWords, masteredWords, dueWords, chaptersCompleted, totalChapters] = await Promise.all([
    prisma.activityDay.findMany({ select: { day: true }, orderBy: { day: "desc" }, take: 400 }),
    prisma.savedVocabulary.count(),
    prisma.savedVocabulary.count({ where: { status: "mastered" } }),
    prisma.savedVocabulary.count({ where: { dueAt: { lte: now } } }),
    prisma.userProgress.count({ where: { completedAt: { not: null } } }),
    prisma.chapter.count(),
  ]);
  const active = days.map((d) => d.day);
  return {
    streak: computeStreak(active, today),
    today,
    activeToday: active.includes(today),
    savedWords,
    masteredWords,
    dueWords,
    chaptersCompleted,
    totalChapters,
  };
}
