import { runExam } from "@/server/checks";
import { findTopic } from "@/server/content/topics";
import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";

/** The final exam of a topic. 403 { error: "locked" } unless the exam is available. Each run is a new check. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; topicId: string }> }) {
  const { id, topicId } = await ctx.params;
  const db = getDb();
  if (!repo.getCat(db, id) || !findTopic(topicId)) return Response.json({ error: "unknown cat or topic" }, { status: 404 });
  const result = await runExam(db, id, topicId);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.error === "locked" ? 403 : 422 });
  return Response.json(result);
}
