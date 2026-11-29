import { describe, expect, it } from "vitest";
import { getDemoTopic } from "@/server/content/topics";
import { gradeAnswer, totals } from "@/server/game/grading";

const q1 = getDemoTopic().gym.questions.find((q) => q.id === "q1")!; // answer B; A and D carry pm1

describe("grading", () => {
  it("correct choice", () => {
    expect(gradeAnswer(q1, { choice: "B", unknown: false })).toEqual({ questionId: "q1", choice: "B", unknown: false, correct: true, misconceptionId: null });
  });

  it("wrong choice maps to the option's misconception", () => {
    expect(gradeAnswer(q1, { choice: "A", unknown: false })).toMatchObject({ correct: false, misconceptionId: "pm1" });
  });

  it("wrong choice without a misconception", () => {
    expect(gradeAnswer(q1, { choice: "C", unknown: false })).toMatchObject({ correct: false, misconceptionId: null });
  });

  it("unknown is never correct and has no misconception, even with a choice", () => {
    expect(gradeAnswer(q1, { choice: "B", unknown: true })).toMatchObject({ choice: null, unknown: true, correct: false, misconceptionId: null });
    expect(gradeAnswer(q1, { choice: null, unknown: false })).toMatchObject({ unknown: true, correct: false });
  });

  it("totals and step pass: all correct passes", () => {
    expect(totals([{ correct: true, unknown: false }, { correct: true, unknown: false }])).toEqual({ score: 2, total: 2, wrong: 0, unknown: 0, passed: true });
  });

  it("totals and step pass: one wrong or one unknown fails", () => {
    expect(totals([{ correct: true, unknown: false }, { correct: false, unknown: false }])).toMatchObject({ score: 1, wrong: 1, passed: false });
    expect(totals([{ correct: true, unknown: false }, { correct: false, unknown: true }])).toMatchObject({ score: 1, unknown: 1, wrong: 0, passed: false });
  });

  it("an empty check never passes", () => {
    expect(totals([]).passed).toBe(false);
  });
});
