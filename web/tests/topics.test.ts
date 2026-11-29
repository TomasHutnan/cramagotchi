import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkTopicIntegrity, getSteps, isPathTopic, loadTopicsFrom, parseTopic, type Topic } from "@/server/content/topics";

const contentDir = path.resolve(__dirname, "..", "..", "content", "topics");
const topics = loadTopicsFrom(contentDir);

function clone(t: Topic): Topic {
  return JSON.parse(JSON.stringify(t));
}

const photosynthesis = topics.find((t) => t.id === "photosynthesis")!;
const recursion = topics.find((t) => t.id === "recursion")!;

describe("topic content", () => {
  it("loads the seed topics", () => {
    expect(topics.map((t) => t.id).sort()).toEqual(["iot-mqtt", "photosynthesis", "recursion"]);
  });

  it.each(topics.map((t) => [t.id, t] as const))("%s passes the integrity check", (_id, topic) => {
    expect(checkTopicIntegrity(topic)).toEqual([]);
  });
});

describe("path topics", () => {
  it("photosynthesis is a path topic with 6 steps in order 1..6", () => {
    expect(isPathTopic(photosynthesis)).toBe(true);
    expect(getSteps(photosynthesis).map((s) => s.order)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("recursion is not a path topic and has no steps", () => {
    expect(isPathTopic(recursion)).toBe(false);
    expect(getSteps(recursion)).toEqual([]);
  });

  it("every step has at least one question", () => {
    for (const s of getSteps(photosynthesis)) {
      expect(photosynthesis.gym.questions.some((q) => q.concept === s.id)).toBe(true);
    }
  });

  it("the goal never contains the source text", () => {
    for (const s of getSteps(photosynthesis)) expect(s.source.sk).not.toContain(s.goal.sk!);
  });

  it("a repeated order is rejected", () => {
    const t = clone(photosynthesis);
    t.concepts[1].order = 1;
    expect(checkTopicIntegrity(t).join()).toMatch(/step order must run 1\.\.6/);
  });

  it("an order gap is rejected", () => {
    const t = clone(photosynthesis);
    t.concepts[5].order = 9;
    expect(checkTopicIntegrity(t).join()).toMatch(/step order must run 1\.\.6/);
  });

  it("a step without questions is rejected", () => {
    const t = clone(photosynthesis);
    t.gym.questions = t.gym.questions.filter((q) => q.concept !== "c6");
    expect(checkTopicIntegrity(t).join()).toMatch(/step concept c6 has no question/);
  });

  it("a concept with only some step fields is rejected", () => {
    const t = clone(photosynthesis);
    delete t.concepts[2].source;
    expect(checkTopicIntegrity(t).join()).toMatch(/concept c3: order, goal, source and slots/);
    expect(isPathTopic(t)).toBe(false);
  });
});

describe("topic integrity check catches broken content", () => {
  const base = photosynthesis;

  it("duplicate concept ids", () => {
    const t = clone(base);
    t.concepts.push(t.concepts[0]);
    expect(checkTopicIntegrity(t).join()).toMatch(/duplicate concept id/);
  });

  it("answer that matches no option", () => {
    const t = clone(base);
    t.gym.questions[0].options = t.gym.questions[0].options.filter((o) => o.id !== t.gym.questions[0].answer);
    expect(checkTopicIntegrity(t).join()).toMatch(/must match exactly one option/);
  });

  it("unknown misconception id", () => {
    const t = clone(base);
    t.gym.questions[0].options[0].misconception = "nope";
    expect(checkTopicIntegrity(t).join()).toMatch(/unknown misconception "nope"/);
  });

  it("unknown concept on a question", () => {
    const t = clone(base);
    t.gym.questions[0].concept = "zzz";
    expect(checkTopicIntegrity(t).join()).toMatch(/unknown concept "zzz"/);
  });

  it("schema errors are reported by parseTopic", () => {
    const t = clone(base) as unknown as Record<string, unknown>;
    delete t.gym;
    expect(() => parseTopic(t, "bad.json")).toThrow(/bad.json: schema error/);
  });
});
