import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerQuestion, mockAnswer, questionSlotIds, slotNotes } from "@/server/ai/answer";
import { llm } from "@/server/ai/client";
import { ANSWER_SYSTEM } from "@/server/ai/prompts";
import { getDemoTopic, getSteps, localize } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { t } from "@/lib/i18n";

const topic = getDemoTopic();
const q1 = topic.gym.questions.find((q) => q.id === "q1")!;
let db: Db;
let catId: string;

function addNote(conceptId: string, slotId: string, text: string): string {
  const msg = repo.insertMessage(db, catId, conceptId, "student", text);
  return repo.insertEntries(db, catId, conceptId, msg.id, [{ text, slotId }])[0].id;
}

beforeEach(() => {
  db = resetDbForTests();
  catId = repo.createCat(db, "Mica", getSteps(topic).map((s) => s.id)).id;
});
afterEach(() => vi.restoreAllMocks());

describe("slot gate", () => {
  it("an empty notebook gives unknown and never calls the LLM", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    const r = await answerQuestion(db, catId, q1, "older");
    expect(r).toMatchObject({ unknown: true, choice: null, retrieved: 0, line: t().unknownLine });
    expect(spy).not.toHaveBeenCalled();
  });

  it("notes under other slots never reach the question, and the LLM is not called", async () => {
    // A note that talks about soil and roots, but filed under a step-2 slot: it does not answer q1.
    addNote("c2", "c2b", "Rastlina berie jedlo z hliny cez korene.");
    const spy = vi.spyOn(llm, "chatJson");
    const r = await answerQuestion(db, catId, q1, "older");
    expect(r).toMatchObject({ unknown: true, retrieved: 0 });
    expect(spy).not.toHaveBeenCalled();
  });

  it("inactive notes are never used", async () => {
    const id = addNote("c1", "c1a", "Rastlina je hlinu.");
    expect(slotNotes(db, catId, q1, "older").map((n) => n.entryId)).toEqual([id]);
    repo.deactivateEntries(db, catId, [id]);
    expect(slotNotes(db, catId, q1, "older")).toEqual([]);
  });

  it("most recent first, at most 6, aliases n1..n6", () => {
    for (let i = 0; i < 8; i++) addNote("c1", i % 2 ? "c1a" : "c1b", `Poznámka číslo ${i}.`);
    const notes = slotNotes(db, catId, q1, "older");
    expect(notes.map((n) => n.text)).toEqual([7, 6, 5, 4, 3, 2].map((i) => `Poznámka číslo ${i}.`));
    expect(notes.map((n) => n.alias)).toEqual(["n1", "n2", "n3", "n4", "n5", "n6"]);
  });

  it("only slots that exist at the cat's level count", () => {
    expect(questionSlotIds(q1, "older")).toEqual(["c1a", "c1b", "c1c"]);
    expect(questionSlotIds(q1, "younger")).toEqual(["c1a", "c1b"]);
    addNote("c1", "c1c", "Hmota je zo vzduchu.");
    expect(slotNotes(db, catId, q1, "younger")).toEqual([]);
    expect(slotNotes(db, catId, q1, "older")).toHaveLength(1);
  });

  it("answering never embeds", async () => {
    addNote("c1", "c1a", "Rastlina je hlinu.");
    const spy = vi.spyOn(llm, "embed");
    await answerQuestion(db, catId, q1, "older");
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("citation validation", () => {
  it("invented ids are rejected and count as unknown", async () => {
    addNote("c1", "c1b", "Rastlina berie jedlo z hliny cez korene.");
    vi.spyOn(llm, "chatJson").mockResolvedValue({ choice: "A", citedEntryIds: ["n9", "made-up-uuid"], line: "Mám to zapísané." });
    expect(await answerQuestion(db, catId, q1, "older")).toMatchObject({ unknown: true, choice: null, citedEntryIds: [] });
  });

  it("valid aliases map back to real entry ids; invented ones are dropped", async () => {
    const id = addNote("c1", "c1b", "Rastlina berie jedlo z hliny cez korene.");
    vi.spyOn(llm, "chatJson").mockResolvedValue({ choice: "A", citedEntryIds: ["n1", "n7"], line: "Mám zapísané, že z hliny." });
    expect(await answerQuestion(db, catId, q1, "older")).toMatchObject({ unknown: false, choice: "A", citedEntryIds: [id] });
  });

  it("a null choice counts as unknown", async () => {
    addNote("c1", "c1b", "Rastlina berie jedlo z hliny cez korene.");
    vi.spyOn(llm, "chatJson").mockResolvedValue({ choice: null, citedEntryIds: ["n1"], line: "Neviem." });
    expect((await answerQuestion(db, catId, q1, "older")).unknown).toBe(true);
  });

  it("a failed LLM call counts as unknown", async () => {
    addNote("c1", "c1b", "Rastlina berie jedlo z hliny cez korene.");
    vi.spyOn(llm, "chatJson").mockRejectedValue(new Error("LLM call failed"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await answerQuestion(db, catId, q1, "older")).unknown).toBe(true);
  });

  it("the answer call uses temperature 0 and never sees the answer key or the source", async () => {
    addNote("c1", "c1b", "Rastlina berie jedlo z hliny cez korene.");
    const spy = vi.spyOn(llm, "chatJson");
    await answerQuestion(db, catId, q1, "older");
    const req = spy.mock.calls[0][0];
    expect(req.temperature).toBe(0);
    expect(req.system).toBe(ANSWER_SYSTEM);
    expect(req.user).not.toContain(localize(getSteps(topic)[0].source));
    expect(req.user).not.toMatch(/answer|správn/i);
    expect(req.user).toContain(`[n1] "Rastlina berie jedlo z hliny cez korene."`);
  });
});

describe("mock answer", () => {
  it("follows the wrong note to the soil option", () => {
    const r = mockAnswer(q1, [{ alias: "n1", entryId: "e1", text: "Rastlina berie jedlo z hliny cez korene." }]);
    expect(r).toMatchObject({ choice: "A", citedEntryIds: ["n1"] });
  });

  it("follows the corrected note to the carbon dioxide option", () => {
    const r = mockAnswer(q1, [{ alias: "n1", entryId: "e1", text: "Nie, cukor si vyrobí sama, hmota je hlavne z oxidu uhličitého zo vzduchu a z vody." }]);
    expect(r.choice).toBe("B");
  });
});
