/** TASK7 part 2: the share card data. Exam checks only, never answers. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm, type ChatJsonRequest } from "@/server/ai/client";
import { runExam, runStepCheck } from "@/server/checks";
import { getDemoTopic, getSteps, localize, type Question } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import { goToExam, goToStep, newCat } from "@/server/debug/actions";
import { formatShareDate, getShareView } from "@/server/shareView";

const topic = getDemoTopic();
let db: Db;
let catId: string;

beforeEach(() => {
  db = resetDbForTests();
  catId = newCat(db, "Mica", "older").id;
  vi.spyOn(llm, "chatJson").mockImplementation((async (req: ChatJsonRequest<unknown>) => {
    if (req.kind !== "answer") return req.mock();
    const q = topic.gym.questions.find((x: Question) => req.user.includes(localize(x.text)));
    return { choice: q?.answer ?? "A", citedEntryIds: ["n1"], line: "Mám zapísané." };
  }) as typeof llm.chatJson);
});
afterEach(() => vi.restoreAllMocks());

describe("share card", () => {
  it("shows the cat, the exam name, the score, the steps, the streak and the date", async () => {
    goToExam(db, catId, "correct");
    const r = await runExam(db, catId);
    if (!r.ok) throw new Error("expected ok");
    const v = getShareView(db, r.checkId)!;
    expect(v).toMatchObject({ catName: "Mica", passed: true, score: r.score, total: r.total, examName: `Záverečná skúška: ${localize(topic.title)}` });
    expect(v.steps.map((s) => s.name)).toEqual(getSteps(topic).map((s) => localize(s.name)));
    expect(v.steps.every((s) => s.passed)).toBe(true);
    expect(v.streak).toBeGreaterThanOrEqual(1);
    expect(v.date).toMatch(/^\d{1,2}\. \d{1,2}\. \d{4}$/);
    expect(JSON.stringify(v)).not.toMatch(/"answer"|"choice"/);
  });

  it("a quick check id has no share card", async () => {
    goToStep(db, catId, 1, "correct");
    const r = await runStepCheck(db, catId, "c1");
    if (!r.ok) throw new Error("expected ok");
    expect(getShareView(db, r.checkId)).toBeUndefined();
    expect(getShareView(db, "nope")).toBeUndefined();
  });

  it("formats the date the Slovak way", () => {
    expect(formatShareDate(new Date(2026, 10, 29, 12).toISOString())).toBe("29. 11. 2026");
  });
});
