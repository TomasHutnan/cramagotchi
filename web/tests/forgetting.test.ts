/** TASK7 part 4, TASK9 part 6, TASK10 part 4: the app clock, freshness, the forgotten-slot gate, reopening, no forgetting after the exam. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm, type ChatJsonRequest } from "@/server/ai/client";
import { runExam, runStepCheck } from "@/server/checks";
import { clockOffsetDays, now, setClockOffsetDays } from "@/server/clock";
import { getCatLines, getScreenLines } from "@/server/content/catLines";
import { getDemoTopic, localize } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { goToExam, goToStep, newCat } from "@/server/debug/actions";
import { slotFreshness } from "@/server/freshness";
import { freshnessOf, worstFreshness } from "@/server/game/freshness";
import { getNavView, moodLine } from "@/server/homeView";
import { getNotebook } from "@/server/notebookView";
import { getPathView } from "@/server/path";
import { topicProgress } from "@/server/progressView";
import { getStepView } from "@/server/stepView";
import { loadClass } from "@/server/teacher/classData";
import { seedDemo } from "@/server/teacher/seed";

const DAY = 86_400_000;
const topic = getDemoTopic();
let db: Db;
let catId: string;

/** Spy: answers every question with its key, citing the first note. */
function answerSpy() {
  return vi.spyOn(llm, "chatJson").mockImplementation((async (req: ChatJsonRequest<unknown>) => {
    if (req.kind !== "answer") return req.mock();
    const q = [...topic.gym.questions, ...(topic.checks?.questions ?? [])].find((x) => req.user.includes(localize(x.text)))!;
    return { choice: q.answer, citedEntryIds: ["n1"], line: "Mám zapísané." };
  }) as typeof llm.chatJson);
}

beforeEach(() => {
  db = resetDbForTests();
  catId = newCat(db, "Lea", "older").id;
});
afterEach(() => vi.restoreAllMocks());

describe("freshness (pure)", () => {
  const t0 = Date.parse("2026-11-01T12:00:00Z");
  const at = (days: number, extraMs = 0) => freshnessOf(new Date(t0).toISOString(), t0 + days * DAY + extraMs);
  it("0 to 3 days fresh, 4 to 6 fading, 7 or more forgotten", () => {
    expect(at(0)).toBe("fresh");
    expect(at(3, DAY - 1)).toBe("fresh");
    expect(at(4)).toBe("fading");
    expect(at(6, DAY - 1)).toBe("fading");
    expect(at(7)).toBe("forgotten");
    expect(at(30)).toBe("forgotten");
  });
  it("worst of several", () => {
    expect(worstFreshness([])).toBe("fresh");
    expect(worstFreshness(["fresh", "fading"])).toBe("fading");
    expect(worstFreshness(["fading", "forgotten", "fresh"])).toBe("forgotten");
  });
});

describe("clock", () => {
  it("now() is real time plus the offset; reset removes it", () => {
    expect(clockOffsetDays(db)).toBe(0);
    setClockOffsetDays(db, 3);
    expect(now(db).getTime() - Date.now()).toBeGreaterThan(3 * DAY - 1000);
    setClockOffsetDays(db, 0);
    expect(clockOffsetDays(db)).toBe(0);
  });

  it("new notes are written at the app clock, so a note taught after +7 days is fresh", () => {
    goToStep(db, catId, 2, "correct");
    setClockOffsetDays(db, 7);
    expect([...slotFreshness(db, catId, topic).values()].every((f) => f === "forgotten")).toBe(true);
    const msg = repo.insertMessage(db, catId, "c1", "student", "Rastlina si robí jedlo zo svetla.");
    const slot = topic.concepts[0].slots![0].id;
    repo.insertEntries(db, catId, "c1", msg.id, [{ text: "Rastlina si robí jedlo zo svetla.", slotId: slot }]);
    expect(slotFreshness(db, catId, topic).get(slot)).toBe("fresh");
  });
});

describe("the gate", () => {
  it("a forgotten slot is unknown and never calls the LLM", async () => {
    goToStep(db, catId, 2, "correct");
    setClockOffsetDays(db, 7);
    const spy = vi.spyOn(llm, "chatJson");
    const r = await runStepCheck(db, catId, "c1");
    if (!r.ok) throw new Error("expected ok");
    expect(spy).not.toHaveBeenCalled();
    expect(repo.getCheck(db, r.checkId)!.answers.every((a) => a.unknown)).toBe(true);
  });

  it("a fading slot still works", async () => {
    goToStep(db, catId, 2, "correct");
    setClockOffsetDays(db, 5);
    const spy = answerSpy();
    const r = await runStepCheck(db, catId, "c1");
    expect(spy).toHaveBeenCalled();
    expect(r).toMatchObject({ ok: true, passed: true });
  });

  it("a topic with a finished exam does not forget", async () => {
    goToExam(db, catId, "correct");
    answerSpy();
    await runExam(db, catId, "photosynthesis");
    setClockOffsetDays(db, 30);
    expect([...slotFreshness(db, catId, topic).values()].every((f) => f === "fresh")).toBe(true);
    const r = await runExam(db, catId, "photosynthesis");
    expect(r).toMatchObject({ ok: true, score: 8 });
    expect(topicProgress(db, catId, "photosynthesis")!.mood).toBe("ok");
  });
});

describe("reopening and the screens", () => {
  it("loading the teach screen reopens forgotten slots; fading slots stay answered", () => {
    goToStep(db, catId, 3, "correct");
    const answered = () => repo.getSlotProgress(db, catId, "c1").filter((r) => r.status === "answered").length;
    expect(answered()).toBeGreaterThan(0);
    setClockOffsetDays(db, 5);
    getStepView(db, catId, "c1");
    expect(answered()).toBeGreaterThan(0);
    setClockOffsetDays(db, 7);
    getStepView(db, catId, "c1");
    expect(answered()).toBe(0);
    expect(repo.getSlotProgress(db, catId, "c1").every((r) => r.status === "open")).toBe(true);
  });

  it("path, notebook and Home show the forgetting", () => {
    goToStep(db, catId, 3, "correct");
    const cat = repo.getCat(db, catId)!;
    expect(getNavView(db, cat).mood).toBe("ok");
    setClockOffsetDays(db, 4);
    expect(getNavView(db, cat).mood).toBe("fading");
    expect(getScreenLines().homeFading).toContain(getNavView(db, cat).homeLine);
    setClockOffsetDays(db, 7);
    const path = getPathView(db, cat, "photosynthesis");
    expect(path.steps.slice(0, 2).map((s) => s.freshness)).toEqual(["forgotten", "forgotten"]);
    expect(path.steps[2].freshness).toBe("fresh"); // no notes yet
    expect(getNotebook(db, catId)[0].slots.every((s) => s.freshness === "forgotten")).toBe(true);
    const home = getNavView(db, cat);
    const p = topicProgress(db, catId, "photosynthesis")!;
    expect(home).toMatchObject({ mood: "forgetting", remindHref: "/step/c1" });
    expect(p.moodAsk).toBeTruthy();
    expect(home.homeLine).toContain(p.moodAsk!);
  });

  it("moodLine fills {ask} and the new pools exist in both languages", () => {
    const lines = { homeFading: ["A"], homeForgetting: ["Zabúdam… {ask}", "Pomôž mi. Už neviem: {ask}"] };
    expect(moodLine(lines, "forgetting", "Čo je chlorofyl?", 1)).toBe("Pomôž mi. Už neviem: Čo je chlorofyl?");
    expect(moodLine(lines, "fading", null)).toBe("A");
    expect(moodLine({ homeFading: [], homeForgetting: [] }, "fading", null)).toBeNull();
    expect(getScreenLines().homeForgetting.every((l) => l.includes("{ask}"))).toBe(true);
    expect(Object.keys(getCatLines().pools)).not.toContain("homeFading");
  });
});

describe("teacher", () => {
  it("Zabúdajú: about 5 seeded students have forgotten slots, nobody with a finished exam", () => {
    seedDemo(db);
    const c = loadClass(db)!;
    const forgetting = c.students.filter((s) => s.forgottenSlots > 0);
    expect(forgetting.length).toBeGreaterThanOrEqual(4);
    expect(forgetting.length).toBeLessThanOrEqual(8);
    expect(forgetting.every((s) => s.exam === null)).toBe(true);
  });
});
