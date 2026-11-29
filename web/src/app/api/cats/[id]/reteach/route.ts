import { z } from "zod";
import { findQuestion } from "@/server/content/levels";
import { getTopic } from "@/server/content/topics";
import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";
import { reopenEmptySlots } from "@/server/dialogueState";

const Body = z.object({ checkId: z.string().min(1), questionId: z.string().min(1) });

/**
 * "Nauč ma to znova": crosses out the notes the cat cited for this wrong answer (they stay in the notebook,
 * inactive, never retrieved again) and returns the teach screen of that question's step.
 * The server reads the cited ids from the stored answer; the client cannot deactivate arbitrary notes.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "body must be { checkId, questionId }" }, { status: 400 });

  const db = getDb();
  const check = repo.getCheck(db, parsed.data.checkId);
  const answer = check?.catId === id ? check.answers.find((a) => a.questionId === parsed.data.questionId) : undefined;
  const question = check ? findQuestion(getTopic(check.topicId)!, parsed.data.questionId) : undefined;
  if (!answer || !question) return Response.json({ error: "unknown check or question" }, { status: 404 });

  const crossedOut = answer.correct ? 0 : repo.deactivateEntries(db, id, answer.citedEntryIds);
  // Questions whose notes are all crossed out reopen, so the cat asks them again.
  const reopened = reopenEmptySlots(db, id, question.concept);
  return Response.json({ crossedOut, reopened, href: `/step/${question.concept}` });
}
