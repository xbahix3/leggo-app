import { describe, expect, it } from "vitest";
import { computeStreak, dayString, isDayString, previousDay } from "@/lib/streak";

describe("streak", () => {
  it("validates calendar days", () => {
    expect(isDayString("2026-12-14")).toBe(true);
    expect(isDayString("2026-02-30")).toBe(false);
    expect(isDayString("14/12/2026")).toBe(false);
  });

  it("steps back across month and year boundaries", () => {
    expect(previousDay("2026-03-01")).toBe("2026-02-28");
    expect(previousDay("2027-01-01")).toBe("2026-12-31");
  });

  it("formats a local date", () => {
    expect(dayString(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("counts consecutive days ending today", () => {
    expect(computeStreak(["2026-12-12", "2026-12-13", "2026-12-14"], "2026-12-14")).toBe(3);
  });

  it("keeps yesterday's streak alive before today's first activity", () => {
    expect(computeStreak(["2026-12-12", "2026-12-13"], "2026-12-14")).toBe(2);
  });

  it("breaks on a gap", () => {
    expect(computeStreak(["2026-12-10", "2026-12-12", "2026-12-14"], "2026-12-14")).toBe(1);
    expect(computeStreak(["2026-12-11"], "2026-12-14")).toBe(0);
    expect(computeStreak([], "2026-12-14")).toBe(0);
  });
});
