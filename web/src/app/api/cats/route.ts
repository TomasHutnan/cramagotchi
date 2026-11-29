import { cookies } from "next/headers";
import { z } from "zod";
import { DEFAULT_LEVEL } from "@/server/content/levels";
import { getVisibleTopics, LevelSchema } from "@/server/content/topics";
import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";
import { startTopic } from "@/server/dialogueState";
import { formatCatName } from "@/server/game/names";
import { CAT_COOKIE, CAT_COOKIE_MAX_AGE } from "@/server/session";

const Body = z.object({ name: z.string().trim().min(1).max(30), level: LevelSchema.default(DEFAULT_LEVEL) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "name must be 1 to 30 characters; level younger, older, advanced or university" }, { status: 400 });

  const db = getDb();
  const cat = repo.createCat(db, formatCatName(parsed.data.name), [], parsed.data.level);
  // Every visible topic starts with its first step current; topic locking is derived (progressView).
  for (const topic of getVisibleTopics()) startTopic(db, cat.id, topic);
  (await cookies()).set(CAT_COOKIE, cat.id, { path: "/", maxAge: CAT_COOKIE_MAX_AGE, sameSite: "lax" });
  return Response.json({ cat });
}
