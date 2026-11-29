import { beforeEach, describe, expect, it } from "vitest";
import { getDemoTopic, getSteps } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { rankBoard, type BoardEntry } from "@/server/game/leaderboard";
import { getLeaderboardView, setLeaderboardOptIn } from "@/server/leaderboardView";
import { LEA_ID, seedDemo } from "@/server/teacher/seed";

const e = (catId: string, value: number, optIn = true): BoardEntry => ({ catId, name: catId, value, optIn });

describe("rankBoard", () => {
  it("hides me while I am not opted in, but tells me my place", () => {
    const b = rankBoard([e("a", 5), e("b", 4), e("c", 3), e("me", 4, false), e("x", 9, false)], "me");
    expect(b.top.map((r) => r.catId)).toEqual(["a", "b", "c"]);
    expect(b.myRank).toBe(2); // tied with b; x is hidden and not counted
    expect(b.optedIn).toBe(false);
    expect(b.pinned).toBeNull();
  });

  it("ties share a rank (1, 2, 2, 4)", () => {
    expect(rankBoard([e("a", 5), e("b", 3), e("c", 3), e("d", 1)], "a").top.map((r) => r.rank)).toEqual([1, 2, 2, 4]);
  });

  it("opted in: highlighted in the top, or pinned below when outside the top 10", () => {
    const many = Array.from({ length: 12 }, (_, i) => e(`s${String(i).padStart(2, "0")}`, 20 - i));
    expect(rankBoard([...many, e("me", 30)], "me").top[0]).toMatchObject({ catId: "me", isMe: true, rank: 1 });
    const low = rankBoard([...many, e("me", 0)], "me");
    expect(low.top).toHaveLength(10);
    expect(low.top.some((r) => r.isMe)).toBe(false);
    expect(low.pinned).toMatchObject({ catId: "me", rank: 13, isMe: true });
  });

  it("empty class", () => {
    expect(rankBoard([e("me", 0, false)], "me")).toEqual({ top: [], pinned: null, myRank: 1, optedIn: false });
  });
});

describe("leaderboard view", () => {
  let db: Db;
  const steps = getSteps(getDemoTopic()).map((s) => s.id);
  beforeEach(() => {
    db = resetDbForTests();
  });

  it("a cat without a class sees no board", () => {
    const cat = repo.createCat(db, "Sama", steps);
    expect(getLeaderboardView(db, cat.id, "week")).toEqual({ inClass: false, className: "", board: null });
  });

  /** A cat made in the app joins 8.B with leaderboard_opt_in 0, like the stage demo's Lea. */
  function liveCat(): string {
    const cat = repo.createCat(db, "Lea", steps);
    db.prepare("UPDATE cats SET class_id = '8b', leaderboard_opt_in = 0 WHERE id = ?").run(cat.id);
    return cat.id;
  }

  it("the seeded Lea is in no class and sees no board", () => {
    seedDemo(db);
    expect(getLeaderboardView(db, LEA_ID, "streak").board).toBeNull();
  });

  it("a live cat is hidden until it opts in; the switch saves it", () => {
    seedDemo(db);
    const me = liveCat();
    const off = getLeaderboardView(db, me, "streak");
    expect(off.className).toBe("8.B");
    expect(off.board!.top.some((r) => r.catId === me)).toBe(false);
    expect(off.board!.myRank).toBeGreaterThan(0);
    setLeaderboardOptIn(db, me, true);
    const on = getLeaderboardView(db, me, "streak").board!;
    expect([...on.top, ...(on.pinned ? [on.pinned] : [])].find((r) => r.isMe)).toMatchObject({ value: 0 });
  });

  it("week counts steps passed in the last 7 days and never shows labels", () => {
    seedDemo(db);
    const b = getLeaderboardView(db, liveCat(), "week").board!;
    expect(b.top.length).toBe(10);
    expect(b.top.every((r) => !r.name.startsWith("Žiak"))).toBe(true);
    expect(b.top[0].value).toBeGreaterThan(0);
  });
});
