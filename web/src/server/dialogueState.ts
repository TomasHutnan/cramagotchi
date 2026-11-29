/** Glue between the slot_progress rows, the topic content at the cat's level, and the pure state machine. */
import { askFor, askSimpleFor, levelIn, slotsFor } from "./content/levels";
import { findStep, getSteps, localize, topicOfConcept, type Level, type StepConcept, type Topic } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import type { DialogueSlot } from "./game/dialogue";

/** Creates the step's slot rows for the cat's level (all open) if they do not exist yet. */
export function openStep(db: Db, catId: string, conceptId: string): void {
  const cat = repo.getCat(db, catId);
  const found = findStep(conceptId);
  if (!cat || !found) return;
  repo.ensureSlotProgress(db, catId, conceptId, slotsFor(found.step, levelIn(found.topic, cat.level)).map((s) => s.id));
}

/** The level the cat uses in the topic of this step (a topic without the cat's level uses its highest level). */
export function stepLevel(cat: { level: Level }, conceptId: string): Level {
  const topic = topicOfConcept(conceptId);
  return topic ? levelIn(topic, cat.level) : cat.level;
}

/**
 * Starts a topic for a cat: progress rows for its steps (the first current, the rest locked) and the first
 * step's slots. Existing rows are kept, so it is safe to call for cats created before the topic existed.
 */
export function startTopic(db: Db, catId: string, topic: Topic): void {
  const steps = getSteps(topic);
  if (steps.length === 0) return;
  const have = new Set(repo.getProgress(db, catId).map((p) => p.conceptId));
  if (steps.every((s) => have.has(s.id))) return;
  repo.addStepProgress(db, catId, steps.filter((s) => !have.has(s.id)).map((s) => ({ conceptId: s.id, current: s.id === steps[0].id })));
  openStep(db, catId, steps[0].id);
}

/** The step's slots at the cat's level, with status, counters and the level wording. */
export function loadSlots(db: Db, cat: repo.Cat, step: StepConcept): DialogueSlot[] {
  const level = stepLevel(cat, step.id);
  const slots = slotsFor(step, level);
  repo.ensureSlotProgress(db, cat.id, step.id, slots.map((s) => s.id));
  const rows = new Map(repo.getSlotProgress(db, cat.id, step.id).map((r) => [r.slotId, r]));
  return slots.map((s) => {
    const row = rows.get(s.id)!;
    return {
      id: s.id,
      status: row.status,
      dontKnowCount: row.dontKnowCount,
      confusedCount: row.confusedCount,
      ask: localize(askFor(s, level)),
      askSimple: localize(askSimpleFor(s, level)),
      probe: s.probe,
      code: s.code,
    };
  });
}

/** Writes changed slot states back. */
export function saveSlots(db: Db, catId: string, conceptId: string, before: DialogueSlot[], after: DialogueSlot[]): void {
  for (const s of after) {
    const old = before.find((b) => b.id === s.id);
    if (old && old.status === s.status && old.dontKnowCount === s.dontKnowCount && old.confusedCount === s.confusedCount) continue;
    repo.updateSlot(db, catId, conceptId, s.id, { status: s.status, dontKnowCount: s.dontKnowCount, confusedCount: s.confusedCount });
  }
}

/**
 * Reteach: a slot with no active note goes back to open, so the cat asks it again. That covers answered slots
 * whose notes were crossed out, and skipped slots ("Nauč ma to" on an unknown row).
 */
export function reopenEmptySlots(db: Db, catId: string, conceptId: string): string[] {
  const active = new Set(repo.listActiveStepEntries(db, catId, conceptId).map((e) => e.slotId));
  const reopened: string[] = [];
  for (const row of repo.getSlotProgress(db, catId, conceptId)) {
    if ((row.status === "answered" || row.status === "probing" || row.status === "skipped") && !active.has(row.slotId)) {
      repo.updateSlot(db, catId, conceptId, row.slotId, { status: "open" });
      reopened.push(row.slotId);
    }
  }
  return reopened;
}
