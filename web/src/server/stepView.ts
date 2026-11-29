import { getDemoTopic, getStep, localize } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";

export type ChatItem =
  | { kind: "student"; id: string; text: string }
  | { kind: "notes"; id: string; notes: { id: string; text: string; active: boolean }[] }
  | { kind: "cat"; id: string; text: string };

export interface StepView {
  catId: string;
  conceptId: string;
  order: number;
  name: string;
  goal: string;
  /** Read-first text. Sent to the client only for the sheet; never part of the chat or any prompt. */
  source: string;
  status: repo.StepStatus;
  sourceSeen: boolean;
  activeEntries: number;
  chat: ChatItem[];
}

/** Rebuilds the chat: each student message, then the notes it produced, then the cat's follow-up. */
export function buildChat(messages: repo.Message[], entries: repo.NotebookEntry[]): ChatItem[] {
  const bySource = new Map<string, repo.NotebookEntry[]>();
  for (const e of entries) bySource.set(e.sourceMessageId, [...(bySource.get(e.sourceMessageId) ?? []), e]);
  return messages.flatMap((m): ChatItem[] => {
    if (m.role === "cat") return [{ kind: "cat", id: m.id, text: m.text }];
    const notes = bySource.get(m.id) ?? [];
    const items: ChatItem[] = [{ kind: "student", id: m.id, text: m.text }];
    if (notes.length > 0) {
      items.push({ kind: "notes", id: `notes-${m.id}`, notes: notes.map((n) => ({ id: n.id, text: n.text, active: n.active })) });
    }
    return items;
  });
}

export function getStepView(db: Db, catId: string, conceptId: string): StepView | undefined {
  const step = getStep(getDemoTopic(), conceptId);
  const progress = repo.getStepProgress(db, catId, conceptId);
  if (!step || !progress) return undefined;
  const entries = repo.listEntries(db, catId).filter((e) => e.conceptId === conceptId);
  return {
    catId,
    conceptId,
    order: step.order,
    name: localize(step.name),
    goal: localize(step.goal),
    source: localize(step.source),
    status: progress.status,
    sourceSeen: progress.sourceSeen,
    activeEntries: entries.filter((e) => e.active).length,
    chat: buildChat(repo.listStepMessages(db, catId, conceptId), entries),
  };
}
