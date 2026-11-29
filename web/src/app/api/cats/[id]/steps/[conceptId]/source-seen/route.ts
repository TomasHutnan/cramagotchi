import { getDemoTopic, getStep } from "@/server/content/topics";
import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string; conceptId: string }> }) {
  const { id, conceptId } = await ctx.params;
  const db = getDb();
  if (!repo.getCat(db, id) || !getStep(getDemoTopic(), conceptId)) {
    return Response.json({ error: "unknown cat or step" }, { status: 404 });
  }
  repo.markSourceSeen(db, id, conceptId);
  return Response.json({ ok: true });
}
