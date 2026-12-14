/**
 * Spaced-repetition scheduler (SM-2 variant). Pure: callers pass `now`.
 * See ARCHITECTURE.md §5.
 */

export const GRADES = ["again", "hard", "good", "easy"] as const;
export type Grade = (typeof GRADES)[number];
export type MasteryStatus = "new" | "learning" | "review" | "mastered";

export interface CardState {
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  status: MasteryStatus;
  dueAt: Date;
  lastReviewedAt: Date | null;
}

export const MIN_EASE = 1.3;
export const MAX_EASE = 3.0;
export const MASTERED_DAYS = 21;
export const LEARNING_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const RELEARN_MINUTES = 10;

export function newCard(now: Date): CardState {
  return {
    ease: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    status: "new",
    dueAt: now,
    lastReviewedAt: null,
  };
}

export function statusForInterval(intervalDays: number, repetitions: number): MasteryStatus {
  if (repetitions === 0) return "learning";
  if (intervalDays >= MASTERED_DAYS) return "mastered";
  if (intervalDays >= LEARNING_DAYS) return "review";
  return "learning";
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function schedule(card: CardState, grade: Grade, now: Date): CardState {
  if (!GRADES.includes(grade)) throw new Error(`Unknown grade: ${String(grade)}`);

  if (grade === "again") {
    return {
      ease: round2(Math.max(MIN_EASE, card.ease - 0.2)),
      intervalDays: 0,
      repetitions: 0,
      lapses: card.lapses + 1,
      status: "learning",
      dueAt: new Date(now.getTime() + RELEARN_MINUTES * 60 * 1000),
      lastReviewedAt: now,
    };
  }

  const easeDelta = grade === "hard" ? -0.15 : grade === "easy" ? 0.15 : 0;
  const ease = round2(Math.min(MAX_EASE, Math.max(MIN_EASE, card.ease + easeDelta)));
  const repetitions = card.repetitions + 1;

  let interval: number;
  if (repetitions === 1) {
    interval = grade === "easy" ? 2 : 1;
  } else if (repetitions === 2) {
    interval = grade === "easy" ? 4 : grade === "hard" ? 2 : 3;
  } else {
    const base = Math.max(card.intervalDays, 1);
    if (grade === "hard") interval = base * 1.2;
    else if (grade === "easy") interval = base * ease * 1.3;
    else interval = base * ease;
  }
  interval = round2(Math.max(1, interval));

  return {
    ease,
    intervalDays: interval,
    repetitions,
    lapses: card.lapses,
    status: statusForInterval(interval, repetitions),
    dueAt: new Date(now.getTime() + interval * DAY_MS),
    lastReviewedAt: now,
  };
}

export function isDue(card: Pick<CardState, "dueAt">, now: Date): boolean {
  return card.dueAt.getTime() <= now.getTime();
}

/** Human label for how long until a card returns, e.g. "10 min", "1 day", "3 wk". */
export function intervalLabel(from: Date, to: Date): string {
  const minutes = Math.round((to.getTime() - from.getTime()) / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const days = minutes / (60 * 24);
  if (days < 1) return `${Math.round(minutes / 60)} h`;
  if (days < 14) return `${Math.round(days)} ${Math.round(days) === 1 ? "day" : "days"}`;
  if (days < 60) return `${Math.round(days / 7)} wk`;
  return `${Math.round(days / 30)} mo`;
}
