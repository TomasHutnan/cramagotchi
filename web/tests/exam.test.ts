/** TASK7 part 1: the final exam on the shared engine. The answer model is a spy with fixed choices. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as examRoute } from "@/app/api/cats/[id]/exam/route";
import { POST as reteach } from "@/app/api/cats/[id]/reteach/route";
import { llm, type ChatJsonRequest } from "@/server/ai/client";
import { examPassed, runExam } from "@/server/checks";
import { getCheckView } from "@/server/checkView";
import { questionsFor } from "@/server/content/levels";
import { getDemoTopic, localize, type OptionId, type Question } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { goToExam, goToStep, newCat } from "@/server/debug/actions";

const topic = getDemoTopic();
let db: Db;
let catId: string;
const exam = () => questionsFor(topic, "older");
const questionOf = (user: string): Question => topic.gym.questions.find((q) => user.includes(localize(q.text)))!;
const wrongOption = (q: Question): OptionId => q.options.find((o) => o.id !== q.answer && o.misconception)!.id;

/** Spy: every exam question is answered correctly except `wrong`, citing the first note. */
function answerSpy(wrong: string[] = []) {
  return vi.spyOn(llm, "chatJson").mockImplementation((async (req: ChatJsonRequest<unknown>) => {
    if (req.kind !== "answer") return req.mock();
    const q = questionOf(req.user);
    return { choice: wrong.includes(q.id) ? wrongOption(q) : q.answer, citedEntryIds: ["n1"], line: "Mám zapísané." };
  }) as typeof llm.chatJson);
}

beforeEach(() => {
  db = resetDbForTests();
  catId = newCat(db, "Mica", "older").id;
});
afterEach(() => vi.restoreAllMocks());

describe("final exam", () => {
  it("is locked until every step is passed (403 locked)", async () => {
    goToStep(db, catId, 6, "correct");
    expect(await runExam(db, catId)).toEqual({ ok: false, error: "locked" });
    const res = await examRoute(new Request("http://x", { method: "POST" }), { params: Promise.resolve({ id: catId }) });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "locked" });
  });

  it("runs the exam questions at the cat's level, stores kind exam with no concept, and returns the check id", async () => {
    goToExam(db, catId, "correct");
    answerSpy();
    const res = await examRoute(new Request("http://x", { method: "POST" }), { params: Promise.resolve({ id: catId }) });
    const body = (await res.json()) as { checkId: string };
    const stored = repo.getCheck(db, body.checkId)!;
    expect(stored).toMatchObject({ kind: "exam", conceptId: null, score: exam().length, total: exam().length, passed: true });
    expect(stored.answers.map((a) => a.questionId)).toEqual(exam().map((q) => q.id));
    expect(getCheckView(db, body.checkId)!.title).toBe(`Záverečná skúška: ${localize(topic.title)}`);
  });

  it("an exam question whose slots have no active notes is unknown and never calls the LLM", async () => {
    goToExam(db, catId, "none"); // every step passed, but the notebook is empty
    const spy = vi.spyOn(llm, "chatJson");
    const r = await runExam(db, catId);
    if (!r.ok) throw new Error("expected ok");
    expect(spy).not.toHaveBeenCalled();
    expect(repo.getCheck(db, r.checkId)!.answers.every((a) => a.unknown)).toBe(true);
    expect(r).toMatchObject({ score: 0, passed: false });
  });

  it("score and passed are computed in code: at least 75% passes", async () => {
    expect(examPassed(6, 8)).toBe(true);
    expect(examPassed(5, 8)).toBe(false);
    expect(examPassed(0, 0)).toBe(false);
    goToExam(db, catId, "correct");
    const total = exam().length;
    const failCount = total - Math.ceil(0.75 * total) + 1; // one more wrong than allowed
    answerSpy(exam().slice(0, failCount).map((q) => q.id));
    const r = await runExam(db, catId);
    expect(r).toMatchObject({ ok: true, score: total - failCount, total, passed: false });
  });

  it("retakes are new checks", async () => {
    goToExam(db, catId, "correct");
    answerSpy();
    const a = await runExam(db, catId);
    const b = await runExam(db, catId);
    expect(a.ok && b.ok && a.checkId !== b.checkId).toBe(true);
  });

  it("reteach from an exam row reopens the right slot and keeps the step passed", async () => {
    goToExam(db, catId, "wrong");
    answerSpy(["q1"]);
    const r = await runExam(db, catId);
    if (!r.ok) throw new Error("expected ok");
    const row = getCheckView(db, r.checkId)!.rows.find((x) => x.questionId === "q1")!;
    expect(row.status).toBe("wrong");
    expect(row.cited).toHaveLength(1);
    const citedSlot = repo.getEntry(db, row.cited[0].entryId)!.slotId;

    const res = await reteach(new Request("http://x", { method: "POST", body: JSON.stringify({ checkId: r.checkId, questionId: "q1" }) }), {
      params: Promise.resolve({ id: catId }),
    });
    expect(await res.json()).toMatchObject({ crossedOut: 1, reopened: [citedSlot], href: "/step/c1" });
    expect(repo.getSlotProgress(db, catId, "c1").find((s) => s.slotId === citedSlot)?.status).toBe("open");
    expect(repo.getStepProgress(db, catId, "c1")?.status).toBe("passed");
  });
});
