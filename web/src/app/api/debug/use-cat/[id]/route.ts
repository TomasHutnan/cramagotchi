import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";
import { CAT_COOKIE, CAT_COOKIE_MAX_AGE } from "@/server/session";

/** Debug only (DEBUG_TOOLS=1): switches this browser to an existing cat, for example Mica from the demo seed. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (process.env.DEBUG_TOOLS !== "1") return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  if (!repo.getCat(getDb(), id)) return Response.json({ error: "unknown cat" }, { status: 404 });
  const headers = new Headers({
    Location: new URL("/home", req.url).toString(),
    "Set-Cookie": `${CAT_COOKIE}=${encodeURIComponent(id)}; Path=/; Max-Age=${CAT_COOKIE_MAX_AGE}; SameSite=Lax`,
  });
  return new Response(null, { status: 302, headers });
}
