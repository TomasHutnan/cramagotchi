/** TASK11 part 2: first-try scores, item difficulty, the verdict, and the class level for checks. */
import { describe, expect, it } from "vitest";
import { checkLevel } from "@/server/checks";
import { getDemoTopic } from "@/server/content/topics";
import { resetDbForTests } from "@/server/db";
import * as repo from "@/server/db/repo";
import { difficultyVerdict, firstTryScores, itemDifficulty, type AnswerRow } from "@/server/game/stats";
import { loadClass } from "@/server/teacher/classData";
import { seedDemo } from "@/server/teacher/seed";

const a = (catId: string, checkId: string, at: string, questionId: string, correct: boolean, conceptId = "c1"): AnswerRow => ({
  catId, checkId, kind: "step", conceptId, questionId, at, correct, unknown: false, choice: "A", misconceptionId: null, citedEntryIds: [],
});

describe("difficulty", () => {
  it("first try only: retakes do not count", () => {
    const rows = [a("x", "k1", "1", "q1", false), a("x", "k1", "1", "q2", true), a("x", "k2", "2", "q1", true), a("x", "k2", "2", "q2", true)];
    expect(firstTryScores(rows)).toEqual([{ catId: "x", score: 0.5 }]);
    expect(itemDifficulty(rows).find((q) => q.questionId === "q1")!.p).toBe(0);
  });
  it("verdict boundaries", () => {
    expect(difficultyVerdict([0.9, 0.9])).toBe("tooEasy");
    expect(difficultyVerdict([1, 1, 1, 0.2])).toBe("tooEasy"); // 75 % perfect
    expect(difficultyVerdict([0.39, 0.39])).toBe("tooHard");
    expect(difficultyVerdict([0.6, 0.7])).toBe("ok");
    expect(difficultyVerdict([])).toBe("ok");
  });
  it("seed: 8.B is ok, 8.A too easy; a class level changes the level of later checks", () => {
    const db = resetDbForTests();
    seedDemo(db);
    expect(loadClass(db, "8b")!.difficulty.verdict).toBe("ok");
    expect(loadClass(db, "8a")!.difficulty.verdict).toBe("tooEasy");
    const cat = repo.getCat(db, db.prepare("SELECT id FROM cats WHERE class_id = '8a' LIMIT 1").pluck().get() as string)!;
    expect(checkLevel(db, cat, getDemoTopic())).toBe("older");
    repo.setClassTopicLevel(db, "8a", "photosynthesis", "advanced");
    expect(checkLevel(db, cat, getDemoTopic())).toBe("advanced");
  });
});
