import type { Prisma } from "@/generated/prisma/client";
import { dayString, isDayString } from "../streak";

type Field = "wordsSaved" | "reviews" | "chaptersRead" | "quizzes";

export function resolveDay(day: string | undefined, now: Date = new Date()): string {
  return day && isDayString(day) ? day : dayString(now);
}

export async function logActivity(tx: Prisma.TransactionClient, day: string, field: Field): Promise<void> {
  await tx.activityDay.upsert({
    where: { day },
    create: { day, [field]: 1 },
    update: { [field]: { increment: 1 } },
  });
}
