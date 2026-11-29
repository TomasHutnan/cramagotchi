import { skip } from "@/server/ai/teach";
import { getDb } from "@/server/db";

/** "Preskočiť": the current slot becomes skipped and the cat asks the next question. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; conceptId: string }> }) {
  const { id, conceptId } = await ctx.params;
  const result = skip(getDb(), id, conceptId);
  return Response.json(result, { status: result.ok ? 200 : 403 });
}
