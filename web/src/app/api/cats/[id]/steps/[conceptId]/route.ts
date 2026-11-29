import { getDb } from "@/server/db";
import { getStepView } from "@/server/stepView";

/** The teach screen state: slots with status, the first bubble, the chat. Never the answer keys. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; conceptId: string }> }) {
  const { id, conceptId } = await ctx.params;
  const view = getStepView(getDb(), id, conceptId);
  if (!view) return Response.json({ error: "unknown cat or step" }, { status: 404 });
  return Response.json(view);
}
