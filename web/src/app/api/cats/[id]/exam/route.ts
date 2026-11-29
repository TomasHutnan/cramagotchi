import { runExam } from "@/server/checks";
import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";

/** The final exam (TASK7). 403 { error: "locked" } until every step is passed. Each run is a new check. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const db = getDb();
  if (!repo.getCat(db, id)) return Response.json({ error: "unknown cat" }, { status: 404 });
  const result = await runExam(db, id);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.error === "locked" ? 403 : 422 });
  return Response.json(result);
}
