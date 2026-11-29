import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/server/ai/client";
import { TEACH_SYSTEM, buildTeachUser } from "@/server/ai/prompts";
import { MAX_TEACH_CHARS, teach, validateTeach } from "@/server/ai/teach";
import { getDemoTopic, getSteps, localize } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { t } from "@/lib/i18n";

let db: Db;
let catId: string;
const steps = getSteps(getDemoTopic());
const goal = localize(steps[0].goal);
const WRONG = "Rastlina berie jedlo z hliny cez korene.";

beforeEach(() => {
  db = resetDbForTests();
  catId = repo.createCat(db, "Mica", steps.map((s) => s.id)).id;
});
afterEach(() => vi.restoreAllMocks());

function stored() {
  return { messages: repo.countMessages(db, catId), entries: repo.listEntries(db, catId).length };
}

describe("teach: refusals store nothing", () => {
  it("refuses more than 300 characters with the dizzy line", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    const res = await teach(db, { catId, conceptId: "c1", goal, text: "a".repeat(MAX_TEACH_CHARS + 1), pasted: false });
    expect(res).toEqual({ ok: false, refusal: "tooLong", line: t().dizzy });
    expect(stored()).toEqual({ messages: 0, entries: 0 });
    expect(spy).not.toHaveBeenCalled();
  });

  it("accepts exactly 300 characters", () => {
    expect(validateTeach("a".repeat(MAX_TEACH_CHARS), false, "current")).toBeNull();
  });

  it("refuses a paste with the dizzy line", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    const res = await teach(db, { catId, conceptId: "c1", goal, text: WRONG, pasted: true });
    expect(res).toEqual({ ok: false, refusal: "pasted", line: t().dizzy });
    expect(stored()).toEqual({ messages: 0, entries: 0 });
    expect(spy).not.toHaveBeenCalled();
  });

  it("refuses an empty message", async () => {
    const res = await teach(db, { catId, conceptId: "c1", goal, text: "   ", pasted: false });
    expect(res.ok).toBe(false);
    expect(stored()).toEqual({ messages: 0, entries: 0 });
  });

  it("refuses teaching on a locked step", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    const res = await teach(db, { catId, conceptId: "c2", goal, text: WRONG, pasted: false });
    expect(res.ok === false && res.refusal).toBe("locked");
    expect(stored()).toEqual({ messages: 0, entries: 0 });
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("teach: accepted message", () => {
  it("stores the message, a faithful note with source_message_id and concept_id, and the cat reply", async () => {
    const res = await teach(db, { catId, conceptId: "c1", goal, text: WRONG, pasted: false });
    if (!res.ok) throw new Error("expected ok");
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0].text).toBe(WRONG); // the wrong claim is kept, not corrected
    expect(res.mood).toBe("gotIt");
    expect(res.followUp.length).toBeGreaterThan(0);
    expect(res.activeEntries).toBe(1);

    const [entry] = repo.listEntries(db, catId);
    expect(entry.sourceMessageId).toBe(res.studentMessage.id);
    expect(entry.conceptId).toBe("c1");
    expect(entry.sourceText).toBe(WRONG);

    const msgs = repo.listStepMessages(db, catId, "c1");
    expect(msgs.map((m) => m.role)).toEqual(["student", "cat"]);
    expect(msgs[1].text).toBe(res.followUp);
  });

  it("the prompt gets the goal and the student's words, never the source, description or answers", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    await teach(db, { catId, conceptId: "c1", goal, text: WRONG, pasted: false });
    const req = spy.mock.calls[0][0];
    const prompt = req.system + req.user;
    expect(req.user).toContain(goal);
    expect(req.user).toContain(WRONG);
    const topic = getDemoTopic();
    const c1 = steps[0];
    for (const secret of [c1.source.sk!, c1.source.en, c1.description.sk!, c1.description.en]) expect(prompt).not.toContain(secret);
    for (const q of topic.gym.questions) expect(prompt).not.toContain(q.text.sk!);
  });

  it("an invalid LLM reply falls back to no notes and still stores the cat reply", async () => {
    vi.spyOn(llm, "chatJson").mockRejectedValue(new Error("LLM returned invalid JSON twice"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await teach(db, { catId, conceptId: "c1", goal, text: WRONG, pasted: false });
    if (!res.ok) throw new Error("expected ok");
    expect(res.entries).toEqual([]);
    expect(res.followUp).toBe(t().fallbackFollowUp);
    expect(stored()).toEqual({ messages: 2, entries: 0 });
  });

  it("follow-ups rotate across turns, also past the history window", async () => {
    const followUps: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const r = await teach(db, { catId, conceptId: "c1", goal, text: `Rastlina má korene číslo ${i}.`, pasted: false });
      if (!r.ok) throw new Error("expected ok");
      followUps.push(r.followUp);
    }
    for (let i = 1; i < followUps.length; i++) expect(followUps[i]).not.toBe(followUps[i - 1]);
  });
});

describe("teach: clean notes, raw message", () => {
  it("stores the raw message unchanged (only trimmed) and a cleaned note", async () => {
    const raw = "  nooo rastlina je hlinu cez korene 🌱 ";
    const res = await teach(db, { catId, conceptId: "c1", goal, text: raw, pasted: false });
    if (!res.ok) throw new Error("expected ok");
    expect(repo.getMessage(db, res.studentMessage.id)?.text).toBe(raw.trim());
    expect(res.entries.map((e) => e.text)).toEqual(["Rastlina je hlinu cez korene."]);
    expect(repo.listEntries(db, catId)[0].sourceText).toBe(raw.trim());
  });

  it("'neviem' stores the message, writes no note and points to the reading", async () => {
    const res = await teach(db, { catId, conceptId: "c1", goal, text: "neviem", pasted: false });
    if (!res.ok) throw new Error("expected ok");
    expect(res.entries).toEqual([]);
    expect(res.pointToReading).toBe(true);
    expect(res.followUp).toBe(t().dontKnowFollowUp);
    expect(stored()).toEqual({ messages: 2, entries: 0 });
  });

  it("'lebo..' writes no note and does not point to the reading", async () => {
    const res = await teach(db, { catId, conceptId: "c1", goal, text: "lebo..", pasted: false });
    if (!res.ok) throw new Error("expected ok");
    expect(res.entries).toEqual([]);
    expect(res.pointToReading).toBe(false);
  });

  it("the same claim taught twice is written once", async () => {
    await teach(db, { catId, conceptId: "c1", goal, text: WRONG, pasted: false });
    const again = await teach(db, { catId, conceptId: "c1", goal, text: "rastlina berie jedlo z hliny cez korene", pasted: false });
    if (!again.ok) throw new Error("expected ok");
    expect(again.entries).toEqual([]);
    expect(repo.countActiveEntries(db, catId, "c1")).toBe(1);
  });

  it("live 'neviem' is forced to the pointer line even if the model answers differently", async () => {
    vi.spyOn(llm, "chatJson").mockResolvedValue({ understood: [], followUp: "Prečo?", mood: "curious" });
    const res = await teach(db, { catId, conceptId: "c1", goal, text: "netuším", pasted: false });
    if (!res.ok) throw new Error("expected ok");
    expect(res.followUp).toBe(t().dontKnowFollowUp);
    expect(res.pointToReading).toBe(true);
  });

  it("model notes go through the code limits", async () => {
    vi.spyOn(llm, "chatJson").mockResolvedValue({
      understood: ["listy berú oxid uhličitý", "ok", "Korene berú vodu", "Rastlina rastie", "Svetlo je energia"],
      followUp: "A ako?",
      mood: "gotIt",
    });
    const res = await teach(db, { catId, conceptId: "c1", goal, text: "listy berú oxid a korene vodu", pasted: false });
    if (!res.ok) throw new Error("expected ok");
    expect(res.entries.map((e) => e.text)).toEqual(["Listy berú oxid uhličitý.", "Korene berú vodu.", "Rastlina rastie."]);
  });
});

describe("teach prompt", () => {
  it("has the cleaning rules and the few-shot examples", () => {
    expect(TEACH_SYSTEM).toMatch(/Keep the meaning exactly/);
    expect(TEACH_SYSTEM).toContain("Rastlina sa živí oxidom uhličitým, nie zeminou.");
    expect(TEACH_SYSTEM).toContain("Ani ja nie. Pozri si Pripomeň mi a potom mi to povedz.");
  });

  it("keeps the follow-up on the step goal", () => {
    expect(TEACH_SYSTEM).toContain("Your follow-up question must help the student answer YOUR step question (the goal).");
    expect(TEACH_SYSTEM).toContain('"followUp": "A tú hlinu teda je, alebo nie?"');
  });

  it("includes up to the given history and the new message", () => {
    const user = buildTeachUser("Otázka?", [{ role: "student", text: "ahoj" }, { role: "cat", text: "Prečo?" }], "nová");
    expect(user).toMatch(/Student: ahoj\nCat: Prečo\?/);
    expect(user).toMatch(/New student message: nová$/);
    expect(TEACH_SYSTEM).toMatch(/Never correct the student/);
  });
});
