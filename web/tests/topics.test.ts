import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkTopicIntegrity, loadTopicsFrom, parseTopic, type Topic } from "@/server/content/topics";

const contentDir = path.resolve(__dirname, "..", "..", "content", "topics");
const topics = loadTopicsFrom(contentDir);

function clone(t: Topic): Topic {
  return JSON.parse(JSON.stringify(t));
}

describe("topic content", () => {
  it("loads both seed topics", () => {
    expect(topics.map((t) => t.id).sort()).toEqual(["falling-objects", "recursion"]);
  });

  it.each(topics.map((t) => [t.id, t] as const))("%s passes the integrity check", (_id, topic) => {
    expect(checkTopicIntegrity(topic)).toEqual([]);
  });
});

describe("topic integrity check catches broken content", () => {
  const base = topics[0];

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
