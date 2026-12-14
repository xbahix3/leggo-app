import { describe, expect, it } from "vitest";
import {
  MASTERED_DAYS,
  MIN_EASE,
  intervalLabel,
  isDue,
  newCard,
  schedule,
  statusForInterval,
  type CardState,
  type Grade,
} from "@/lib/srs";

const NOW = new Date("2026-12-14T09:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function run(grades: Grade[], start: CardState = newCard(NOW)) {
  let card = start;
  let now = NOW;
  for (const g of grades) {
    card = schedule(card, g, now);
    now = card.dueAt;
  }
  return card;
}

describe("SRS scheduling", () => {
  it("starts a new card due now", () => {
    const c = newCard(NOW);
    expect(c).toMatchObject({ ease: 2.5, intervalDays: 0, repetitions: 0, status: "new" });
    expect(isDue(c, NOW)).toBe(true);
  });

  it("schedules the first good answer for tomorrow and the second for 3 days", () => {
    const one = schedule(newCard(NOW), "good", NOW);
    expect(one.intervalDays).toBe(1);
    expect(one.dueAt.getTime() - NOW.getTime()).toBe(DAY);
    expect(one.status).toBe("learning");
    expect(schedule(one, "good", one.dueAt).intervalDays).toBe(3);
  });

  it("grows the interval by the ease factor after the second review", () => {
    const c = run(["good", "good", "good"]);
    expect(c.intervalDays).toBe(7.5);
    expect(c.status).toBe("review");
  });

  it("rewards easy and penalises hard", () => {
    const easy = schedule(newCard(NOW), "easy", NOW);
    const hard = schedule(newCard(NOW), "hard", NOW);
    expect(easy.intervalDays).toBe(2);
    expect(easy.ease).toBeCloseTo(2.65);
    expect(hard.intervalDays).toBe(1);
    expect(hard.ease).toBeCloseTo(2.35);
  });

  it("sends a lapsed card back for 10 minutes and resets repetitions", () => {
    const learnt = run(["good", "good", "good"]);
    const lapsed = schedule(learnt, "again", NOW);
    expect(lapsed).toMatchObject({ repetitions: 0, intervalDays: 0, lapses: 1, status: "learning" });
    expect(lapsed.dueAt.getTime() - NOW.getTime()).toBe(10 * 60 * 1000);
    expect(lapsed.ease).toBeCloseTo(learnt.ease - 0.2);
  });

  it("never lets ease fall below the floor", () => {
    const c = run(Array<Grade>(12).fill("again"));
    expect(c.ease).toBe(MIN_EASE);
  });

  it("reaches mastered after enough good reviews", () => {
    const c = run(["good", "good", "good", "good", "good"]);
    expect(c.intervalDays).toBeGreaterThanOrEqual(MASTERED_DAYS);
    expect(c.status).toBe("mastered");
  });

  it("maps intervals to mastery levels", () => {
    expect(statusForInterval(0, 0)).toBe("learning");
    expect(statusForInterval(3, 2)).toBe("learning");
    expect(statusForInterval(7, 3)).toBe("review");
    expect(statusForInterval(21, 4)).toBe("mastered");
  });

  it("rejects an unknown grade", () => {
    expect(() => schedule(newCard(NOW), "perfect" as Grade, NOW)).toThrow(/Unknown grade/);
  });

  it("is deterministic", () => {
    expect(run(["good", "hard", "easy", "good"])).toEqual(run(["good", "hard", "easy", "good"]));
  });

  it("labels intervals for the grade buttons", () => {
    const at = (ms: number) => new Date(NOW.getTime() + ms);
    expect(intervalLabel(NOW, at(10 * 60 * 1000))).toBe("10 min");
    expect(intervalLabel(NOW, at(3 * 60 * 60 * 1000))).toBe("3 h");
    expect(intervalLabel(NOW, at(DAY))).toBe("1 day");
    expect(intervalLabel(NOW, at(3 * DAY))).toBe("3 days");
    expect(intervalLabel(NOW, at(21 * DAY))).toBe("3 wk");
    expect(intervalLabel(NOW, at(90 * DAY))).toBe("3 mo");
  });
});
