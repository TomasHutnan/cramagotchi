import { getDemoTopic, getSteps, localize, type StepConcept } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { computeStreak } from "./game/streak";

export interface PathStep {
  conceptId: string;
  order: number;
  name: string;
  status: repo.StepStatus;
}

export interface PathView {
  catName: string;
  topicTitle: string;
  streak: number;
  steps: PathStep[];
  examUnlocked: boolean;
}

function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getPathView(db: Db, cat: repo.Cat): PathView {
  const topic = getDemoTopic();
  const progress = new Map(repo.getProgress(db, cat.id).map((p) => [p.conceptId, p]));
  const steps = getSteps(topic).map((s: StepConcept) => ({
    conceptId: s.id,
    order: s.order,
    name: localize(s.name),
    status: progress.get(s.id)?.status ?? "locked",
  }));
  const passedDays = [...progress.values()].flatMap((p) => (p.passedAt ? [localDay(p.passedAt)] : []));
  return {
    catName: cat.name,
    topicTitle: localize(topic.title),
    streak: computeStreak(passedDays, localDay(new Date().toISOString())),
    steps,
    examUnlocked: steps.every((s) => s.status === "passed"),
  };
}
