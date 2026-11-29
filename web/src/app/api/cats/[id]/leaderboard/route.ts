import { z } from "zod";
import { getDb } from "@/server/db";
import { setLeaderboardOptIn } from "@/server/leaderboardView";
import { getCurrentCat } from "@/server/session";

const Body = z.object({ optIn: z.boolean() });

/** "Zobraziť ma v rebríčku": only the browser's own cat can change it. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "body must be { optIn: boolean }" }, { status: 400 });
  const cat = await getCurrentCat();
  if (!cat || cat.id !== id) return Response.json({ error: "not your cat" }, { status: 403 });
  setLeaderboardOptIn(getDb(), id, parsed.data.optIn);
  return Response.json({ optIn: parsed.data.optIn });
}
