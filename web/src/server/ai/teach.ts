/**
 * The teach flow (docs/DIALOGUE.md): validate, store the raw message, classify (one LLM call),
 * deterministic overrides, the pure state machine, store notes and slot states, reply.
 * The LLM never writes the cat's lines and never decides the flow.
 */
import { t } from "@/lib/i18n";
import { getCatLines } from "../content/catLines";
import { findStep } from "../content/topics";
import { getSwitches } from "../debug/switches";
import type { Db } from "../db";
import * as repo from "../db/repo";
import { loadSlots, saveSlots, stepLevel } from "../dialogueState";
import {
  currentSlot,
  openingLine,
  respond,
  skipCurrent,
  type ClassifiedMessage,
  type ClientAction,
  type DialogueExpression,
  type DialogueSlot,
  type ReplyKind,
} from "../game/dialogue";
import { pickLine, seedKey, type LineSeed } from "../game/lines";
import { wordCount } from "../game/notes";
import { classify } from "./classify";

export const MAX_TEACH_CHARS = 300;

export type TeachRefusal = "empty" | "tooLong" | "pasted" | "locked";

export interface SlotState {
  id: string;
  status: repo.SlotStatus;
  code?: string;
}

/** The reply shape from docs/DIALOGUE.md, plus the stored student message. */
export interface TeachReply {
  ok: true;
  kind: ReplyKind | "skip";
  studentMessage: { id: string; text: string } | null;
  notes: { id: string; slotId: string; text: string; sourceMessageId: string }[];
  retracted: string[];
  lines: string[];
  expression: DialogueExpression;
  actions: ClientAction[];
  slots: SlotState[];
}

export type TeachResult = { ok: false; refusal: TeachRefusal; line: string } | TeachReply;

export interface TeachInput {
  catId: string;
  conceptId: string;
  text: string;
  pasted: boolean;
}

/** A step can be taught and checked once it is open: current, passed, or done (checked with errors). */
export function stepOpen(status: repo.StepStatus | undefined): boolean {
  return status === "current" || status === "passed" || status === "done";
}

/** Pure validation: what the cat refuses before anything is stored. */
export function validateTeach(text: string, pasted: boolean, status: repo.StepStatus | undefined): TeachRefusal | null {
  if (!stepOpen(status)) return "locked";
  if (pasted) return "pasted";
  if (text.trim().length === 0) return "empty";
  if (text.length > MAX_TEACH_CHARS) return "tooLong";
  return null;
}

function refusalLine(r: TeachRefusal, seed: LineSeed): string {
  if (r === "empty") return t().emptyMessage;
  if (r === "locked") return t().stepLocked;
  return pickLine(getCatLines().pools.refusedPaste, seed, "refusedPaste");
}

const slotStates = (slots: DialogueSlot[]): SlotState[] => slots.map((s) => ({ id: s.id, status: s.status, ...(s.code ? { code: s.code } : {}) }));

/** Before the first message of a step, the opening question is stored so the chat history reads in order. */
export function ensureOpening(db: Db, catId: string, conceptId: string, slots: DialogueSlot[]): void {
  if (repo.listStepMessages(db, catId, conceptId, 1).length > 0) return;
  const catKey = seedKey(repo.getCat(db, catId)?.name ?? catId);
  const line = openingLine(slots, getCatLines(), { catKey, conceptId, messageCount: 0 });
  repo.insertMessage(db, catId, conceptId, "cat", line, { slotId: currentSlot(slots)?.id ?? null });
}

export async function teach(db: Db, input: TeachInput): Promise<TeachResult> {
  const { catId, conceptId } = input;
  const cat = repo.getCat(db, catId);
  const step = findStep(conceptId)?.step;
  const status = cat && step ? repo.getStepProgress(db, catId, conceptId)?.status : undefined;
  const countBefore = repo.listStepMessages(db, catId, conceptId).length;
  // Debug switch "Allow paste" turns off the paste refusal only; the length limit stays.
  const refusal = validateTeach(input.text, input.pasted && !getSwitches().allowPaste, status);
  if (refusal || !cat || !step) {
    const r = refusal ?? "locked";
    return { ok: false, refusal: r, line: refusalLine(r, { catKey: seedKey(cat?.name ?? catId), conceptId, messageCount: countBefore }) };
  }

  const before = loadSlots(db, cat, step);
  ensureOpening(db, catId, conceptId, before);
  const history = repo.listStepMessages(db, catId, conceptId);
  const previousCatLine = [...history].reverse().find((m) => m.role === "cat")?.text ?? null;
  const activeNotes = repo.listActiveStepEntries(db, catId, conceptId);
  const cur = currentSlot(before);

  // Stored raw and unchanged, before the model sees it.
  const text = input.text.trim();
  const studentMessage = repo.insertMessage(db, catId, conceptId, "student", text, { slotId: cur?.id ?? null });

  let classified: ClassifiedMessage;
  try {
    classified = await classify({
      level: stepLevel(cat, conceptId),
      slots: before.map((s) => ({ id: s.id, ask: s.ask, code: s.code, current: s.id === cur?.id, probing: s.id === cur?.id && s.status === "probing" })),
      previousCatLine,
      notes: activeNotes.map((n) => ({ id: n.id, slotId: n.slotId, text: n.text })),
      message: text,
    }, catId);
  } catch (err) {
    // chatJson already retried. Never "incomplete" here: a long, correct message must not get "A? Dokonči to.".
    // "lost": no notes, no state change, and the client puts the text back into the input.
    console.warn(`[teach] classifier failed, treating as lost: ${String(err)}`);
    classified = { kind: "lost", notes: [], retracts: [] };
  }

  const out = respond({
    slots: before,
    message: classified,
    notes: activeNotes.map((n) => ({ id: n.id, slotId: n.slotId })),
    lines: getCatLines(),
    seed: { catKey: seedKey(cat.name), conceptId, messageCount: history.length },
    wordCount: wordCount(text),
  });

  const stored = db.transaction(() => {
    repo.setMessageMeta(db, studentMessage.id, { slotId: out.store[0]?.slot ?? cur?.id ?? null, kind: out.kind });
    if (out.retract.length > 0) repo.deactivateEntries(db, catId, out.retract);
    const entries = repo.insertEntries(
      db,
      catId,
      conceptId,
      studentMessage.id,
      out.store.map((n) => ({ text: n.text, slotId: n.slot })),
    );
    saveSlots(db, catId, conceptId, before, out.slots);
    repo.insertMessage(db, catId, conceptId, "cat", out.lines.join(" "), { slotId: currentSlot(out.slots)?.id ?? null, kind: out.kind });
    return entries;
  })();

  return {
    ok: true,
    kind: out.kind,
    studentMessage: { id: studentMessage.id, text: studentMessage.text },
    notes: stored.map((e) => ({ id: e.id, slotId: e.slotId!, text: e.text, sourceMessageId: e.sourceMessageId })),
    retracted: out.retract,
    lines: out.lines,
    expression: out.expression,
    actions: out.actions,
    slots: slotStates(out.slots),
  };
}

/** "Preskočiť": skips the current slot. */
export function skip(db: Db, catId: string, conceptId: string): TeachResult {
  const cat = repo.getCat(db, catId);
  const step = findStep(conceptId)?.step;
  const status = cat && step ? repo.getStepProgress(db, catId, conceptId)?.status : undefined;
  if (!cat || !step || !stepOpen(status)) {
    return { ok: false, refusal: "locked", line: t().stepLocked };
  }
  const before = loadSlots(db, cat, step);
  ensureOpening(db, catId, conceptId, before);
  const messageCount = repo.listStepMessages(db, catId, conceptId).length;
  const out = skipCurrent(before, getCatLines(), { catKey: seedKey(cat.name), conceptId, messageCount });
  db.transaction(() => {
    saveSlots(db, catId, conceptId, before, out.slots);
    repo.insertMessage(db, catId, conceptId, "cat", out.lines.join(" "), { slotId: currentSlot(out.slots)?.id ?? null, kind: "skip" });
  })();
  return {
    ok: true,
    kind: "skip",
    studentMessage: null,
    notes: [],
    retracted: [],
    lines: out.lines,
    expression: out.expression,
    actions: out.actions,
    slots: slotStates(out.slots),
  };
}
