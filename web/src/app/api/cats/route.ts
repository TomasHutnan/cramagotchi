import { cookies } from "next/headers";
import { z } from "zod";
import { getDemoTopic, getSteps } from "@/server/content/topics";
import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";
import { formatCatName } from "@/server/game/names";
import { CAT_COOKIE, CAT_COOKIE_MAX_AGE } from "@/server/session";

const Body = z.object({ name: z.string().trim().min(1).max(30) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "name must be 1 to 30 characters" }, { status: 400 });

  const steps = getSteps(getDemoTopic()).map((s) => s.id);
  const cat = repo.createCat(getDb(), formatCatName(parsed.data.name), steps);
  (await cookies()).set(CAT_COOKIE, cat.id, { path: "/", maxAge: CAT_COOKIE_MAX_AGE, sameSite: "lax" });
  return Response.json({ cat });
}
