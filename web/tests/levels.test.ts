import { describe, expect, it } from "vitest";
import { getCatLines } from "@/server/content/catLines";
import {
  askFor,
  askSimpleFor,
  checkSlots,
  goalFor,
  questionsFor,
  slotsFor,
  sourceFor,
  stepQuestionsFor,
  topicLevels,
} from "@/server/content/levels";
import { checkTopicIntegrity, getDemoTopic, getStep, localize, type Topic } from "@/server/content/topics";

const topic = getDemoTopic();
const c1 = getStep(topic, "c1")!;
const clone = (t: Topic): Topic => JSON.parse(JSON.stringify(t));

describe("levels", () => {
  it("photosynthesis has three levels, default older", () => {
    expect(topicLevels(topic)).toEqual(["younger", "older", "advanced"]);
    expect(topic.defaultLevel).toBe("older");
  });

  it("slotsFor filters by level and keeps the order", () => {
    expect(slotsFor(c1, "older").map((s) => s.id)).toEqual(["c1a", "c1b", "c1c"]);
    expect(slotsFor(c1, "younger").map((s) => s.id)).toEqual(["c1a", "c1b"]);
  });

  it("level wording falls back to the default", () => {
    const c1a = c1.slots[0];
    expect(localize(askFor(c1a, "older"))).toBe("Je rastlina hlinu?");
    expect(localize(askFor(c1a, "younger"))).toBe("Papá rastlina hlinu z kvetináča?");
    expect(localize(askSimpleFor(c1a, "older"))).toBe("Myslíš, že rastlina papá hlinu z kvetináča?");
    expect(localize(goalFor(c1, "older"))).toBe(localize(c1.goal));
    expect(localize(goalFor(c1, "younger"))).not.toBe(localize(c1.goal));
    expect(localize(sourceFor(c1, "advanced"))).toMatch(/autotrofné/);
    const c2 = getStep(topic, "c2")!;
    expect(goalFor(c2, "younger")).toBe(c2.goal);
  });

  it("questions are filtered by level", () => {
    expect(questionsFor(topic, "younger").map((q) => q.id)).not.toContain("q9");
    expect(questionsFor(topic, "older").map((q) => q.id)).toContain("q9");
    expect(stepQuestionsFor(topic, getStep(topic, "c4")!, "older").map((q) => q.id)).toEqual(["k4a", "k4b"]);
    expect(stepQuestionsFor(topic, getStep(topic, "c4")!, "advanced").map((q) => q.id)).toEqual(["k4a", "k4b", "k4c"]);
  });
});

describe("slot schema rules", () => {
  it("the real topic passes", () => {
    expect(checkSlots(topic)).toEqual([]);
  });

  it("duplicate slot ids are rejected", () => {
    const t = clone(topic);
    t.concepts[1].slots![0].id = "c1a";
    expect(checkTopicIntegrity(t).join()).toMatch(/duplicate slot id "c1a"/);
  });

  it("an exam question may combine slots of several steps, but every slot must exist in the topic", () => {
    const t = clone(topic);
    t.gym.questions[0].slots = ["c1a", "c2a"];
    expect(checkSlots(t).join()).not.toMatch(/question q1/);
    t.gym.questions[0].slots = ["zz9"];
    expect(checkSlots(t).join()).toMatch(/question q1: slot "zz9" is not a slot of this topic/);
  });

  it("a check question slot must exist in the question's own concept", () => {
    const t = clone(topic);
    t.checks!.questions[0].slots = ["c2a"];
    expect(checkSlots(t).join()).toMatch(/slot "c2a" is not a slot of concept c1/);
  });

  it("every slot at every level is used by a question of that level", () => {
    const t = clone(topic);
    const q9 = t.gym.questions.find((q) => q.id === "q9")!;
    q9.levels = ["advanced"]; // c3b exists for older too, but no older question covers it now
    expect(checkSlots(t).join()).toMatch(/slot c3b: no question at level older uses it/);
  });

  it("every step has a slot at every level", () => {
    const t = clone(topic);
    for (const s of t.concepts[1].slots!) s.levels = ["older"];
    expect(checkSlots(t).join()).toMatch(/concept c2: no slot at level younger/);
  });

  it("a step question without slots is rejected", () => {
    const t = clone(topic);
    delete t.gym.questions[0].slots;
    expect(checkSlots(t).join()).toMatch(/question q1: missing slots/);
  });
});

describe("check question rules (TASK5 part 2)", () => {
  const k = (t: ReturnType<typeof clone>, id: string) => t.checks!.questions.find((q) => q.id === id)!;

  it("a path topic without checks is rejected", () => {
    const t = clone(topic);
    delete t.checks;
    expect(checkTopicIntegrity(t).join()).toMatch(/topic has slots but no checks.questions/);
  });

  it("question ids are unique across checks and gym", () => {
    const t = clone(topic);
    k(t, "k1a").id = "q1";
    expect(checkTopicIntegrity(t).join()).toMatch(/duplicate question id "q1"/);
  });

  it("answers and misconception ids are validated in checks too", () => {
    const t = clone(topic);
    k(t, "k1a").options = k(t, "k1a").options.filter((o) => o.id !== k(t, "k1a").answer);
    k(t, "k1b").options[0].misconception = "nope";
    const problems = checkTopicIntegrity(t).join();
    expect(problems).toMatch(/question k1a: answer "B" must match exactly one option \(found 0\)/);
    expect(problems).toMatch(/question k1b option A: unknown misconception "nope"/);
  });

  it("a check question names exactly one slot", () => {
    const t = clone(topic);
    k(t, "k1a").slots = ["c1a", "c1b"];
    expect(checkSlots(t).join()).toMatch(/check question k1a: must name exactly one slot \(found 2\)/);
  });

  it("the slot belongs to the check question's concept", () => {
    const t = clone(topic);
    k(t, "k1a").slots = ["c2a"];
    expect(checkSlots(t).join()).toMatch(/check question k1a: slot "c2a" is not a slot of concept c1/);
  });

  it("every slot at every level has exactly one check question of that level", () => {
    const missing = clone(topic);
    k(missing, "k1c").levels = ["advanced"];
    expect(checkSlots(missing).join()).toMatch(/slot c1c: needs exactly one check question at level older \(found 0\)/);
    const twice = clone(topic);
    twice.checks!.questions.push({ ...k(twice, "k1a"), id: "k1a2" });
    expect(checkSlots(twice).join()).toMatch(/slot c1a: needs exactly one check question at level younger \(found 2\)/);
  });
});

describe("cat lines", () => {
  it("loads every pool as Slovak strings", () => {
    const lines = getCatLines();
    expect(lines.pools.ready).toContain("Myslím, že to mám. Otestuj ma!");
    expect(lines.pools.guess.length).toBeGreaterThan(0);
    expect(lines.probes.why).toContain("Prečo?");
    for (const pool of Object.values(lines.pools)) expect(pool.every((l) => l.length > 0)).toBe(true);
  });
});
