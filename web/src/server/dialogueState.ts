/** Glue between the slot_progress rows, the topic content at the cat's level, and the pure state machine. */
import { askFor, askSimpleFor, slotsFor } from "./content/levels";
import { getDemoTopic, getStep, localize, type StepConcept } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import type { DialogueSlot } from "./game/dialogue";

/** Creates the step's slot rows for the cat's level (all open) if they do not exist yet. */
export function openStep(db: Db, catId: string, conceptId: string): void {
  const cat = repo.getCat(db, catId);
  const step = getStep(getDemoTopic(), conceptId);
  if (!cat || !step) return;
  repo.ensureSlotProgress(db, catId, conceptId, slotsFor(step, cat.level).map((s) => s.id));
}

/** The step's slots at the cat's level, with status, counters and the level wording. */
export function loadSlots(db: Db, cat: repo.Cat, step: StepConcept): DialogueSlot[] {
  const slots = slotsFor(step, cat.level);
  repo.ensureSlotProgress(db, cat.id, step.id, slots.map((s) => s.id));
  const rows = new Map(repo.getSlotProgress(db, cat.id, step.id).map((r) => [r.slotId, r]));
  return slots.map((s) => {
    const row = rows.get(s.id)!;
    return {
      id: s.id,
      status: row.status,
      dontKnowCount: row.dontKnowCount,
      confusedCount: row.confusedCount,
      ask: localize(askFor(s, cat.level)),
      askSimple: localize(askSimpleFor(s, cat.level)),
      probe: s.probe,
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
