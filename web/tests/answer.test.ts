import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerQuestion, mockAnswer, retrieve } from "@/server/ai/answer";
import { llm } from "@/server/ai/client";
import { embedTexts } from "@/server/ai/embeddings";
import { ANSWER_SYSTEM } from "@/server/ai/prompts";
import { getDemoTopic, getSteps, localize } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { t } from "@/lib/i18n";

const topic = getDemoTopic();
const q1 = topic.gym.questions.find((q) => q.id === "q1")!;
let db: Db;
let catId: string;

async function addNote(conceptId: string, text: string): Promise<string> {
  const msg = repo.insertMessage(db, catId, conceptId, "student", text);
  const [embedding] = await embedTexts(db, [text]);
  return repo.insertEntries(db, catId, conceptId, msg.id, [{ text, embedding }])[0].id;
}

beforeEach(() => {
  db = resetDbForTests();
  catId = repo.createCat(db, "Mica", getSteps(topic).map((s) => s.id)).id;
});
afterEach(() => vi.restoreAllMocks());

describe("retrieval gate", () => {
  it("an empty notebook gives unknown and never calls the LLM", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    const r = await answerQuestion(db, catId, q1);
    expect(r).toMatchObject({ unknown: true, choice: null, retrieved: 0, line: t().unknownLine });
    expect(spy).not.toHaveBeenCalled();
  });

  it("only unrelated notes: unknown and no LLM call", async () => {
    await addNote("c6", "Mačky v noci spia na gauči.");
    const spy = vi.spyOn(llm, "chatJson");
    const r = await answerQuestion(db, catId, q1);
    expect(r.unknown).toBe(true);
    expect(r.retrieved).toBe(0);
    expect(spy).not.toHaveBeenCalled();
  });

  it("inactive notes are never retrieved", async () => {
    const id = await addNote("c1", "Rastlina berie jedlo z hliny cez korene.");
    expect((await retrieve(db, catId, q1)).map((n) => n.entryId)).toEqual([id]);
    repo.deactivateEntries(db, catId, [id]);
    expect(await retrieve(db, catId, q1)).toEqual([]);
  });

  it("retrieves from all notebook pages, at most 5", async () => {
    for (let i = 0; i < 7; i++) await addNote(i % 2 ? "c1" : "c2", `Korene berú z pôdy vodu číslo ${i}.`);
    const notes = await retrieve(db, catId, q1);
    expect(notes).toHaveLength(5);
    expect(notes.map((n) => n.alias)).toEqual(["n1", "n2", "n3", "n4", "n5"]);
  });
});

describe("citation validation", () => {
  it("invented ids are rejected and count as unknown", async () => {
    await addNote("c1", "Rastlina berie jedlo z hliny cez korene.");
    vi.spyOn(llm, "chatJson").mockResolvedValue({ choice: "A", citedEntryIds: ["n9", "made-up-uuid"], line: "Mám to zapísané." });
    expect(await answerQuestion(db, catId, q1)).toMatchObject({ unknown: true, choice: null, citedEntryIds: [] });
  });

  it("valid aliases map back to real entry ids; invented ones are dropped", async () => {
    const id = await addNote("c1", "Rastlina berie jedlo z hliny cez korene.");
    vi.spyOn(llm, "chatJson").mockResolvedValue({ choice: "A", citedEntryIds: ["n1", "n7"], line: "Mám zapísané, že z hliny." });
    expect(await answerQuestion(db, catId, q1)).toMatchObject({ unknown: false, choice: "A", citedEntryIds: [id] });
  });

  it("a null choice counts as unknown", async () => {
    await addNote("c1", "Rastlina berie jedlo z hliny cez korene.");
    vi.spyOn(llm, "chatJson").mockResolvedValue({ choice: null, citedEntryIds: ["n1"], line: "Neviem." });
    expect((await answerQuestion(db, catId, q1)).unknown).toBe(true);
  });

  it("a failed LLM call counts as unknown", async () => {
    await addNote("c1", "Rastlina berie jedlo z hliny cez korene.");
    vi.spyOn(llm, "chatJson").mockRejectedValue(new Error("LLM call failed"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await answerQuestion(db, catId, q1)).unknown).toBe(true);
  });

  it("the answer call uses temperature 0 and never sees the answer key or the source", async () => {
    await addNote("c1", "Rastlina berie jedlo z hliny cez korene.");
    const spy = vi.spyOn(llm, "chatJson");
    await answerQuestion(db, catId, q1);
    const req = spy.mock.calls[0][0];
    expect(req.temperature).toBe(0);
    expect(req.system).toBe(ANSWER_SYSTEM);
    const c1 = getSteps(topic)[0];
    expect(req.user).not.toContain(localize(c1.source));
    expect(req.user).not.toMatch(/answer|správn/i);
    expect(req.user).toContain("[n1] Rastlina berie jedlo z hliny cez korene.");
  });
});

describe("mock answer", () => {
  it("follows the wrong note to the soil option", () => {
    const r = mockAnswer(q1, [{ alias: "n1", entryId: "e1", text: "Rastlina berie jedlo z hliny cez korene.", score: 0.1 }]);
    expect(r).toMatchObject({ choice: "A", citedEntryIds: ["n1"] });
  });

  it("follows the corrected note to the carbon dioxide option", () => {
    const r = mockAnswer(q1, [{ alias: "n1", entryId: "e1", text: "Nie, cukor si vyrobí sama, hmota je hlavne z oxidu uhličitého zo vzduchu a z vody.", score: 0.2 }]);
    expect(r.choice).toBe("B");
  });
});
