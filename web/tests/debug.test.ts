/** TASK4 debug menu: the 404 gate, jumps, inject, step reset, switches and the call log. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/debug/[action]/route";
import { clearCallLog, lastCalls } from "@/server/ai/callLog";
import { teach } from "@/server/ai/teach";
import { slotsFor } from "@/server/content/levels";
import { getDemoTopic, getSteps } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { goToExam, goToStep, injectAnswer, newCat, resetEverything, resetStep, setLevel } from "@/server/debug/actions";
import { getSwitches, resetSwitches, setSwitches } from "@/server/debug/switches";
import { getStepView } from "@/server/stepView";

const steps = getSteps(getDemoTopic());
let db: Db;
let catId: string;

beforeEach(() => {
  db = resetDbForTests();
  catId = newCat(db, "Mica", "older").id;
  resetSwitches();
  clearCallLog();
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetSwitches();
});

const statuses = (id = catId) => steps.map((s) => repo.getStepProgress(db, id, s.id)?.status);
const ctx = (action: string) => ({ params: Promise.resolve({ action }) });

describe("debug routes", () => {
  it("return 404 when DEBUG_TOOLS is not set", async () => {
    vi.stubEnv("DEBUG_TOOLS", "");
    for (const action of ["state", "calls"]) expect((await GET(new Request("http://x/api/debug/" + action), ctx(action))).status).toBe(404);
    for (const action of ["reset-all", "new-cat", "goto-step", "inject", "switches"]) {
      const res = await POST(new Request("http://x/api/debug/" + action, { method: "POST", body: "{}" }), ctx(action));
      expect(res.status).toBe(404);
    }
    expect(repo.getCat(db, catId)).toBeDefined();
  });

  it("switches read as defaults while DEBUG_TOOLS is off", () => {
    vi.stubEnv("DEBUG_TOOLS", "1");
    setSwitches({ allowPaste: true, showKeys: true });
    expect(getSwitches().allowPaste).toBe(true);
    vi.stubEnv("DEBUG_TOOLS", "");
    expect(getSwitches()).toMatchObject({ allowPaste: false, showKeys: false, llmMode: null });
  });
});

describe("go to step N", () => {
  it("leaves exactly one current step, earlier passed, later locked", () => {
    expect(goToStep(db, catId, 3, "none")).toBe(true);
    expect(statuses()).toEqual(["passed", "passed", "current", "locked", "locked", "locked"]);
    goToStep(db, catId, 1, "none");
    expect(statuses()).toEqual(["current", "locked", "locked", "locked", "locked", "locked"]);
    expect(statuses().filter((s) => s === "current")).toHaveLength(1);
  });

  it("fill correct injects a note for every slot of the earlier steps; step N has fresh open slots", () => {
    goToStep(db, catId, 3, "correct");
    for (const step of steps.slice(0, 2)) {
      const notes = repo.listActiveStepEntries(db, catId, step.id);
      expect(notes.map((n) => n.slotId)).toEqual(slotsFor(step, "older").map((s) => s.id));
      expect(repo.getSlotProgress(db, catId, step.id).every((s) => s.status === "answered")).toBe(true);
    }
    expect(repo.getSlotProgress(db, catId, "c3").map((s) => s.status)).toEqual(slotsFor(steps[2], "older").map(() => "open"));
    expect(repo.listActiveStepEntries(db, catId, "c3")).toHaveLength(0);
  });

  it("go to final exam passes every step; rejects a bad N", () => {
    expect(goToExam(db, catId, "wrong")).toBe(true);
    expect(statuses().every((s) => s === "passed")).toBe(true);
    expect(repo.listEntries(db, catId).length).toBeGreaterThan(10);
    expect(goToStep(db, catId, 0, "none")).toBe(false);
    expect(goToStep(db, catId, steps.length + 2, "none")).toBe(false);
  });

  it("jumping twice does not duplicate notes", () => {
    goToStep(db, catId, 3, "correct");
    goToStep(db, catId, 3, "wrong");
    expect(repo.listActiveStepEntries(db, catId, "c1")).toHaveLength(slotsFor(steps[0], "older").length);
  });
});

describe("inject", () => {
  it("creates a note whose source_message_id points to an existing debug message", () => {
    const entry = injectAnswer(db, catId, "c1", "c1a", "wrong")!;
    const msg = repo.getMessage(db, entry.sourceMessageId)!;
    expect(msg).toMatchObject({ role: "student", kind: "debug", slotId: "c1a", text: "áno, rastlina je hlinu cez korene" });
    expect(entry.slotId).toBe("c1a");
    expect(repo.getSlotProgress(db, catId, "c1").find((s) => s.slotId === "c1a")?.status).toBe("answered");
    // The chat reads in order: the opening question, then the injected message.
    expect(getStepView(db, catId, "c1")!.chat[0]).toMatchObject({ kind: "cat" });
  });

  it("refuses a slot of another step", () => {
    expect(injectAnswer(db, catId, "c1", "c2a", "correct")).toBeUndefined();
  });
});

describe("reset", () => {
  it("reset this step removes only this step's data for this cat", async () => {
    const other = newCat(db, "Bubu", "older").id;
    goToStep(db, catId, 3, "correct");
    goToStep(db, other, 3, "correct");
    await teach(db, { catId, conceptId: "c3", text: "Svetlo dáva rastline energiu.", pasted: false });
    repo.markSourceSeen(db, catId, "c3");
    const before = { c1: repo.listActiveStepEntries(db, catId, "c1").length, other: repo.listEntries(db, other).length };

    resetStep(db, catId, "c3");
    expect(repo.listStepMessages(db, catId, "c3")).toHaveLength(0);
    expect(repo.listActiveStepEntries(db, catId, "c3")).toHaveLength(0);
    expect(repo.getSlotProgress(db, catId, "c3").every((s) => s.status === "open")).toBe(true);
    expect(repo.getStepProgress(db, catId, "c3")?.sourceSeen).toBe(false);
    expect(repo.listActiveStepEntries(db, catId, "c1")).toHaveLength(before.c1);
    expect(repo.listEntries(db, other)).toHaveLength(before.other);
    expect(repo.getStepProgress(db, catId, "c3")?.status).toBe("current");
  });

  it("reset everything deletes all cats", () => {
    goToExam(db, catId, "correct");
    expect(resetEverything(db)).toBe(1);
    expect(repo.getCat(db, catId)).toBeUndefined();
    expect(db.prepare("SELECT COUNT(*) AS n FROM notebook_entries").get()).toEqual({ n: 0 });
  });
});

describe("level and switches", () => {
  it("level switch rebuilds the current step's slots", () => {
    setLevel(db, catId, "younger");
    expect(repo.getCat(db, catId)?.level).toBe("younger");
    expect(repo.getSlotProgress(db, catId, "c1").map((s) => s.slotId)).toEqual(slotsFor(steps[0], "younger").map((s) => s.id));
  });

  it("allow paste lets a pasted message through; the length limit stays", async () => {
    vi.stubEnv("DEBUG_TOOLS", "1");
    expect((await teach(db, { catId, conceptId: "c1", text: "Rastlina neje hlinu.", pasted: true })).ok).toBe(false);
    setSwitches({ allowPaste: true });
    expect((await teach(db, { catId, conceptId: "c1", text: "Rastlina neje hlinu.", pasted: true })).ok).toBe(true);
    expect(await teach(db, { catId, conceptId: "c1", text: "a".repeat(301), pasted: true })).toMatchObject({ ok: false, refusal: "tooLong" });
  });

  it("skip reading marks the sheet as seen in the step view", () => {
    vi.stubEnv("DEBUG_TOOLS", "1");
    expect(getStepView(db, catId, "c1")!.sourceSeen).toBe(false);
    setSwitches({ skipReading: true });
    expect(getStepView(db, catId, "c1")!.sourceSeen).toBe(true);
  });
});

describe("last AI calls", () => {
  it("records the classify call for this cat with its output", async () => {
    await teach(db, { catId, conceptId: "c1", text: "Rastlina neje hlinu.", pasted: false });
    const [call] = lastCalls(catId);
    expect(call).toMatchObject({ kind: "classify", source: "mock", ok: true, catId });
    expect((call.output as { kind: string }).kind).toBe("claim");
    expect(lastCalls("someone-else")).toHaveLength(0);
  });
});
