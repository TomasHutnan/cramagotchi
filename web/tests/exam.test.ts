/** TASK7 parts 2 and 3: progression, the final exam per topic with a grade, the diploma. The answer model is a spy. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as reteach } from "@/app/api/cats/[id]/reteach/route";
import { POST as examRoute } from "@/app/api/cats/[id]/topics/[topicId]/exam/route";
import { llm, type ChatJsonRequest } from "@/server/ai/client";
import { examPassed, examUnlocked, runExam, runStepCheck } from "@/server/checks";
import { getCheckView } from "@/server/checkView";
import { questionsFor } from "@/server/content/levels";
import { getDemoTopic, getTopic, localize, type OptionId, type Question } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { goToExam, goToStep, newCat } from "@/server/debug/actions";
import { diplomaFileName, diplomaView } from "@/server/diplomaView";
import { bestGrade, gradeFor } from "@/server/game/grade";
import { topicProgress, topicStatusFrom } from "@/server/progressView";

const topic = getDemoTopic();
let db: Db;
let catId: string;
const exam = () => questionsFor(topic, "older");
const allQuestions = () => [...topic.gym.questions, ...(topic.checks?.questions ?? []), ...getTopic("iot-mqtt")!.gym.questions];
const questionOf = (user: string): Question => allQuestions().find((q) => user.includes(localize(q.text)))!;
const wrongOption = (q: Question): OptionId => q.options.find((o) => o.id !== q.answer && o.misconception)!.id;
const status = (id: string) => repo.getStepProgress(db, catId, id)?.status;
const post = (topicId: string) =>
  examRoute(new Request("http://x", { method: "POST" }), { params: Promise.resolve({ id: catId, topicId }) });

/** Spy: every question is answered correctly except `wrong`, citing the first note. */
function answerSpy(wrong: string[] = []) {
  return vi.spyOn(llm, "chatJson").mockImplementation((async (req: ChatJsonRequest<unknown>) => {
    if (req.kind !== "answer") return req.mock();
    const q = questionOf(req.user);
    return { choice: wrong.includes(q.id) ? wrongOption(q) : q.answer, citedEntryIds: ["n1"], line: "Mám zapísané." };
  }) as typeof llm.chatJson);
}

beforeEach(() => {
  db = resetDbForTests();
  catId = newCat(db, "Lea", "older").id;
});
afterEach(() => vi.restoreAllMocks());

describe("grade", () => {
  it("gradeFor boundaries: 90, 75, 50, 30 percent", () => {
    expect(gradeFor(9, 10)).toEqual({ value: 1, word: "výborný" });
    expect(gradeFor(8, 8).value).toBe(1);
    expect(gradeFor(7, 8).value).toBe(2); // 87.5%
    expect(gradeFor(6, 8).value).toBe(2); // 75%
    expect(gradeFor(5, 8).value).toBe(3); // 62.5%
    expect(gradeFor(4, 8).value).toBe(3); // 50%
    expect(gradeFor(3, 8).value).toBe(4); // 37.5%
    expect(gradeFor(3, 10).value).toBe(4); // 30%
    expect(gradeFor(2, 8)).toEqual({ value: 5, word: "nedostatočný" });
    expect(gradeFor(0, 0).value).toBe(5);
  });

  it("the best grade is the lowest number; passed means better than 5", () => {
    expect(bestGrade([3, 1, 2])).toBe(1);
    expect(bestGrade([])).toBeNull();
    expect(examPassed(3, 8)).toBe(true);
    expect(examPassed(2, 8)).toBe(false);
  });
});

describe("progression", () => {
  it("a failed check makes the step done and unlocks the next step", async () => {
    const r = await runStepCheck(db, catId, "c1"); // nothing taught: all unknown
    expect(r).toMatchObject({ ok: true, passed: false });
    expect(status("c1")).toBe("done");
    expect(status("c2")).toBe("current");
  });

  it("a done step can be taught and checked again; a passing check makes it passed", async () => {
    await runStepCheck(db, catId, "c1");
    goToStep(db, catId, 2, "correct"); // fills step 1 with correct notes and sets it passed
    db.prepare("UPDATE step_progress SET status = 'done' WHERE cat_id = ? AND concept_id = 'c1'").run(catId);
    answerSpy();
    const again = await runStepCheck(db, catId, "c1");
    expect(again).toMatchObject({ ok: true, passed: true });
    expect(status("c1")).toBe("passed");
  });

  it("the exam is available when every step is passed or done", async () => {
    goToExam(db, catId, "correct");
    expect(examUnlocked(db, catId)).toBe(true);
    db.prepare("UPDATE step_progress SET status = 'done' WHERE cat_id = ? AND concept_id IN ('c2', 'c5')").run(catId);
    expect(examUnlocked(db, catId)).toBe(true);
    expect(topicProgress(db, catId, "photosynthesis")!.exam.state).toBe("available");
    db.prepare("UPDATE step_progress SET status = 'current' WHERE cat_id = ? AND concept_id = 'c6'").run(catId);
    expect(examUnlocked(db, catId)).toBe(false);
  });

  it("the next topic of a subject opens after the first finished exam of the topic before it", () => {
    expect(topicStatusFrom({ index: 0, ownExams: 0, previousExams: 0 })).toBe("open");
    expect(topicStatusFrom({ index: 1, ownExams: 0, previousExams: 0 })).toBe("locked");
    expect(topicStatusFrom({ index: 1, ownExams: 0, previousExams: 1 })).toBe("open");
    expect(topicStatusFrom({ index: 1, ownExams: 2, previousExams: 1 })).toBe("examDone");
  });
});

describe("final exam per topic", () => {
  it("answers 403 locked until every step is passed or done", async () => {
    goToStep(db, catId, 6, "correct");
    const res = await post("photosynthesis");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "locked" });
    expect((await post("nope")).status).toBe(404);
  });

  it("runs the topic's exam at the cat's level, stores kind exam with the grade, and returns the check id", async () => {
    goToExam(db, catId, "correct");
    answerSpy(["q1"]);
    const body = (await (await post("photosynthesis")).json()) as { checkId: string };
    const stored = repo.getCheck(db, body.checkId)!;
    const total = exam().length;
    expect(stored).toMatchObject({ kind: "exam", conceptId: null, topicId: "photosynthesis", score: total - 1, total });
    expect(stored.grade).toBe(gradeFor(total - 1, total).value);
    expect(stored.answers.map((a) => a.questionId)).toEqual(exam().map((q) => q.id));
    expect(getCheckView(db, body.checkId)!.title).toBe(`Záverečná skúška: ${localize(topic.title)}`);
  });

  it("it uses what the cat knows, wrong notes included", async () => {
    goToExam(db, catId, "wrong");
    answerSpy(exam().map((q) => q.id)); // the spy answers wrong from the wrong notes
    const r = await runExam(db, catId, "photosynthesis");
    expect(r).toMatchObject({ ok: true, score: 0, grade: 5, passed: false });
  });

  it("a question whose slots have no active notes is unknown and never calls the LLM", async () => {
    goToExam(db, catId, "none");
    const spy = vi.spyOn(llm, "chatJson");
    const r = await runExam(db, catId, "photosynthesis");
    if (!r.ok) throw new Error("expected ok");
    expect(spy).not.toHaveBeenCalled();
    expect(repo.getCheck(db, r.checkId)!.answers.every((a) => a.unknown)).toBe(true);
  });

  it("retakes are allowed; every attempt is kept and the best grade counts", async () => {
    goToExam(db, catId, "correct");
    answerSpy(exam().slice(0, 4).map((q) => q.id)); // 4 of 8: grade 3
    const first = await runExam(db, catId, "photosynthesis");
    vi.restoreAllMocks();
    answerSpy(); // 8 of 8: grade 1
    const second = await runExam(db, catId, "photosynthesis");
    vi.restoreAllMocks();
    answerSpy(exam().slice(0, 5).map((q) => q.id)); // 3 of 8: grade 4
    await runExam(db, catId, "photosynthesis");
    const p = topicProgress(db, catId, "photosynthesis")!;
    expect(first.ok && second.ok && first.checkId !== second.checkId).toBe(true);
    expect(p.exam).toMatchObject({ attempts: 3, bestGrade: 1, bestCheckId: second.ok ? second.checkId : null });
    expect(p.status).toBe("examDone");
  });

  it("the IoT exam runs for a younger cat at university level", async () => {
    goToExam(db, catId, "correct", "iot-mqtt");
    answerSpy();
    const r = await runExam(db, catId, "iot-mqtt");
    expect(r).toMatchObject({ ok: true, score: 8, total: 8, grade: 1 });
  });

  it("reteach from an exam row reopens the right slot and keeps the step's status", async () => {
    goToExam(db, catId, "wrong");
    db.prepare("UPDATE step_progress SET status = 'done' WHERE cat_id = ? AND concept_id = 'c2'").run(catId);
    answerSpy(["q1"]);
    const r = await runExam(db, catId, "photosynthesis");
    if (!r.ok) throw new Error("expected ok");
    const row = getCheckView(db, r.checkId)!.rows.find((x) => x.questionId === "q1")!;
    expect(row.status).toBe("wrong");
    const citedSlot = repo.getEntry(db, row.cited[0].entryId)!.slotId;
    const res = await reteach(new Request("http://x", { method: "POST", body: JSON.stringify({ checkId: r.checkId, questionId: "q1" }) }), {
      params: Promise.resolve({ id: catId }),
    });
    expect(await res.json()).toMatchObject({ crossedOut: 1, reopened: [citedSlot], href: "/step/c1" });
    expect(status("c1")).toBe("passed");
    expect(status("c2")).toBe("done");
  });
});

describe("diploma", () => {
  it("has the cat, the topic, the grade and its word, the score, the date and the steps", async () => {
    goToExam(db, catId, "correct");
    db.prepare("UPDATE step_progress SET status = 'done' WHERE cat_id = ? AND concept_id = 'c3'").run(catId);
    answerSpy(["q1"]);
    const r = await runExam(db, catId, "photosynthesis");
    if (!r.ok) throw new Error("expected ok");
    const d = diplomaView(db, r.checkId)!;
    expect(d).toMatchObject({ catName: "Lea", topic: localize(topic.title), grade: 2, gradeWord: "chválitebný", score: 7, total: 8 });
    expect(d.steps.map((s) => s.status)).toEqual(["passed", "passed", "done", "passed", "passed", "passed"]);
    expect(d.date).toMatch(/^\d{1,2}\. \d{1,2}\. \d{4}$/);
    expect(JSON.stringify(d)).not.toMatch(/"answer"|"choice"/);
  });

  it("only exams have a diploma; file names drop diacritics", async () => {
    const r = await runStepCheck(db, catId, "c1");
    if (!r.ok) throw new Error("expected ok");
    expect(diplomaView(db, r.checkId)).toBeUndefined();
    expect(diplomaFileName("Lea", "Fotosyntéza")).toBe("Lea-fotosynteza.png");
  });
});
