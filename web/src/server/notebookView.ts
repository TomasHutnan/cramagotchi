import { getDemoTopic, getSteps, localize } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";

export interface NotebookPage {
  conceptId: string;
  order: number;
  name: string;
  locked: boolean;
  /** Empty for locked pages: their content is "???". */
  notes: { id: string; text: string; active: boolean; sourceText: string }[];
}

export function getNotebook(db: Db, catId: string): NotebookPage[] {
  const progress = new Map(repo.getProgress(db, catId).map((p) => [p.conceptId, p.status]));
  const entries = repo.listEntries(db, catId);
  return getSteps(getDemoTopic()).map((step) => {
    const locked = (progress.get(step.id) ?? "locked") === "locked";
    return {
      conceptId: step.id,
      order: step.order,
      name: localize(step.name),
      locked,
      notes: locked
        ? []
        : entries
            .filter((e) => e.conceptId === step.id)
            .map((e) => ({ id: e.id, text: e.text, active: e.active, sourceText: e.sourceText })),
    };
  });
}
