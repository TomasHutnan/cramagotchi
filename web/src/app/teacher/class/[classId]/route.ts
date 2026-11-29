import { TEACHER_CLASS_COOKIE } from "@/server/teacher/current";

/** Class switcher: remembers the class and goes back to Prehľad. */
export async function GET(req: Request, ctx: { params: Promise<{ classId: string }> }) {
  const { classId } = await ctx.params;
  return new Response(null, {
    status: 302,
    headers: { location: new URL("/teacher", req.url).toString(), "set-cookie": `${TEACHER_CLASS_COOKIE}=${encodeURIComponent(classId)}; Path=/; SameSite=Lax` },
  });
}
