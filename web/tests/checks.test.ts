/** The M2 done-check as an integration test (mock mode): teach wrong, fail, see the sentence, reteach, pass, unlock. */
import { beforeEach, describe, expect, it } from "vitest";
import { teach } from "@/server/ai/teach";
import { runStepCheck, stepQuestions } from "@/server/checks";
import { getCheckView } from "@/server/checkView";
import { getDemoTopic, getSteps, localize } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { openStep, reopenEmptySlots } from "@/server/dialogueState";

const topic = getDemoTopic();
const steps = getSteps(topic);
const WRONG = "Rastlina berie jedlo z hliny cez korene.";
const RIGHT = "Nie, cukor si vyrobí sama, hmota je hlavne z oxidu uhličitého zo vzduchu a z vody.";
let db: Db;
let catId: string;

const teachC1 = (text: string) => teach(db, { catId, conceptId: "c1", text, pasted: false });
const status = (c: string) => repo.getStepProgress(db, catId, c)?.status;

beforeEach(() => {
  db = resetDbForTests();
  catId = repo.createCat(db, "Mica", steps.map((s) => s.id)).id;
  openStep(db, catId, "c1");
});

describe("quick check", () => {
  it("uses only the questions of that step", () => {
    expect(stepQuestions(topic, "c1", "older").map((q) => q.id)).toEqual(["q1"]);
    expect(stepQuestions(topic, "c4", "older").map((q) => q.id)).toEqual(["q5"]);
    expect(stepQuestions(topic, "c4", "advanced").map((q) => q.id)).toEqual(["q4", "q5"]);
  });

  it("a locked step cannot be checked", async () => {
    expect(await runStepCheck(db, catId, "c2")).toEqual({ ok: false, error: "locked" });
  });

  it("with nothing taught, the step fails with an unknown answer", async () => {
    const r = await runStepCheck(db, catId, "c1");
    if (!r.ok) throw new Error("expected ok");
    const view = getCheckView(db, r.checkId)!;
    expect(view.rows[0]).toMatchObject({ status: "unknown", chosen: null, conceptName: localize(steps[0].name) });
    expect(status("c1")).toBe("current");
  });

  it("teach wrong -> fail on the oak question -> see the sentence -> reteach -> pass -> step 2 unlocks", async () => {
    await teachC1(WRONG);
    const first = await runStepCheck(db, catId, "c1");
    if (!first.ok) throw new Error("expected ok");
    expect(first).toMatchObject({ passed: false, score: 0, total: 1 });

    const stored = repo.getCheck(db, first.checkId)!;
    expect(stored.answers[0]).toMatchObject({ questionId: "q1", choice: "A", correct: false, misconceptionId: "pm1" });

    const view = getCheckView(db, first.checkId)!;
    const row = view.rows[0];
    expect(row.status).toBe("wrong");
    expect(row.cited.map((c) => c.sourceText)).toEqual([WRONG]); // "Toto mám od teba: '...'"
    // The sheet never carries the correct answer of a missed question.
    expect(JSON.stringify(view)).not.toContain(localize(topic.gym.questions[0].options[1].text));

    // "Nauč ma to znova": the cited note is crossed out (kept, inactive).
    expect(repo.deactivateEntries(db, catId, stored.answers[0].citedEntryIds)).toBe(1);
    expect(repo.listEntries(db, catId).map((e) => e.active)).toEqual([false]);
    // Its question reopens, so the cat asks it again.
    expect(reopenEmptySlots(db, catId, "c1")).toEqual(["c1a"]);
    expect(repo.getSlotProgress(db, catId, "c1")[0].status).toBe("open");

    await teachC1(RIGHT);
    const second = await runStepCheck(db, catId, "c1");
    if (!second.ok) throw new Error("expected ok");
    expect(second).toMatchObject({ passed: true, score: 1, total: 1 });
    expect(status("c1")).toBe("passed");
    expect(status("c2")).toBe("current");
    expect(repo.getSlotProgress(db, catId, "c2").map((r) => r.status)).toEqual(["open", "open"]);
    expect(status("c3")).toBe("locked");
    expect(repo.getStepProgress(db, catId, "c1")?.passedAt).toBeTruthy();
    expect(getCheckView(db, second.checkId)!.nextHref).toBe("/step/c2");
  });

  it("passing again keeps the first passed_at and does not unlock further", async () => {
    await teachC1(RIGHT);
    await runStepCheck(db, catId, "c1");
    const firstPassedAt = repo.getStepProgress(db, catId, "c1")?.passedAt;
    await runStepCheck(db, catId, "c1");
    expect(repo.getStepProgress(db, catId, "c1")?.passedAt).toBe(firstPassedAt);
    expect(status("c3")).toBe("locked");
  });
});
