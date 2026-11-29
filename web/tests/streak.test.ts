import { describe, expect, it } from "vitest";
import { computeStreak } from "@/server/game/streak";

describe("streak", () => {
  it("is 0 with no passed steps", () => {
    expect(computeStreak([], "2026-11-29")).toBe(0);
  });
  it("counts consecutive days ending today", () => {
    expect(computeStreak(["2026-11-27", "2026-11-28", "2026-11-29", "2026-11-29"], "2026-11-29")).toBe(3);
  });
  it("still counts a streak that ended yesterday", () => {
    expect(computeStreak(["2026-11-27", "2026-11-28"], "2026-11-29")).toBe(2);
  });
  it("breaks on a gap", () => {
    expect(computeStreak(["2026-11-25", "2026-11-27"], "2026-11-29")).toBe(0);
  });
  it("crosses a month boundary", () => {
    expect(computeStreak(["2026-11-30", "2026-12-01"], "2026-12-01")).toBe(2);
  });
});
