import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/server/ai/client";
import { MAX_TEACH_CHARS, skip, teach, validateTeach, type TeachReply } from "@/server/ai/teach";
import { getCatLines } from "@/server/content/catLines";
import { getDemoTopic, getSteps } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { openStep } from "@/server/dialogueState";
import { getStepView } from "@/server/stepView";

let db: Db;
let catId: string;
const steps = getSteps(getDemoTopic());
const WRONG = "Rastlina berie jedlo z hliny cez korene.";
const lines = getCatLines();

beforeEach(() => {
  db = resetDbForTests();
  catId = repo.createCat(db, "Mica", steps.map((s) => s.id)).id;
  openStep(db, catId, "c1");
});
afterEach(() => vi.restoreAllMocks());

const say = (text: string, conceptId = "c1", pasted = false) => teach(db, { catId, conceptId, text, pasted });
async function ok(text: string): Promise<TeachReply> {
  const r = await say(text);
  if (!r.ok) throw new Error(`refused: ${r.refusal}`);
  return r;
}
const statuses = () => repo.getSlotProgress(db, catId, "c1").map((s) => s.status);
const stored = () => ({ messages: repo.countMessages(db, catId), entries: repo.listEntries(db, catId).length });

describe("teach: refusals store nothing and never call the LLM", () => {
  it("more than 300 characters: the dizzy line", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    const res = await say("a".repeat(MAX_TEACH_CHARS + 1));
    expect(res).toMatchObject({ ok: false, refusal: "tooLong" });
    expect(lines.pools.refusedPaste).toContain(res.ok ? "" : res.line);
    expect(stored()).toEqual({ messages: 0, entries: 0 });
    expect(spy).not.toHaveBeenCalled();
  });

  it("exactly 300 characters is accepted", () => {
    expect(validateTeach("a".repeat(MAX_TEACH_CHARS), false, "current")).toBeNull();
  });

  it("a paste: the dizzy line", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    expect(await say(WRONG, "c1", true)).toMatchObject({ ok: false, refusal: "pasted" });
    expect(stored()).toEqual({ messages: 0, entries: 0 });
    expect(spy).not.toHaveBeenCalled();
  });

  it("empty and locked", async () => {
    expect((await say("   ")).ok).toBe(false);
    expect(await say(WRONG, "c2")).toMatchObject({ ok: false, refusal: "locked" });
    expect(stored()).toEqual({ messages: 0, entries: 0 });
  });
});

describe("teach: stored data", () => {
  it("opening bubble, raw message unchanged, a note with slot_id and source_message_id, the cat reply", async () => {
    const raw = "  nooo rastlina berie jedlo z hliny cez korene 🌱 ";
    const res = await ok(raw);
    expect(res.kind).toBe("claim");
    expect(res.notes).toEqual([{ id: expect.any(String), slotId: "c1a", text: WRONG, sourceMessageId: res.studentMessage!.id }]);

    expect(repo.getMessage(db, res.studentMessage!.id)).toMatchObject({ text: raw.trim(), slotId: "c1a", kind: "claim" });
    const [entry] = repo.listEntries(db, catId);
    expect(entry).toMatchObject({ slotId: "c1a", sourceMessageId: res.studentMessage!.id, sourceText: raw.trim(), conceptId: "c1" });

    const msgs = repo.listStepMessages(db, catId, "c1");
    expect(msgs.map((m) => m.role)).toEqual(["cat", "student", "cat"]);
    expect(msgs[0].text).toBe("Je rastlina hlinu?");
    expect(msgs[2].text).toBe(res.lines.join(" "));
  });

  it("the reply has the spec shape", async () => {
    const res = await ok(WRONG);
    expect(Object.keys(res).sort()).toEqual(["actions", "expression", "kind", "lines", "notes", "ok", "retracted", "slots", "studentMessage"]);
    expect(res.slots).toEqual([
      { id: "c1a", status: "probing" },
      { id: "c1b", status: "open" },
      { id: "c1c", status: "open" },
    ]);
  });

  it("a younger cat only gets the younger slots", async () => {
    const young = repo.createCat(db, "Bobo", steps.map((s) => s.id), "younger").id;
    openStep(db, young, "c1");
    expect(repo.getSlotProgress(db, young, "c1").map((s) => s.slotId)).toEqual(["c1a", "c1b"]);
    expect(getStepView(db, young, "c1")!.opening).toBe("Papá rastlina hlinu z kvetináča?");
  });

  it("a failed classifier is lost: no notes, no state change, the text goes back into the input", async () => {
    vi.spyOn(llm, "chatJson").mockRejectedValue(new Error("LLM call failed"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const before = statuses();
    const res = await ok(WRONG);
    expect(res).toMatchObject({ kind: "lost", notes: [], expression: "thinking", actions: ["refill"] });
    expect(lines.pools.lost).toContain(res.lines[0]);
    expect(lines.pools.incomplete).not.toContain(res.lines[0]);
    expect(statuses()).toEqual(before);
    expect(repo.getMessage(db, res.studentMessage!.id)?.kind).toBe("lost");
  });

  it("a claim the step already has is a repeat", async () => {
    await ok("Rastlina neje hlinu, vyrába si jedlo sama zo svetla.");
    const res = await ok("Rastlina neje hlinu, vyrába si jedlo sama zo svetla.");
    expect(res).toMatchObject({ kind: "repeat", notes: [], expression: "gotit" });
    expect(lines.pools.repeat).toContain(res.lines[0]);
  });

  it("the classifier never sees the source, descriptions, exam questions or keys", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    await ok(WRONG);
    const req = spy.mock.calls[0][0];
    const prompt = req.system + req.user;
    expect(req.kind).toBe("classify");
    for (const c of steps) for (const secret of [c.source.sk!, c.description.sk!]) expect(prompt).not.toContain(secret);
    for (const q of getDemoTopic().gym.questions) expect(prompt).not.toContain(q.text.sk!);
  });
});

describe("teach: the done-check conversation (mock)", () => {
  it("claim → probe → answered → guess → dontKnow twice → skip offer → retraction reopens → ready", async () => {
    const a = await ok("ano, je hlinu cez korene");
    expect(lines.probes.why).toContain(a.lines[1]);
    expect(statuses()).toEqual(["probing", "open", "open"]);

    const b = await ok("lebo z nej rastie");
    expect(b.notes[0].slotId).toBe("c1a");
    expect(b.lines[1]).toBe("Tak odkiaľ berie jedlo?");
    expect(statuses()).toEqual(["answered", "open", "open"]);

    const c = await ok("korene?");
    expect(c).toMatchObject({ kind: "guess", notes: [] });

    const d1 = await ok("neviem");
    expect(d1.actions).toEqual(["pulseRemind"]);
    const d2 = await ok("neviem");
    expect(d2.actions).toEqual(["offerSkip"]);

    const e = await ok("z hliny");
    expect(e.notes[0].slotId).toBe("c1b");
    expect(lines.probes.how).toContain(e.lines[1]);
    const f = await ok("nasava ju korenmi");
    expect(f.lines[1]).toBe("Z čoho je väčšina hmoty rastliny?");

    // Retract both c1a notes: the slot reopens because nothing replaced them.
    const c1aNotes = repo.listActiveStepEntries(db, catId, "c1").filter((n) => n.slotId === "c1a");
    vi.spyOn(llm, "chatJson").mockResolvedValueOnce({ kind: "retraction", notes: [], retracts: ["n1", "n2"] });
    const g = await ok("nie, to som povedal zle");
    expect(g.retracted.sort()).toEqual(c1aNotes.map((n) => n.id).sort());
    expect(statuses()).toEqual(["open", "answered", "open"]);
    expect(g.lines[1]).toBe("Je rastlina hlinu?");
    expect(repo.listEntries(db, catId).filter((n) => !n.active)).toHaveLength(2);

    await ok("rastlina hlinu neje");
    expect(statuses()).toEqual(["probing", "answered", "open"]);
    await ok("neviem"); // the probe is optional
    expect(statuses()).toEqual(["answered", "answered", "open"]);
    const last = await ok("zo vzduchu a z vody");
    expect(last.actions).toContain("ready");
    expect(lines.pools.ready).toContain(last.lines[1]);
    expect(getStepView(db, catId, "c1")!.ready).toBe(true);
  });

  it("skip: the current slot is skipped and the next question asked", async () => {
    const r = skip(db, catId, "c1");
    if (!r.ok) throw new Error("expected ok");
    expect(r.lines[1]).toBe("Tak odkiaľ berie jedlo?");
    expect(statuses()).toEqual(["skipped", "open", "open"]);
    expect(skip(db, catId, "c2").ok).toBe(false);
  });
});

describe("step view", () => {
  it("an untouched step shows the current slot question as the first bubble", () => {
    const view = getStepView(db, catId, "c1")!;
    expect(view.chat).toEqual([{ kind: "cat", id: "opening", text: "Je rastlina hlinu?" }]);
    expect(view.slots.map((s) => s.status)).toEqual(["open", "open", "open"]);
    expect(view.ready).toBe(false);
  });
});

describe("line seed (TASK5 part 3)", () => {
  it("a new cat with the same name says the same lines, so the classifier prompt is the same and replay hits", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    const other = repo.createCat(db, " mica ", steps.map((s) => s.id)).id;
    openStep(db, other, "c1");
    const a = await teach(db, { catId, conceptId: "c1", text: "nevim", pasted: false });
    const b = await teach(db, { catId: other, conceptId: "c1", text: "nevim", pasted: false });
    const c = await teach(db, { catId, conceptId: "c1", text: "Rastlina neje hlinu, vyrába si jedlo sama.", pasted: false });
    const d = await teach(db, { catId: other, conceptId: "c1", text: "Rastlina neje hlinu, vyrába si jedlo sama.", pasted: false });
    expect(a.ok && b.ok && a.lines).toEqual(b.ok && b.lines);
    expect(c.ok && c.lines).toEqual(d.ok && d.lines);
    const users = spy.mock.calls.map((call) => call[0].user);
    expect(users[2]).toBe(users[3]);
  });
});
