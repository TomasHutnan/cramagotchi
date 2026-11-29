import { getCatLines } from "./content/catLines";
import { goalFor, sourceFor } from "./content/levels";
import { findStep, localize } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { getSwitches } from "./debug/switches";
import { loadSlots, stepLevel } from "./dialogueState";
import { isReady, openingLine } from "./game/dialogue";
import { seedKey } from "./game/lines";

export type ChatItem =
  | { kind: "student"; id: string; text: string }
  | { kind: "notes"; id: string; notes: { id: string; text: string; active: boolean }[] }
  | { kind: "cat"; id: string; text: string };

export interface StepSlotView {
  id: string;
  status: repo.SlotStatus;
}

export interface StepView {
  catId: string;
  conceptId: string;
  topicId: string;
  order: number;
  name: string;
  /** Level wording. */
  goal: string;
  /** Read-first text at the cat's level. Sent to the client only for the sheet; never part of the chat or any prompt. */
  source: string;
  status: repo.StepStatus;
  sourceSeen: boolean;
  activeEntries: number;
  slots: StepSlotView[];
  /** Every slot answered or skipped: "Otestuj ma!" is shown. */
  ready: boolean;
  /** The current slot's question (or the ready line); the first bubble when the chat is empty. */
  opening: string;
  chat: ChatItem[];
}

/** Rebuilds the chat: each student message, then the notes it produced, then the cat's reply. */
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
  const found = findStep(conceptId);
  const step = found?.step;
  const cat = repo.getCat(db, catId);
  const progress = repo.getStepProgress(db, catId, conceptId);
  if (!step || !cat || !progress) return undefined;
  const slots = loadSlots(db, cat, step);
  const entries = repo.listEntries(db, catId).filter((e) => e.conceptId === conceptId);
  const messages = repo.listStepMessages(db, catId, conceptId);
  const opening = openingLine(slots, getCatLines(), { catKey: seedKey(cat.name), conceptId, messageCount: messages.length });
  const chat = buildChat(messages, entries);
  return {
    catId,
    conceptId,
    topicId: found!.topic.id,
    order: step.order,
    name: localize(step.name),
    goal: localize(goalFor(step, stepLevel(cat, step.id))),
    source: localize(sourceFor(step, stepLevel(cat, step.id))),
    status: progress.status,
    // Debug switch "Skip reading sheet": the sheet does not open by itself.
    sourceSeen: progress.sourceSeen || getSwitches().skipReading,
    activeEntries: entries.filter((e) => e.active).length,
    slots: slots.map((s) => ({ id: s.id, status: s.status })),
    ready: isReady(slots),
    opening,
    chat: chat.length === 0 ? [{ kind: "cat", id: "opening", text: opening }] : chat,
  };
}
