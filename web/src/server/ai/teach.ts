import { z } from "zod";
import { t } from "@/lib/i18n";
import type { Db } from "../db";
import * as repo from "../db/repo";
import { llm } from "./client";
import { embedTexts } from "./embeddings";
import { buildTeachUser, TEACH_SYSTEM } from "./prompts";

export const MAX_TEACH_CHARS = 300;
const HISTORY_MESSAGES = 6;

export const TEACH_MOODS = ["gotIt", "curious", "confused"] as const;
export type TeachMood = (typeof TEACH_MOODS)[number];

export const TeachReplySchema = z.object({
  understood: z.array(z.string().trim().min(1).max(200)).max(3),
  followUp: z.string().trim().min(1).max(200),
  mood: z.enum(TEACH_MOODS),
});
export type TeachReply = z.infer<typeof TeachReplySchema>;

/** First sentence of the message, so a mock note reads like a note and still keeps the claim. */
export function firstSentence(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  const match = trimmed.match(/^.*?[.!?](?=\s|$)/);
  return (match ? match[0] : trimmed).trim();
}

/**
 * Deterministic offline reply: the note is the student's own first sentence (faithful, never corrected),
 * the follow-up rotates through a fixed Slovak list.
 */
export function mockTeachReply(studentText: string, turn: number): TeachReply {
  const followUps = t().followUps;
  return {
    understood: [firstSentence(studentText)],
    followUp: followUps[turn % followUps.length],
    mood: "gotIt",
  };
}

export type TeachRefusal = "empty" | "tooLong" | "pasted" | "locked";

export type TeachResult =
  | { ok: false; refusal: TeachRefusal; line: string }
  | {
      ok: true;
      studentMessage: { id: string; text: string };
      entries: { id: string; text: string; sourceMessageId: string }[];
      followUp: string;
      mood: TeachMood;
      activeEntries: number;
    };

export interface TeachInput {
  catId: string;
  conceptId: string;
  /** The step's goal: the cat's question. The only topic text the prompt sees. */
  goal: string;
  text: string;
  pasted: boolean;
}

/** Pure validation: what the cat refuses before anything is stored. */
export function validateTeach(text: string, pasted: boolean, status: repo.StepStatus | undefined): TeachRefusal | null {
  if (status !== "current" && status !== "passed") return "locked";
  if (pasted) return "pasted";
  if (text.trim().length === 0) return "empty";
  if (text.length > MAX_TEACH_CHARS) return "tooLong";
  return null;
}

function refusalLine(r: TeachRefusal): string {
  const s = t();
  if (r === "empty") return s.emptyMessage;
  if (r === "locked") return s.stepLocked;
  return s.dizzy;
}

export async function teach(db: Db, input: TeachInput): Promise<TeachResult> {
  const status = repo.getStepProgress(db, input.catId, input.conceptId)?.status;
  const refusal = validateTeach(input.text, input.pasted, status);
  if (refusal) return { ok: false, refusal, line: refusalLine(refusal) };

  const text = input.text.trim();
  const history = repo.listStepMessages(db, input.catId, input.conceptId, HISTORY_MESSAGES);
  // All cat replies in the step, not just the recent history window, so mock follow-ups keep rotating.
  const turn = repo.listStepMessages(db, input.catId, input.conceptId).filter((m) => m.role === "cat").length;
  const studentMessage = repo.insertMessage(db, input.catId, input.conceptId, "student", text);

  let reply: TeachReply;
  try {
    reply = await llm.chatJson({
      kind: "teach",
      temperature: 0.3,
      system: TEACH_SYSTEM,
      user: buildTeachUser(input.goal, history, text),
      schema: TeachReplySchema,
      mock: () => mockTeachReply(text, turn),
    });
  } catch (err) {
    // chatJson already retried once. Safe fallback: no notes, a neutral follow-up.
    console.warn(`[teach] invalid LLM reply, using fallback: ${String(err)}`);
    reply = { understood: [], followUp: t().fallbackFollowUp, mood: "confused" };
  }

  const embeddings = await embedTexts(db, reply.understood);
  const entries = db.transaction(() => {
    const stored = repo.insertEntries(
      db,
      input.catId,
      input.conceptId,
      studentMessage.id,
      reply.understood.map((note, i) => ({ text: note, embedding: embeddings[i] })),
    );
    repo.insertMessage(db, input.catId, input.conceptId, "cat", reply.followUp);
    return stored;
  })();

  return {
    ok: true,
    studentMessage: { id: studentMessage.id, text: studentMessage.text },
    entries: entries.map((e) => ({ id: e.id, text: e.text, sourceMessageId: e.sourceMessageId })),
    followUp: reply.followUp,
    mood: entries.length > 0 ? "gotIt" : reply.mood === "gotIt" ? "curious" : reply.mood,
    activeEntries: repo.countActiveEntries(db, input.catId, input.conceptId),
  };
}
