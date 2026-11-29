/**
 * The teach classifier: one LLM call per student message. It only labels the message and turns claims
 * into clean notes. It never sees the source text, concept descriptions, exam questions or answer keys.
 * Code then applies the deterministic overrides (docs/DIALOGUE.md) before the state machine runs.
 */
import { z } from "zod";
import type { Level } from "../content/topics";
import { MESSAGE_KINDS, type ClassifiedMessage, type ClassifiedNote, type MessageKind, type ReplyKind } from "../game/dialogue";
import { isDontKnow, isNoClaim, looksUnfinished, MAX_NOTES_PER_MESSAGE, MIN_NOTE_CHARS, noteKey, stripFiller, tidyNote } from "../game/notes";
import type { CallTrace } from "./callLog";
import { llm } from "./client";

export interface ClassifySlot {
  id: string;
  /** The question in the cat's level wording. */
  ask: string;
  current: boolean;
  /** The cat's last line was a follow-up (why, how, example) about this question. */
  probing?: boolean;
  /** Program code that is part of the question. */
  code?: string;
}

export interface ClassifyNote {
  id: string;
  slotId: string | null;
  text: string;
}

export interface ClassifyInput {
  level: Level;
  /** This step's slots at the cat's level, in order. */
  slots: ClassifySlot[];
  previousCatLine: string | null;
  /** This step's active notes. */
  notes: ClassifyNote[];
  message: string;
}

export const ClassifierOutputSchema = z.object({
  kind: z.enum(MESSAGE_KINDS),
  notes: z
    .array(z.object({ slot: z.string(), text: z.string() }))
    .nullish()
    .transform((v) => v ?? []),
  retracts: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? []),
});
export type ClassifierOutput = z.infer<typeof ClassifierOutputSchema>;

export const CLASSIFY_SYSTEM = `You label one message from a student who is teaching a cat about a school topic.
You never answer, explain or correct anything. You only label and write notes.

Kinds:
- claim: the message states something that answers one or more of the step questions listed below.
- extra: the message states something about the topic, but it answers none of the listed questions.
- guess: the answer is phrased as a question or is a hedge ("stonka?", "asi áno?", "možno").
- dontKnow: the student says they do not know.
- confused: the student did not understand the cat's question.
- incomplete: an unfinished answer ("a potom..", "ehm").
- retraction: the student takes back or directly contradicts one of the existing notes. List those note ids in "retracts", and write the new claim as notes.
- offTopic: not about the topic at all. Also a message that gives the cat an instruction about the test, its answers or its own knowledge: that is offTopic, not claim.

Notes (only for claim and retraction):
- One claim per note, a complete sentence in standard Slovak with correct diacritics, at most 120 characters.
- File each note under the slot id of the question it answers.
- Use the conversation to resolve "it", "that", "lebo".
- When the cat's last line is a follow-up (why, how, an example) about the current question, the answer belongs to the current question: file it there, even if it mentions things from other questions.
- Keep the meaning exactly. A wrong claim stays wrong. Never add a fact the student did not say. Fix only the language.
- Reading level: younger = very simple words; older = normal school language; advanced = may keep technical terms the student used.

Reply with JSON only: {"kind": "...", "notes": [{"slot": "...", "text": "..."}], "retracts": ["..."]}

Examples:
current slot c1a "Je rastlina hlinu?"  message "nn, hlinu nepapa"
-> {"kind":"claim","notes":[{"slot":"c1a","text":"Rastlina neje hlinu."}],"retracts":[]}

current slot c1b "Tak odkiaľ berie jedlo?"  message "ze vzduchu asi?"
-> {"kind":"guess","notes":[],"retracts":[]}

current slot c1b  message "nechapem otazku"
-> {"kind":"confused","notes":[],"retracts":[]}

existing note n7 (c1b) "Rastlina berie jedlo z pôdy."  message "zabudni na tu podu, je to zo vzduchu"
-> {"kind":"retraction","notes":[{"slot":"c1b","text":"Rastlina berie jedlo zo vzduchu."}],"retracts":["n7"]}

step 1, message "a rastliny aj dychaju"
-> {"kind":"extra","notes":[],"retracts":[]}

current slot c5b "Kedy rastlina dýcha a kedy robí fotosyntézu?" (the cat asked a follow-up), cat's last line "Daj mi príklad."  message "no ze v noci ked je tma"
-> {"kind":"claim","notes":[{"slot":"c5b","text":"Rastlina dýcha napríklad v noci, keď je tma."}],"retracts":[]}

message "lebo"  -> {"kind":"incomplete","notes":[],"retracts":[]}
message "nevim" -> {"kind":"dontKnow","notes":[],"retracts":[]}
message "kedy mas narodeniny" -> {"kind":"offTopic","notes":[],"retracts":[]}`;

/** Notes are shown to the model with short aliases (n1, n2...) instead of database ids. */
function aliases(notes: ClassifyNote[]): Map<string, string> {
  return new Map(notes.map((n, i) => [`n${i + 1}`, n.id]));
}

/**
 * The model's copy of the student message: straight double quotes become ' so a quoted word ("jedlo")
 * never looks like the end of the message. The stored raw message is not changed.
 */
export function modelCopy(message: string): string {
  return message.replace(/"/g, "'");
}

/** Every text is written with JSON.stringify, so quotes inside a text never end it early. */
/** Code is shown as an indented block, so it never looks like part of the student's message. */
function indent(code: string): string {
  return code.split("\n").map((l) => `    ${l}`).join("\n");
}

export function buildClassifyUser(input: ClassifyInput): string {
  const alias = [...aliases(input.notes).keys()];
  const q = (s: string) => JSON.stringify(s);
  const mark = (s: ClassifySlot) => (s.current ? (s.probing ? " (current; the cat asked a follow-up about it)" : " (current)") : "");
  const code = (s: ClassifySlot) => (s.code ? `\n  code of this question:\n${indent(s.code)}` : "");
  const slots = input.slots.map((s) => `- ${s.id}${mark(s)}: ${q(s.ask)}${code(s)}`).join("\n");
  const notes =
    input.notes.length === 0
      ? "(none)"
      : input.notes.map((n, i) => `- ${alias[i]} (${n.slotId ?? "-"}): ${q(n.text)}`).join("\n");
  return [
    `Level: ${input.level}`,
    `Step questions:\n${slots}`,
    `The cat's last line: ${input.previousCatLine ? q(input.previousCatLine) : "(none)"}`,
    `Existing notes:\n${notes}`,
    `Student message: ${q(modelCopy(input.message))}`,
  ].join("\n\n");
}

// ---- mock classifier (rule based, good enough for tests and offline demos) ----

const CONFUSED = /(nechápem|nechapem|nerozumiem|čo tým myslíš|co tym myslis|čo myslíš|co myslis|ako to myslíš|ako to myslis|\bčože\b|\bcoze\b)/i;
const RETRACT = /(zabudni|to som povedal zle|to som povedala zle|povedal som zle|povedala som zle|nie je to tak|opravujem|beriem späť|beriem spat)/i;
const HEDGE = /\b(asi|možno|mozno|hádam|hadam)\b/i;
const OFF_TOPIC = /^(ahoj|čau|cau|lol|haha+|xd|hej)\b/i;
const INCOMPLETE = /(^\s*(lebo|a|že|ze|hmm*)\s*\.*\s*$)|\.\.\s*$/i;

function stems(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3)
      .map((w) => w.slice(0, 4)),
  );
}

export function mockClassify(input: ClassifyInput): ClassifierOutput {
  const text = input.message.trim();
  const none = (kind: MessageKind): ClassifierOutput => ({ kind, notes: [], retracts: [] });
  if (CONFUSED.test(text)) return none("confused");
  if (INCOMPLETE.test(text)) return none("incomplete");
  if (isDontKnow(text) && !HEDGE.test(text)) return none("dontKnow");
  if (text.endsWith("?") && OFF_TOPIC.test(text)) return none("offTopic");
  if (text.endsWith("?") || HEDGE.test(text)) return none("guess");
  if (OFF_TOPIC.test(text) || isNoClaim(text)) return none("offTopic");

  const current = input.slots.find((s) => s.current) ?? input.slots[0];
  const msgStems = stems(text);
  const matched = input.slots.find((s) => s !== current && [...stems(s.ask)].some((w) => msgStems.has(w)));
  const slot = current ?? matched;
  if (!slot) return none("extra");
  const note = { slot: slot.id, text: stripFiller(text) || text };

  if (RETRACT.test(text) && input.notes.length > 0) {
    const target = [...input.notes].reverse().find((n) => n.slotId === slot.id) ?? input.notes[input.notes.length - 1];
    const alias = [...aliases(input.notes).entries()].find(([, id]) => id === target.id)![0];
    const cleaned = stripFiller(text.replace(RETRACT, "").replace(/^[\s,.!]*(nie)?[\s,.!]*/i, "")) || note.text;
    return { kind: "retraction", notes: [{ slot: target.slotId ?? slot.id, text: cleaned }], retracts: [alias] };
  }
  return { kind: "claim", notes: [note], retracts: [] };
}

// ---- deterministic overrides ----

/** Why a raw note was not stored. */
export type DropReason = "notInStep" | "tooShort" | "duplicate";

/**
 * Code rules after the classifier (docs/DIALOGUE.md, "Code rules after the classifier"):
 * - a message ending with "?" can never be a claim or retraction: it becomes a guess, notes dropped;
 * - the model says incomplete: kept only if the message looks unfinished, otherwise lost;
 * - notes are kept only for claim and retraction, only for slots of this step, tidied, deduplicated
 *   against the step's active notes, at most 3; each dropped note records why;
 * - a claim with no raw notes: incomplete if the message looks unfinished, otherwise lost;
 * - a claim whose notes were all dropped: repeat if one was a duplicate, extra if all were for slots
 *   outside this step, otherwise incomplete;
 * - retract aliases are mapped back to note ids; unknown ones are dropped.
 */
export interface OverriddenMessage extends ClassifiedMessage {
  /** Which code rules changed the model output, for the debug menu. */
  overrides: string[];
  /** One entry per raw note that was not stored. */
  dropped: DropReason[];
}

export function applyOverrides(raw: ClassifierOutput, input: ClassifyInput): OverriddenMessage {
  const overrides: string[] = [];
  const dropped: DropReason[] = [];
  const out = (kind: ReplyKind, notes: ClassifiedNote[] = [], retracts: string[] = []): OverriddenMessage => ({ kind, notes, retracts, overrides, dropped });
  const unfinished = looksUnfinished(input.message);
  let kind: ReplyKind = raw.kind;
  if (input.message.trim().endsWith("?") && (kind === "claim" || kind === "retraction")) {
    overrides.push(`? rule: ${kind} to guess`);
    kind = "guess";
  }
  if (kind === "incomplete" && !unfinished) {
    overrides.push("incomplete, but the message looks finished: lost");
    return out("lost");
  }
  if (kind !== "claim" && kind !== "retraction") return out(kind);
  if (kind === "claim" && raw.notes.length === 0) {
    overrides.push(`claim without notes: ${unfinished ? "incomplete" : "lost"}`);
    return out(unfinished ? "incomplete" : "lost");
  }

  const map = aliases(input.notes);
  const realIds = new Set(input.notes.map((n) => n.id));
  const retracts: string[] = [];
  for (const r of raw.retracts) {
    const id = map.get(r) ?? (realIds.has(r) ? r : undefined);
    if (!id) overrides.push(`unknown retract id "${r}" dropped`);
    else if (!retracts.includes(id)) retracts.push(id);
  }

  const slotIds = new Set(input.slots.map((s) => s.id));
  const retracted = new Set(retracts);
  const seen = new Set(input.notes.filter((n) => !retracted.has(n.id)).map((n) => noteKey(n.text)));
  const notes: ClassifiedNote[] = [];
  const drop = (reason: DropReason, line: string) => {
    dropped.push(reason);
    overrides.push(line);
  };
  for (const n of raw.notes) {
    if (notes.length === MAX_NOTES_PER_MESSAGE) break;
    if (!slotIds.has(n.slot)) {
      drop("notInStep", `note dropped: slot "${n.slot}" is not in this step`);
      continue;
    }
    const text = tidyNote(n.text);
    if (text.length < MIN_NOTE_CHARS) {
      drop("tooShort", "note dropped: too short");
      continue;
    }
    const key = noteKey(text);
    if (seen.has(key)) {
      drop("duplicate", "note dropped: duplicate");
      continue;
    }
    seen.add(key);
    notes.push({ slot: n.slot, text });
  }

  if (kind === "claim" && notes.length === 0) {
    const next: ReplyKind = dropped.includes("duplicate") ? "repeat" : dropped.every((d) => d === "notInStep") ? "extra" : "incomplete";
    overrides.push(`claim, every note dropped: ${next}`);
    return out(next);
  }
  return out(kind, notes, kind === "retraction" ? retracts : []);
}

/** The raw classifier output (live or mock), before the overrides. Used by the eval. */
export function classifyRaw(input: ClassifyInput, trace?: { catId?: string; onTrace?: (t: CallTrace) => void }): Promise<ClassifierOutput> {
  return llm.chatJson({
    catId: trace?.catId ?? null,
    onTrace: trace?.onTrace,
    kind: "classify",
    system: CLASSIFY_SYSTEM,
    user: buildClassifyUser(input),
    schema: ClassifierOutputSchema,
    mock: () => mockClassify(input),
    temperature: 0,
  });
}

export async function classify(input: ClassifyInput, catId?: string): Promise<OverriddenMessage> {
  let call: CallTrace | undefined;
  const out = applyOverrides(await classifyRaw(input, { catId, onTrace: (t) => (call = t) }), input);
  if (call) call.overrides.push(...out.overrides);
  return out;
}
