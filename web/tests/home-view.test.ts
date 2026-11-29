import { describe, expect, it } from "vitest";
import { getScreenLines } from "@/server/content/catLines";
import { getSteps, getDemoTopic } from "@/server/content/topics";
import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";
import { getLatestExam } from "@/server/db/viewQueries";
import { getNavView, homeLine, topicCardRows, topicProgress } from "@/server/homeView";

type S = { status: repo.StepStatus; order: number; name: string };
const steps = (...st: repo.StepStatus[]): S[] => st.map((status, i) => ({ status, order: i + 1, name: `s${i + 1}` }));

describe("topicCardRows", () => {
  it("at the start: the current step and the next two locked steps", () => {
    const rows = topicCardRows(steps("current", "locked", "locked", "locked"));
    expect(rows.map((r) => (r.kind === "step" ? `${r.order}:${r.status}` : "exam"))).toEqual(["1:current", "2:locked", "3:locked"]);
  });

  it("normal: the last passed, the current, the next locked", () => {
    const rows = topicCardRows(steps("passed", "passed", "current", "locked", "locked"));
    expect(rows.map((r) => (r.kind === "step" ? `${r.order}:${r.status}` : "exam"))).toEqual(["2:passed", "3:current", "4:locked"]);
  });

  it("the last step is current: the last passed and the current only", () => {
    const rows = topicCardRows(steps("passed", "passed", "current"));
    expect(rows.map((r) => (r.kind === "step" ? `${r.order}:${r.status}` : "exam"))).toEqual(["2:passed", "3:current"]);
  });

  it("all passed: the last passed step, then the final exam", () => {
    const rows = topicCardRows(steps("passed", "passed", "passed"));
    expect(rows.map((r) => (r.kind === "step" ? `${r.order}:${r.status}` : "exam"))).toEqual(["3:passed", "exam"]);
  });
});

describe("homeLine", () => {
  const lines = getScreenLines().home;
  it("picks the line for each state", () => {
    expect(homeLine(lines, { topic: "Fotosyntéza", passed: 0, total: 6, exam: null })).toBe(lines.new);
    expect(homeLine(lines, { topic: "Fotosyntéza", passed: 2, total: 6, exam: null })).toBe("Fotosyntéza: mám 2 z 6 krokov. Pokračujeme?");
    expect(homeLine(lines, { topic: "Fotosyntéza", passed: 6, total: 6, exam: null })).toBe(lines.ready);
    expect(homeLine(lines, { topic: "Fotosyntéza", passed: 6, total: 6, exam: { score: 7, total: 8 } })).toBe("Skúšku mám za sebou: 7 z 8.");
  });
});

describe("topicProgress", () => {
  it("counts the exam as the last part", () => {
    expect(topicProgress(0, 6, false)).toBe(0);
    expect(topicProgress(3, 6, false)).toBeCloseTo(3 / 7);
    expect(topicProgress(6, 6, false)).toBeCloseTo(6 / 7);
    expect(topicProgress(6, 6, true)).toBe(1);
  });
});

describe("getNavView", () => {
  it("a new cat: no steps passed, the new line, the latest exam picked by time", () => {
    const db = getDb();
    const ids = getSteps(getDemoTopic()).map((s) => s.id);
    const cat = repo.createCat(db, "Nav", ids);
    db.prepare("UPDATE step_progress SET status = 'current' WHERE cat_id = ? AND concept_id = ?").run(cat.id, ids[0]);
    const view = getNavView(db, cat);
    expect(view.passed).toBe(0);
    expect(view.progress).toBe(0);
    expect(view.homeLine).toBe(getScreenLines().home.new);
    expect(view.examUnlocked).toBe(false);
    expect(view.examQuestionCount).toBeGreaterThan(0);
    expect(view.steps[0].goal.length).toBeGreaterThan(0);

    expect(getLatestExam(db, cat.id)).toBeUndefined();
    repo.insertCheck(db, { catId: cat.id, kind: "exam", conceptId: null, score: 3, total: 8, passed: false, answers: [] });
    repo.insertCheck(db, { catId: cat.id, kind: "exam", conceptId: null, score: 7, total: 8, passed: true, answers: [] });
    expect(getLatestExam(db, cat.id)).toMatchObject({ score: 7, total: 8, passed: true });
    expect(getNavView(db, cat).homeLine).toBe("Skúšku mám za sebou: 7 z 8.");
  });
});
