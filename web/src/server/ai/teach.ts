import { z } from "zod";
import { t } from "@/lib/i18n";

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
