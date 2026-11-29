import { askFor, levelIn, slotsFor } from "./content/levels";
import { DEMO_TOPIC_ID, getSteps, getTopic, localize } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { slotFreshness, type Freshness } from "./freshness";

export interface NotebookNote {
  id: string;
  text: string;
  active: boolean;
  sourceText: string;
}

/** One question of the step, in the cat's level wording, with the notes filed under it. */
export interface NotebookSlot {
  id: string;
  question: string;
  skipped: boolean;
  /** Null for a slot without notes. Ink: fresh 100 %, fading 55 %, forgotten 25 %. */
  freshness: Freshness | null;
  notes: NotebookNote[];
}

export interface NotebookPage {
  conceptId: string;
  order: number;
  name: string;
  locked: boolean;
  /** Empty for locked pages: their content is "???". */
  slots: NotebookSlot[];
}

/** The notebook reads as a question-and-answer sheet: per step, the slot questions with the notes under them. */
export function getNotebook(db: Db, catId: string, topicId: string = DEMO_TOPIC_ID): NotebookPage[] {
  const topic = getTopic(topicId);
  if (!topic) return [];
  const cat = repo.getCat(db, catId);
  const level = levelIn(topic, cat?.level ?? "older");
  const progress = new Map(repo.getProgress(db, catId).map((p) => [p.conceptId, p.status]));
  const entries = repo.listEntries(db, catId);
  const fresh = slotFreshness(db, catId, topic);
  return getSteps(topic).map((step) => {
    const locked = (progress.get(step.id) ?? "locked") === "locked";
    // Read only: rows that do not exist yet count as open.
    const status = new Map(repo.getSlotProgress(db, catId, step.id).map((r) => [r.slotId, r.status]));
    return {
      conceptId: step.id,
      order: step.order,
      name: localize(step.name),
      locked,
      slots: locked
        ? []
        : slotsFor(step, level).map((slot) => ({
            id: slot.id,
            question: localize(askFor(slot, level)),
            skipped: status.get(slot.id) === "skipped",
            freshness: fresh.get(slot.id) ?? null,
            notes: entries
              .filter((e) => e.conceptId === step.id && e.slotId === slot.id)
              .map((e) => ({ id: e.id, text: e.text, active: e.active, sourceText: e.sourceText })),
          })),
    };
  });
}
