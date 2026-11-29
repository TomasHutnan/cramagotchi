import { DEMO_TOPIC_ID, getSteps, getTopic, localize, type StepConcept } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { now as clockNow } from "./clock";
import { slotFreshness } from "./freshness";
import { worstFreshness, type Freshness } from "./game/freshness";
import { computeStreak } from "./game/streak";

export interface PathStep {
  conceptId: string;
  order: number;
  name: string;
  status: repo.StepStatus;
  /** The newest quick check of the step ("POZRI CHYBY" on a done step). */
  latestCheckId: string | null;
  /** The worst freshness of the step's slots ("zzz" on the node when forgotten). */
  freshness: Freshness;
}

export interface PathView {
  catName: string;
  topicId: string;
  topicTitle: string;
  streak: number;
  steps: PathStep[];
  examUnlocked: boolean;
}

function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Days in a row with a pass (a step's first pass or a passed quick check), in local days. */
export function catStreak(db: Db, catId: string, now = clockNow(db)): number {
  return computeStreak(repo.listPassTimes(db, catId).map(localDay), localDay(now.toISOString()));
}

export function getPathView(db: Db, cat: repo.Cat, topicId: string = DEMO_TOPIC_ID): PathView {
  const topic = getTopic(topicId);
  if (!topic) throw new Error(`unknown topic "${topicId}"`);
  const progress = new Map(repo.getProgress(db, cat.id).map((p) => [p.conceptId, p]));
  const latest = new Map(repo.listChecks(db, cat.id, { topicId: topic.id, kind: "step" }).map((c) => [c.conceptId, c.id]));
  const fresh = slotFreshness(db, cat.id, topic);
  const steps = getSteps(topic).map((s: StepConcept) => ({
    conceptId: s.id,
    order: s.order,
    name: localize(s.name),
    status: progress.get(s.id)?.status ?? "locked",
    latestCheckId: latest.get(s.id) ?? null,
    freshness: worstFreshness(s.slots.flatMap((x) => fresh.get(x.id) ?? [])),
  }));
  return {
    catName: cat.name,
    topicId: topic.id,
    topicTitle: localize(topic.title),
    streak: catStreak(db, cat.id),
    steps,
    examUnlocked: steps.length > 0 && steps.every((s) => s.status === "passed" || s.status === "done"),
  };
}
