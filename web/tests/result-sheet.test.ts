/** TASK5 part 4: unknown rows name the slot nobody answered; "Nauč ma to" reopens skipped slots. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as reteach } from "@/app/api/cats/[id]/reteach/route";
import { skip } from "@/server/ai/teach";
import { runStepCheck } from "@/server/checks";
import { getCheckView } from "@/server/checkView";
import { askFor } from "@/server/content/levels";
import { getDemoTopic, getStep, localize } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { injectAnswer, newCat } from "@/server/debug/actions";
import { reopenEmptySlots } from "@/server/dialogueState";

const topic = getDemoTopic();
const c1 = getStep(topic, "c1")!;
const ask = (slotId: string, level: "younger" | "older" | "advanced" = "older") => localize(askFor(c1.slots.find((s) => s.id === slotId)!, level));
let db: Db;
let catId: string;
const slot = (id: string) => repo.getSlotProgress(db, catId, "c1").find((s) => s.slotId === id)?.status;

beforeEach(() => {
  db = resetDbForTests();
  catId = newCat(db, "Mica", "older").id;
});
afterEach(() => vi.restoreAllMocks());

describe("unknown rows", () => {
  it("show the question of the slot nobody answered, in the cat's level wording", async () => {
    injectAnswer(db, catId, "c1", "c1a", "correct");
    skip(db, catId, "c1"); // c1b skipped
    injectAnswer(db, catId, "c1", "c1c", "correct");
    const r = await runStepCheck(db, catId, "c1");
    if (!r.ok) throw new Error("expected ok");
    const row = getCheckView(db, r.checkId)!.rows.find((x) => x.questionId === "k1b")!;
    expect(row).toMatchObject({ status: "unknown", unknownAsk: ask("c1b") });
    // Only unknown rows carry it.
    expect(getCheckView(db, r.checkId)!.rows.filter((x) => x.status !== "unknown").every((x) => x.unknownAsk === null)).toBe(true);
  });

  it("an exam-style question with several slots names the first open or skipped one", async () => {
    const q = topic.gym.questions.find((x) => (x.slots?.length ?? 0) > 1 && x.concept === "c1");
    if (!q) return; // the content has no multi-slot c1 exam question
    injectAnswer(db, catId, "c1", q.slots![0], "correct");
    const id = repo.insertCheck(db, {
      catId, kind: "exam", conceptId: null, score: 0, total: 1, passed: false,
      answers: [{ questionId: q.id, choice: null, unknown: true, correct: false, misconceptionId: null, citedEntryIds: [], line: "x" }],
    });
    expect(getCheckView(db, id)!.rows[0].unknownAsk).toBe(ask(q.slots![1]));
  });
});

describe("Nauč ma to (reteach on an unknown row)", () => {
  it("reopenEmptySlots reopens a skipped slot that has no active note", () => {
    skip(db, catId, "c1");
    expect(slot("c1a")).toBe("skipped");
    expect(reopenEmptySlots(db, catId, "c1")).toEqual(["c1a"]);
    expect(slot("c1a")).toBe("open");
  });

  it("a skipped slot that still has an active note stays skipped", () => {
    skip(db, catId, "c1");
    const msg = repo.insertMessage(db, catId, "c1", "student", "x");
    repo.insertEntries(db, catId, "c1", msg.id, [{ text: "Rastlina neje hlinu.", slotId: "c1a" }]);
    expect(reopenEmptySlots(db, catId, "c1")).toEqual([]);
    expect(slot("c1a")).toBe("skipped");
  });

  it("the reteach route reopens the skipped slot and the cat asks it again", async () => {
    injectAnswer(db, catId, "c1", "c1a", "correct");
    skip(db, catId, "c1");
    injectAnswer(db, catId, "c1", "c1c", "correct");
    const r = await runStepCheck(db, catId, "c1");
    if (!r.ok) throw new Error("expected ok");
    const res = await reteach(
      new Request("http://x", { method: "POST", body: JSON.stringify({ checkId: r.checkId, questionId: "k1b" }) }),
      { params: Promise.resolve({ id: catId }) },
    );
    expect(await res.json()).toMatchObject({ crossedOut: 0, reopened: ["c1b"], href: "/step/c1" });
    expect(slot("c1b")).toBe("open");
  });
});

describe("Vďaka tebe (TASK5 part 6)", () => {
  it("a correct row carries the raw message of the most recent cited note; other rows none", async () => {
    injectAnswer(db, catId, "c1", "c1a", "correct");
    injectAnswer(db, catId, "c1", "c1b", "correct");
    const r = await runStepCheck(db, catId, "c1");
    if (!r.ok) throw new Error("expected ok");
    for (const row of getCheckView(db, r.checkId)!.rows) {
      if (row.status === "correct") expect(row.thanks).toBeTruthy();
      else expect(row.thanks).toBeNull();
    }
  });
});
