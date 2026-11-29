/** TASK7 part 1: several topics, subjects, the level fallback, cross-topic ids, code fields, progress views. */
import { beforeEach, describe, expect, it } from "vitest";
import { questionSlotIds } from "@/server/ai/answer";
import { buildClassifyUser } from "@/server/ai/classify";
import { buildAnswerUser } from "@/server/ai/prompts";
import { levelIn, questionsFor, stepQuestionsFor } from "@/server/content/levels";
import { getSubjects, parseSubjects } from "@/server/content/subjects";
import { checkAcrossTopics, findStep, getSteps, getTopic, getTopics, getVisibleTopics, topicOfConcept, type Topic } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { newCat } from "@/server/debug/actions";
import { loadSlots } from "@/server/dialogueState";
import { currentTopicId, subjectsView, topicProgress } from "@/server/progressView";

const iot = () => getTopic("iot-mqtt")!;
const photo = () => getTopic("photosynthesis")!;

describe("loader", () => {
  it("loads photosynthesis and IoT as visible topics; recursion stays hidden", () => {
    expect(getVisibleTopics().map((t) => t.id).sort()).toEqual(["iot-mqtt", "photosynthesis"]);
    expect(getTopic("recursion")?.hidden).toBe(true);
    expect(photo()).toMatchObject({ subject: "biology", order: 1 });
    expect(iot()).toMatchObject({ subject: "iot", order: 1 });
  });

  it("IoT has 5 steps, 12 slots, 12 check questions and 8 exam questions", () => {
    const steps = getSteps(iot());
    expect(steps).toHaveLength(5);
    expect(steps.flatMap((s) => s.slots)).toHaveLength(12);
    expect(iot().checks!.questions).toHaveLength(12);
    expect(iot().gym.questions).toHaveLength(8);
  });

  it("concept, slot and question ids are unique across all topics", () => {
    expect(checkAcrossTopics(getTopics())).toEqual([]);
  });

  it("a duplicate id across two topics is a content error", () => {
    const copy = structuredClone(iot()) as Topic;
    copy.id = "copy";
    copy.order = 2;
    expect(checkAcrossTopics([iot(), copy]).join()).toMatch(/concept id "m1" is in both iot-mqtt and copy/);
    expect(checkAcrossTopics([iot(), copy]).join()).toMatch(/question id "km1a"/);
  });

  it("visible path topics need an order, and two cannot share a place in a subject", () => {
    const a = structuredClone(photo()) as Topic;
    delete a.order;
    expect(checkAcrossTopics([a]).join()).toMatch(/visible path topics need "order"/);
    const b = structuredClone(iot()) as Topic;
    b.id = "b";
    b.concepts = [];
    b.gym.questions = [];
    b.checks = { questions: [] };
    expect(checkAcrossTopics([iot(), b]).join()).toMatch(/share subject and order iot#1/);
  });

  it("finds a step's topic from the concept id", () => {
    expect(topicOfConcept("m3")?.id).toBe("iot-mqtt");
    expect(topicOfConcept("c1")?.id).toBe("photosynthesis");
    expect(findStep("r1")).toBeUndefined(); // hidden topics never reach the student UI
  });

  it("loads subjects in order with badge, coming-soon topics and locked subjects", () => {
    const subjects = getSubjects();
    expect(subjects.map((s) => s.id)).toEqual(["biology", "iot", "physics", "chemistry"]);
    expect(subjects[1].badge?.sk).toBe("Vysoká škola");
    expect(subjects[2].locked).toBe(true);
    expect(() => parseSubjects({ subjects: [{ id: "x" }] })).toThrow(/schema error/);
  });
});

describe("levels", () => {
  it("a topic without the cat's level uses its highest level", () => {
    expect(levelIn(photo(), "university")).toBe("advanced");
    expect(levelIn(photo(), "younger")).toBe("younger");
    for (const l of ["younger", "older", "advanced", "university"] as const) expect(levelIn(iot(), l)).toBe("university");
  });

  it("every cat gets the full IoT exam and quick checks", () => {
    expect(questionsFor(iot(), levelIn(iot(), "younger"))).toHaveLength(8);
    const step4 = getSteps(iot())[3];
    expect(stepQuestionsFor(iot(), step4, "university").map((q) => q.slots![0])).toEqual(step4.slots.map((s) => s.id));
  });
});

describe("code fields", () => {
  it("slots and questions may carry code", () => {
    const step4 = getSteps(iot())[3];
    expect(step4.slots.filter((s) => s.code).map((s) => s.id)).toEqual(["m4b", "m4c"]);
    expect(iot().gym.questions.find((q) => q.id === "mq5")?.code).toBeTruthy();
  });

  it("the answer model sees the question's code; the classifier sees the slot's code", () => {
    const user = buildAnswerUser("Čo sa stane?", [{ id: "A", text: "nič" }], [{ id: "n1", text: "poznámka" }], "client.publish('a/b', 1)");
    expect(user).toContain("Code that is part of the question:");
    expect(user).toContain("client.publish('a/b', 1)");
    expect(buildAnswerUser("Q", [], [])).not.toContain("Code");
    const cls = buildClassifyUser({
      level: "university",
      slots: [{ id: "m4b", ask: "Čo robí tento riadok?", current: true, code: "sub.on_message = handler" }],
      previousCatLine: null,
      notes: [],
      message: "nastaví funkciu",
    });
    expect(cls).toContain("code of this question:");
    expect(cls).toContain("    sub.on_message = handler");
  });

  it("an exam question may use slots of other steps of its topic", () => {
    const mq1 = iot().gym.questions.find((q) => q.id === "mq1")!;
    expect(mq1.concept).toBe("m2");
    expect(questionSlotIds(mq1, "university")).toEqual(mq1.slots);
  });
});

describe("progress views", () => {
  let db: Db;
  let catId: string;
  beforeEach(() => {
    db = resetDbForTests();
    catId = newCat(db, "Lea", "older").id;
  });

  it("a new cat starts every visible topic at its first step", () => {
    const status = new Map(repo.getProgress(db, catId).map((p) => [p.conceptId, p.status]));
    expect(status.get("c1")).toBe("current");
    expect(status.get("m1")).toBe("current");
    expect(status.get("m2")).toBe("locked");
    const cat = repo.getCat(db, catId)!;
    expect(loadSlots(db, cat, findStep("m4")!.step).find((s) => s.id === "m4b")?.code).toBeTruthy();
  });

  it("topicProgress lists the steps, the exam state and the mood", () => {
    const p = topicProgress(db, catId, "iot-mqtt")!;
    expect(p.steps.map((s) => s.status)).toEqual(["current", "locked", "locked", "locked", "locked"]);
    expect(p.steps.every((s) => s.freshness === "fresh" && s.failedChecks === 0)).toBe(true);
    expect(p.exam).toMatchObject({ state: "locked", attempts: 0, bestGrade: null, bestCheckId: null, questionCount: 8 });
    expect(p).toMatchObject({ status: "open", mood: "ok", moodAsk: null });
  });

  it("subjectsView: subjects in order, both first topics open, locked subjects greyed", () => {
    const v = subjectsView(db, catId);
    expect(v.map((s) => s.id)).toEqual(["biology", "iot", "physics", "chemistry"]);
    expect(v[0]).toMatchObject({ name: "Biológia", openTopics: 1, locked: false, progress: 0 });
    expect(v[0].comingSoon).toContain("Bunka");
    expect(v[1]).toMatchObject({ badge: "Vysoká škola", openTopics: 1 });
    expect(v[2]).toMatchObject({ locked: true, topics: [] });
  });

  it("currentTopicId: the first open topic, then the topic with the newest activity", () => {
    expect(currentTopicId(db, catId)).toBe("photosynthesis");
    repo.insertMessage(db, catId, "m1", "student", "broker je v strede");
    expect(currentTopicId(db, catId)).toBe("iot-mqtt");
  });
});
