/**
 * The quick check (TASK5 part 2): one check question per slot, so each slot's notes are tested on their own.
 * The answer model is replaced by a spy with fixed choices, so the outcome is deterministic.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm, type ChatJsonRequest } from "@/server/ai/client";
import { runStepCheck, stepQuestions } from "@/server/checks";
import { getCheckView } from "@/server/checkView";
import { findQuestion, stepQuestionsFor } from "@/server/content/levels";
import { getDemoTopic, getStep, localize, type OptionId, type Question } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { injectAnswer, newCat } from "@/server/debug/actions";
import { reopenEmptySlots } from "@/server/dialogueState";

const topic = getDemoTopic();
let db: Db;
let catId: string;
const status = (c: string) => repo.getStepProgress(db, catId, c)?.status;
const ids = (qs: Question[]) => qs.map((q) => q.id);

beforeEach(() => {
  db = resetDbForTests();
  catId = newCat(db, "Mica", "older").id;
});
afterEach(() => vi.restoreAllMocks());

/** The question a prompt is about (its text is in the user message). */
function questionOf(user: string): Question {
  const all = [...(topic.checks?.questions ?? []), ...topic.gym.questions];
  return all.find((q) => user.includes(localize(q.text)))!;
}
const wrongOption = (q: Question): OptionId => q.options.find((o) => o.id !== q.answer && o.misconception)!.id;

/** Spy: the cat answers every question correctly, except the ids in `wrong`, citing the first note. */
function answerSpy(wrong: string[] = []) {
  return vi.spyOn(llm, "chatJson").mockImplementation((async (req: ChatJsonRequest<unknown>) => {
    if (req.kind !== "answer") return req.mock();
    const q = questionOf(req.user);
    return { choice: wrong.includes(q.id) ? wrongOption(q) : q.answer, citedEntryIds: ["n1"], line: "Mám zapísané." };
  }) as typeof llm.chatJson);
}

describe("check questions per step", () => {
  it("at level older the c1 check is k1a, k1b, k1c; at younger k1a, k1b", () => {
    expect(ids(stepQuestions(topic, "c1", "older"))).toEqual(["k1a", "k1b", "k1c"]);
    expect(ids(stepQuestions(topic, "c1", "younger"))).toEqual(["k1a", "k1b"]);
    expect(ids(stepQuestions(topic, "c4", "advanced"))).toEqual(["k4a", "k4b", "k4c"]);
    expect(ids(stepQuestionsFor(topic, getStep(topic, "c4")!, "older"))).toEqual(["k4a", "k4b"]);
  });

  it("each check question names exactly one slot", () => {
    for (const q of topic.checks!.questions) expect(q.slots).toHaveLength(1);
  });

  it("findQuestion looks in checks, then the exam", () => {
    expect(findQuestion(topic, "k1a")?.slots).toEqual(["c1a"]);
    expect(findQuestion(topic, "q1")?.id).toBe("q1");
    expect(findQuestion(topic, "nope")).toBeUndefined();
  });
});

describe("quick check", () => {
  it("a locked step cannot be checked", async () => {
    expect(await runStepCheck(db, catId, "c2")).toEqual({ ok: false, error: "locked" });
  });

  it("with nothing taught: every question unknown, no LLM call, the step fails", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    const r = await runStepCheck(db, catId, "c1");
    if (!r.ok) throw new Error("expected ok");
    expect(r).toMatchObject({ passed: false, score: 0, total: 3 });
    expect(getCheckView(db, r.checkId)!.rows.map((x) => x.status)).toEqual(["unknown", "unknown", "unknown"]);
    expect(spy).not.toHaveBeenCalled();
    expect(status("c1")).toBe("done"); // a failed check no longer blocks (TASK7 part 2)
    expect(status("c2")).toBe("current");
  });

  it("the k1c prompt contains the c1c note and none of the c1a or c1b notes", async () => {
    const a = injectAnswer(db, catId, "c1", "c1a", "correct")!;
    const b = injectAnswer(db, catId, "c1", "c1b", "wrong")!;
    const c = injectAnswer(db, catId, "c1", "c1c", "correct")!;
    const spy = answerSpy();
    await runStepCheck(db, catId, "c1");
    const k1c = spy.mock.calls.map((call) => call[0]).find((req) => questionOf(req.user).id === "k1c")!;
    expect(k1c.user).toContain(c.text);
    expect(k1c.user).not.toContain(a.text);
    expect(k1c.user).not.toContain(b.text);
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it("a wrong answer on k1a only: 2 of 3, the step fails, and the k1a row cites the c1a note and its raw message", async () => {
    const wrongNote = injectAnswer(db, catId, "c1", "c1a", "wrong")!;
    injectAnswer(db, catId, "c1", "c1b", "correct");
    injectAnswer(db, catId, "c1", "c1c", "correct");
    answerSpy(["k1a"]);
    const r = await runStepCheck(db, catId, "c1");
    if (!r.ok) throw new Error("expected ok");
    expect(r).toMatchObject({ passed: false, score: 2, total: 3 });
    expect(status("c1")).toBe("done");

    const view = getCheckView(db, r.checkId)!;
    const row = view.rows.find((x) => x.questionId === "k1a")!;
    expect(row.status).toBe("wrong");
    expect(row.cited.map((x) => x.entryId)).toEqual([wrongNote.id]);
    expect(row.cited[0].sourceText).toBe("áno, rastlina je hlinu cez korene"); // "Toto mám od teba: '...'"
    // The sheet never carries the correct answer of a missed question.
    const k1a = findQuestion(topic, "k1a")!;
    expect(JSON.stringify(row)).not.toContain(localize(k1a.options.find((o) => o.id === k1a.answer)!.text));

    // "Nauč ma to znova": the cited note is crossed out and only its slot reopens.
    const stored = repo.getCheck(db, r.checkId)!.answers.find((x) => x.questionId === "k1a")!;
    expect(repo.deactivateEntries(db, catId, stored.citedEntryIds)).toBe(1);
    expect(reopenEmptySlots(db, catId, "c1")).toEqual(["c1a"]);

    injectAnswer(db, catId, "c1", "c1a", "correct");
    vi.restoreAllMocks();
    answerSpy();
    const second = await runStepCheck(db, catId, "c1");
    expect(second).toMatchObject({ ok: true, passed: true, score: 3, total: 3 });
    expect(status("c1")).toBe("passed");
    expect(status("c2")).toBe("current");
    expect(repo.getSlotProgress(db, catId, "c2").map((s) => s.status)).toEqual(["open", "open"]);
    expect(status("c3")).toBe("locked");
  });

  it("passing again keeps the first passed_at and does not unlock further", async () => {
    for (const s of ["c1a", "c1b", "c1c"]) injectAnswer(db, catId, "c1", s, "correct");
    answerSpy();
    await runStepCheck(db, catId, "c1");
    const firstPassedAt = repo.getStepProgress(db, catId, "c1")?.passedAt;
    expect(firstPassedAt).toBeTruthy();
    await runStepCheck(db, catId, "c1");
    expect(repo.getStepProgress(db, catId, "c1")?.passedAt).toBe(firstPassedAt);
    expect(status("c3")).toBe("locked");
  });

  it("an old stored check that points to the exam question q1 still renders", () => {
    const id = repo.insertCheck(db, {
      catId, kind: "step", conceptId: "c1", score: 0, total: 1, passed: false,
      answers: [{ questionId: "q1", choice: null, unknown: true, correct: false, misconceptionId: null, citedEntryIds: [], line: "x" }],
    });
    expect(getCheckView(db, id)!.rows[0]).toMatchObject({ questionId: "q1", status: "unknown" });
  });
});
