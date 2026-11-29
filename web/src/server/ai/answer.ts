/**
 * Answering engine shared by the quick check and the final exam.
 * retrieve -> gate (no relevant note: unknown, the LLM is NOT called) -> answer -> validate citations in code.
 * Grading happens in game/grading.ts, never here and never in the model.
 */
import { z } from "zod";
import { t } from "@/lib/i18n";
import { localize, OPTION_IDS, type OptionId, type Question } from "../content/topics";
import type { Db } from "../db";
import * as repo from "../db/repo";
import { getEnv } from "../env";
import { cosineSimilarity, llm, mockEmbedding } from "./client";
import { embedTexts } from "./embeddings";
import { ANSWER_SYSTEM, buildAnswerUser } from "./prompts";

export const MAX_RETRIEVED = 5;
/**
 * Mock bag-of-words vectors of a short note and a long question score low even when they share a word,
 * so mock mode counts any shared word stem as relevant. Live mode uses RELEVANCE_THRESHOLD (tuned by the eval).
 */
export const MOCK_RELEVANCE_THRESHOLD = 0.05;

export function relevanceThreshold(): number {
  const env = getEnv();
  return env.llmMode === "mock" ? MOCK_RELEVANCE_THRESHOLD : env.relevanceThreshold;
}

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
  score: number;
}

export interface QuestionResult {
  choice: OptionId | null;
  unknown: boolean;
  citedEntryIds: string[];
  line: string;
  /** How many notes passed the gate (0 means the LLM was not called). */
  retrieved: number;
}

/** The retrieval query: the question with its options, so a note about any option's idea can be found. */
export function retrievalText(q: Question): string {
  return [localize(q.text), ...q.options.map((o) => localize(o.text))].join("\n");
}

/** Active notes from all pages above the threshold, best first, at most 5. */
export async function retrieve(db: Db, catId: string, q: Question): Promise<RetrievedNote[]> {
  const entries = repo.listActiveEntriesWithEmbeddings(db, catId);
  if (entries.length === 0) return [];
  const [qv] = await embedTexts(db, [retrievalText(q)]);
  const threshold = relevanceThreshold();
  return entries
    .map((e) => ({ entryId: e.id, text: e.text, score: cosineSimilarity(qv, e.embedding) }))
    .filter((e) => e.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RETRIEVED)
    .map((e, i) => ({ alias: `n${i + 1}`, ...e }));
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

export async function answerQuestion(db: Db, catId: string, q: Question): Promise<QuestionResult> {
  const notes = await retrieve(db, catId, q);
  const unknown = (line = t().unknownLine): QuestionResult => ({ choice: null, unknown: true, citedEntryIds: [], line, retrieved: notes.length });

  // Gate: nothing relevant in the notebook -> "Nobody taught me that", and no LLM call at all.
  if (notes.length === 0) return unknown();

  const options = q.options.map((o) => ({ id: o.id, text: localize(o.text) }));
  let reply: AnswerReply;
  try {
    reply = await llm.chatJson({
      kind: "answer",
      temperature: 0,
      system: ANSWER_SYSTEM,
      user: buildAnswerUser(localize(q.text), options, notes.map((n) => ({ id: n.alias, text: n.text }))),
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
