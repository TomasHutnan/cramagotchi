import { getCatLines } from "./content/catLines";
import { goalFor, sourceFor } from "./content/levels";
import { findStep, localize } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { getSwitches } from "./debug/switches";
import { loadSlots, stepLevel } from "./dialogueState";
import { isReady, openingLine } from "./game/dialogue";
import { seedKey } from "./game/lines";
import { reopenForgottenSlots } from "./freshness";

export type ChatItem =
  | { kind: "student"; id: string; text: string }
  | { kind: "notes"; id: string; notes: { id: string; text: string; active: boolean }[] }
  | { kind: "cat"; id: string; text: string; code?: string };

export interface StepSlotView {
  id: string;
  status: repo.SlotStatus;
  /** Program code of the slot question, shown as a code block under the cat's bubble. */
  code?: string;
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

/**
 * Rebuilds the chat: each student message, then the notes it produced, then the cat's reply.
 * A cat bubble that moves to a slot with code carries that code (once per slot, not on follow-ups).
 */
export function buildChat(messages: repo.Message[], entries: repo.NotebookEntry[], slotCode: Map<string, string> = new Map()): ChatItem[] {
  const bySource = new Map<string, repo.NotebookEntry[]>();
  for (const e of entries) bySource.set(e.sourceMessageId, [...(bySource.get(e.sourceMessageId) ?? []), e]);
  let lastCatSlot: string | null = null;
  return messages.flatMap((m): ChatItem[] => {
    if (m.role === "cat") {
      const code = m.slotId && m.slotId !== lastCatSlot ? slotCode.get(m.slotId) : undefined;
      lastCatSlot = m.slotId;
      return [code ? { kind: "cat", id: m.id, text: m.text, code } : { kind: "cat", id: m.id, text: m.text }];
    }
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
  // Loading the teach screen reopens forgotten slots, so the cat asks them again (TASK7 part 4).
  reopenForgottenSlots(db, catId, conceptId);
  const slots = loadSlots(db, cat, step);
  const entries = repo.listEntries(db, catId).filter((e) => e.conceptId === conceptId);
  const messages = repo.listStepMessages(db, catId, conceptId);
  const opening = openingLine(slots, getCatLines(), { catKey: seedKey(cat.name), conceptId, messageCount: messages.length });
  const slotCode = new Map(slots.flatMap((s) => (s.code ? [[s.id, s.code] as const] : [])));
  const chat = buildChat(messages, entries, slotCode);
  const openingCode = (() => {
    const cur = slots.find((s) => s.status === "open" || s.status === "probing");
    return cur?.code;
  })();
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
    slots: slots.map((s) => ({ id: s.id, status: s.status, ...(s.code ? { code: s.code } : {}) })),
    ready: isReady(slots),
    opening,
    chat: chat.length === 0 ? [{ kind: "cat", id: "opening", text: opening, ...(openingCode ? { code: openingCode } : {}) }] : chat,
  };
}
