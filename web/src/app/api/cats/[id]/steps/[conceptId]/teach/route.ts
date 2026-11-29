import { z } from "zod";
import { teach } from "@/server/ai/teach";
import { getDemoTopic, getStep, localize } from "@/server/content/topics";
import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";

// Length is checked in teach(), so an over-long message gets the cat's dizzy reply instead of a 400.
const Body = z.object({ text: z.string().max(5000), pasted: z.boolean() });

export async function POST(req: Request, ctx: { params: Promise<{ id: string; conceptId: string }> }) {
  const { id, conceptId } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "body must be { text: string, pasted: boolean }" }, { status: 400 });

  const db = getDb();
  const step = getStep(getDemoTopic(), conceptId);
  if (!repo.getCat(db, id) || !step) return Response.json({ error: "unknown cat or step" }, { status: 404 });

  const result = await teach(db, { catId: id, conceptId, goal: localize(step.goal), ...parsed.data });
  const status = result.ok ? 200 : result.refusal === "locked" ? 403 : 422;
  return Response.json(result, { status });
}
