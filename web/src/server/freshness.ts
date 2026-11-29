/**
 * Forgetting (TASK7 part 4): the freshness of each slot from its newest active note and the app clock.
 * A forgotten slot counts as empty in checks and the exam; the teach screen reopens it. A topic with a
 * finished exam never forgets.
 */
import { now } from "./clock";
import { getSteps, topicOfConcept, type Topic } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { freshnessOf, type Freshness } from "./game/freshness";

export type { Freshness } from "./game/freshness";

/** Slot id → freshness, for the slots of the topic that have at least one active note. */
export function slotFreshness(db: Db, catId: string, topic: Topic, nowMs = now(db).getTime()): Map<string, Freshness> {
  const examDone = repo.listChecks(db, catId, { topicId: topic.id, kind: "exam" }).length > 0;
  const slotIds = new Set(getSteps(topic).flatMap((s) => s.slots.map((x) => x.id)));
  const rows = db
    .prepare("SELECT slot_id AS slotId, MAX(created_at) AS t FROM notebook_entries WHERE cat_id = ? AND active = 1 AND slot_id IS NOT NULL GROUP BY slot_id")
    .all(catId) as { slotId: string; t: string }[];
  const out = new Map<string, Freshness>();
  for (const r of rows) if (slotIds.has(r.slotId)) out.set(r.slotId, examDone ? "fresh" : freshnessOf(r.t, nowMs));
  return out;
}

export function forgottenSlotIds(db: Db, catId: string, topic: Topic): Set<string> {
  return new Set([...slotFreshness(db, catId, topic)].filter(([, f]) => f === "forgotten").map(([id]) => id));
}

/** The teach screen loads a step: its forgotten slots go back to open, so the cat asks them again. */
export function reopenForgottenSlots(db: Db, catId: string, conceptId: string): string[] {
  const topic = topicOfConcept(conceptId);
  if (!topic) return [];
  const forgotten = forgottenSlotIds(db, catId, topic);
  const reopened: string[] = [];
  for (const row of repo.getSlotProgress(db, catId, conceptId)) {
    if (forgotten.has(row.slotId) && row.status !== "open") {
      repo.updateSlot(db, catId, conceptId, row.slotId, { status: "open" });
      reopened.push(row.slotId);
    }
  }
  return reopened;
}
