/**
 * Answering engine shared by the quick check and the final exam.
 * slot gate (no active note under the question's slots: unknown, the LLM is NOT called) -> answer -> validate citations in code.
 * Grading happens in game/grading.ts, never here and never in the model.
 */
import { z } from "zod";
import { t } from "@/lib/i18n";
import { slotExistsAt } from "../content/levels";
import { findSlot, localize, topicOfConcept, OPTION_IDS, type Level, type OptionId, type Question } from "../content/topics";
import type { Db } from "../db";
import * as repo from "../db/repo";
import { cosineSimilarity, llm, mockEmbedding } from "./client";
import { forgottenSlotIds } from "../freshness";
import { ANSWER_SYSTEM, buildAnswerUser } from "./prompts";

/** Most recent notes first, at most 6 (docs/DIALOGUE.md, "Answering with slots"). */
export const MAX_SLOT_NOTES = 6;

export const AnswerReplySchema = z.object({
  choice: z.enum(OPTION_IDS).nullable(),
  citedEntryIds: z.array(z.string()).max(10),
  line: z.string().trim().max(300),
});
export type AnswerReply = z.infer<typeof AnswerReplySchema>;

export interface RetrievedNote {
  /** Short id shown to the model ("n1"); mapped back to the real entry id in code. */
  alias: string;
  entryId: string;
  text: string;
}

export interface QuestionResult {
  choice: OptionId | null;
  unknown: boolean;
  citedEntryIds: string[];
  line: string;
  /** How many notes passed the gate (0 means the LLM was not called). */
  retrieved: number;
}

/** The question's slots that exist at this level. Exam questions may name slots of several steps of the topic. */
export function questionSlotIds(q: Question, level: Level): string[] {
  const topic = topicOfConcept(q.concept);
  return (q.slots ?? []).filter((id) => {
    const slot = topic && findSlot(topic, id)?.slot;
    return slot !== undefined && slotExistsAt(slot, level);
  });
}

/**
 * The slot gate: active notes filed under the question's slots, most recent first, at most 6. No embeddings.
 * A forgotten slot (newest note 7 or more days old, no finished exam) counts as empty (TASK7 part 4).
 */
export function slotNotes(db: Db, catId: string, q: Question, level: Level): RetrievedNote[] {
  const topic = topicOfConcept(q.concept);
  const forgotten = topic ? forgottenSlotIds(db, catId, topic) : new Set<string>();
  return repo
    .listActiveSlotEntries(db, catId, questionSlotIds(q, level).filter((id) => !forgotten.has(id)), MAX_SLOT_NOTES)
    .map((e, i) => ({ alias: `n${i + 1}`, entryId: e.id, text: e.text }));
}

/**
 * Deterministic offline answer: choose the option sharing the most word stems with the notes
 * (none shared: null). Cites the notes that share a stem with the chosen option.
 */
export function mockAnswer(q: Question, notes: RetrievedNote[]): AnswerReply {
  const notesVec = mockEmbedding(notes.map((n) => n.text).join(" "));
  let best: { id: OptionId; score: number } | null = null;
  for (const o of q.options) {
    const score = cosineSimilarity(mockEmbedding(localize(o.text)), notesVec);
    if (score > 0 && (!best || score > best.score)) best = { id: o.id, score };
  }
  if (!best) return { choice: null, citedEntryIds: [], line: t().unknownLine };
  const option = localize(q.options.find((o) => o.id === best.id)!.text);
  const cited = notes.filter((n) => cosineSimilarity(mockEmbedding(n.text), mockEmbedding(option)) > 0);
  const used = cited.length > 0 ? cited : [notes[0]];
  return { choice: best.id, citedEntryIds: used.map((n) => n.alias), line: `Mám zapísané: ${used[0].text}` };
}

export async function answerQuestion(db: Db, catId: string, q: Question, level: Level): Promise<QuestionResult> {
  const notes = slotNotes(db, catId, q, level);
  const unknown = (line = t().unknownLine): QuestionResult => ({ choice: null, unknown: true, citedEntryIds: [], line, retrieved: notes.length });

  // Gate: no note under the question's slots -> "Nobody taught me that", and no LLM call at all.
  if (notes.length === 0) return unknown();

  const options = q.options.map((o) => ({ id: o.id, text: localize(o.text) }));
  let reply: AnswerReply;
  try {
    reply = await llm.chatJson({
      kind: "answer",
      catId,
      temperature: 0,
      system: ANSWER_SYSTEM,
      user: buildAnswerUser(localize(q.text), options, notes.map((n) => ({ id: n.alias, text: n.text })), q.code),
      schema: AnswerReplySchema,
      mock: () => mockAnswer(q, notes),
    });
  } catch (err) {
    console.warn(`[answer] invalid LLM reply for ${q.id}, counting as unknown: ${String(err)}`);
    return unknown();
  }

  // Validate in code: the choice must be one of this question's options, and at least one cited id
  // must be a note that was actually retrieved. Invented ids are dropped; none left means unknown.
  const byAlias = new Map(notes.map((n) => [n.alias, n.entryId]));
  const byId = new Set(notes.map((n) => n.entryId));
  const cited = [
    ...new Set(reply.citedEntryIds.map((c) => byAlias.get(c.trim()) ?? (byId.has(c.trim()) ? c.trim() : undefined)).filter((x): x is string => !!x)),
  ];
  const validChoice = reply.choice !== null && q.options.some((o) => o.id === reply.choice);
  if (!validChoice || cited.length === 0) return unknown();

  return { choice: reply.choice, unknown: false, citedEntryIds: cited, line: reply.line || t().unknownLine, retrieved: notes.length };
}
