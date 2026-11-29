/**
 * The teach dialogue state machine (pure, no I/O). Code runs the conversation; the LLM only labels
 * the student message. Spec: docs/DIALOGUE.md, "Message kinds", "Claims", "Retractions".
 */
import type { CatLines, PoolName } from "../content/catLines";
import type { Probe } from "../content/topics";
import { fillLine, pickLine, type LineSeed } from "./lines";

export const MESSAGE_KINDS = ["claim", "extra", "guess", "dontKnow", "confused", "incomplete", "retraction", "offTopic"] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];
/** The model labels with MESSAGE_KINDS only; code adds lost and repeat (docs/DIALOGUE.md). Stored in messages.kind. */
export const REPLY_KINDS = [...MESSAGE_KINDS, "lost", "repeat"] as const;
export type ReplyKind = (typeof REPLY_KINDS)[number];
/** The probe rule: only a short answer (at most this many words) for one slot is probed. */
export const PROBE_MAX_WORDS = 8;
export type SlotStatus = "open" | "probing" | "answered" | "skipped";
export type DialogueExpression = "gotit" | "curious" | "thinking" | "idle";
export type ClientAction = "pulseRemind" | "offerSkip" | "ready" | "refill";

export interface DialogueSlot {
  id: string;
  status: SlotStatus;
  dontKnowCount: number;
  confusedCount: number;
  /** Level wording, already localized. */
  ask: string;
  askSimple: string;
  probe: Probe | null;
  /** Program code that is part of the question (classifier input; shown under the cat's bubble). */
  code?: string;
}

export interface ClassifiedNote {
  slot: string;
  text: string;
}

/** The classifier output after the deterministic overrides and notes.ts. */
export interface ClassifiedMessage {
  kind: ReplyKind;
  notes: ClassifiedNote[];
  retracts: string[];
}

export interface ActiveNote {
  id: string;
  slotId: string | null;
}

export interface DialogueInput {
  slots: DialogueSlot[];
  message: ClassifiedMessage;
  /** This step's active notes (before this message). */
  notes: ActiveNote[];
  lines: CatLines;
  seed: LineSeed;
  /** Words in the student message (probe rule). Missing counts as a short message. */
  wordCount?: number;
}

export interface DialogueOutput {
  /** The kind after the machine's own checks (a claim without valid notes is incomplete). */
  kind: ReplyKind;
  slots: DialogueSlot[];
  store: ClassifiedNote[];
  retract: string[];
  lines: string[];
  expression: DialogueExpression;
  actions: ClientAction[];
}

export function currentSlot(slots: DialogueSlot[]): DialogueSlot | undefined {
  return slots.find((s) => s.status === "open" || s.status === "probing");
}

export function isReady(slots: DialogueSlot[]): boolean {
  return currentSlot(slots) === undefined;
}

class Speaker {
  out: string[] = [];
  constructor(
    private lines: CatLines,
    private seed: LineSeed,
  ) {}
  pool(name: PoolName): this {
    this.out.push(pickLine(this.lines.pools[name], this.seed, name));
    return this;
  }
  probe(p: Probe): this {
    this.out.push(pickLine(this.lines.probes[p], this.seed, `probe-${p}`));
    return this;
  }
  text(t: string): this {
    this.out.push(t);
    return this;
  }
  /** The probe when the current slot is probing, else the current slot's ask, else the ready line. */
  next(slots: DialogueSlot[]): this {
    const cur = currentSlot(slots);
    if (!cur) return this.pool("ready");
    if (cur.status === "probing" && cur.probe) return this.probe(cur.probe);
    return this.text(cur.ask);
  }
  done(ask: string): string[] {
    return this.out.map((l) => fillLine(l, ask));
  }
}

function withReady(actions: ClientAction[], slots: DialogueSlot[]): ClientAction[] {
  return isReady(slots) && !actions.includes("ready") ? [...actions, "ready"] : actions;
}

/**
 * Applies stored notes to the slots, per the "Claims" rules. Each touched slot changes once per message.
 * The current open slot with a probe is probed only when the message gave notes for exactly one slot and
 * has at most 8 words: a long or multi-slot answer already explains itself.
 */
function applyNotes(slots: DialogueSlot[], notes: ClassifiedNote[], wordCount: number): DialogueSlot[] {
  const cur = currentSlot(slots);
  const touched = new Set(notes.map((n) => n.slot));
  const probe = touched.size === 1 && wordCount <= PROBE_MAX_WORDS;
  return slots.map((s) => {
    if (!touched.has(s.id)) return s;
    if (probe && cur && s.id === cur.id && s.status === "open" && s.probe) return { ...s, status: "probing" };
    return { ...s, status: "answered" };
  });
}

export function respond(input: DialogueInput): DialogueOutput {
  const { lines, seed, message } = input;
  let slots = input.slots.map((s) => ({ ...s }));
  const say = new Speaker(lines, seed);
  const cur = currentSlot(slots);
  const curAsk = cur?.ask ?? "";
  const slotIds = new Set(slots.map((s) => s.id));
  const validNotes = message.notes.filter((n) => slotIds.has(n.slot));

  const wordCount = input.wordCount ?? 0;
  let kind: ReplyKind = message.kind;
  if (kind === "claim" && validNotes.length === 0) kind = "incomplete";

  const result = (
    expression: DialogueExpression,
    actions: ClientAction[] = [],
    store: ClassifiedNote[] = [],
    retract: string[] = [],
  ): DialogueOutput => ({
    kind,
    slots,
    store,
    retract,
    lines: say.done(currentSlot(slots)?.ask ?? curAsk),
    expression,
    actions: withReady(actions, slots),
  });

  switch (kind) {
    case "claim": {
      slots = applyNotes(slots, validNotes, wordCount);
      say.pool("ack").next(slots);
      return result("gotit", [], validNotes);
    }

    case "retraction": {
      const activeIds = new Set(input.notes.map((n) => n.id));
      const retract = [...new Set(message.retracts.filter((id) => activeIds.has(id)))];
      if (retract.length === 0 && validNotes.length === 0) {
        kind = "incomplete";
        say.pool("incomplete");
        return result("curious");
      }
      // Slots whose notes are now all inactive, and that get no new note, reopen.
      const remaining = input.notes.filter((n) => !retract.includes(n.id));
      const newSlots = new Set(validNotes.map((n) => n.slot));
      const hit = new Set(input.notes.filter((n) => retract.includes(n.id)).map((n) => n.slotId));
      slots = slots.map((s) =>
        hit.has(s.id) && !newSlots.has(s.id) && !remaining.some((n) => n.slotId === s.id) ? { ...s, status: "open" } : s,
      );
      slots = applyNotes(slots, validNotes, wordCount);
      if (retract.length > 0) say.pool("retraction");
      else say.pool("ack");
      say.next(slots);
      return result("gotit", [], validNotes, retract);
    }

    case "extra":
      say.pool("extra").next(slots);
      return result("curious");

    case "guess":
      say.pool("guess");
      return result("curious");

    case "incomplete":
      say.pool("incomplete");
      return result("curious");

    case "lost":
      // Nothing usable came back (or the call failed): no state change, the text goes back into the input.
      say.pool("lost");
      return result("thinking", ["refill"]);

    case "repeat":
      say.pool("repeat").next(slots);
      return result("gotit");

    case "offTopic":
      say.pool("offTopic").next(slots);
      return result("idle");

    case "dontKnow": {
      if (!cur) {
        say.pool("dontKnow");
        return result("thinking");
      }
      if (cur.status === "probing") {
        // The probe is optional: the slot already has its claim.
        slots = slots.map((s) => (s.id === cur.id ? { ...s, status: "answered" } : s));
        say.pool("probeSkipped").next(slots);
        return result("thinking");
      }
      const count = cur.dontKnowCount + 1;
      slots = slots.map((s) => (s.id === cur.id ? { ...s, dontKnowCount: count } : s));
      if (count === 1) {
        say.pool("dontKnow");
        return result("thinking", ["pulseRemind"]);
      }
      say.pool("dontKnowAgain");
      return result("thinking", ["offerSkip"]);
    }

    case "confused": {
      if (!cur) {
        say.pool("ready");
        return result("thinking");
      }
      const count = cur.confusedCount + 1;
      slots = slots.map((s) => (s.id === cur.id ? { ...s, confusedCount: count } : s));
      say.pool("confused").text(cur.askSimple);
      return result("thinking", count >= 2 ? ["offerSkip"] : []);
    }
  }
}

/** "Preskočiť": the current slot becomes skipped; the cat moves on. */
export function skipCurrent(slots: DialogueSlot[], lines: CatLines, seed: LineSeed): Omit<DialogueOutput, "kind" | "store" | "retract"> {
  const cur = currentSlot(slots);
  const say = new Speaker(lines, seed);
  if (!cur) {
    say.pool("ready");
    return { slots, lines: say.done(""), expression: "curious", actions: ["ready"] };
  }
  const next = slots.map((s) => (s.id === cur.id ? { ...s, status: "skipped" as const } : s));
  say.pool("skipped").next(next);
  return { slots: next, lines: say.done(currentSlot(next)?.ask ?? ""), expression: "curious", actions: withReady([], next) };
}

/** The first bubble of a step: the current slot's question, or the ready line. */
export function openingLine(slots: DialogueSlot[], lines: CatLines, seed: LineSeed): string {
  const cur = currentSlot(slots);
  if (!cur) return pickLine(lines.pools.ready, seed, "ready");
  if (cur.status === "probing" && cur.probe) return pickLine(lines.probes[cur.probe], seed, `probe-${cur.probe}`);
  return cur.ask;
}
