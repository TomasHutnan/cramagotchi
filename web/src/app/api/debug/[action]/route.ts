/**
 * Debug menu API (TASK4). Every route here answers 404 unless DEBUG_TOOLS=1.
 * GET  /api/debug/state | /api/debug/calls
 * POST /api/debug/reset-all | reset-step | new-cat | goto-step | goto-exam | set-level | inject | switches | clock
 */
import { cookies } from "next/headers";
import { z } from "zod";
import { lastCalls } from "@/server/ai/callLog";
import { findStep, LevelSchema } from "@/server/content/topics";
import { clockOffsetDays, setClockOffsetDays } from "@/server/clock";
import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";
import { goToExam, goToStep, injectAnswer, newCat, resetEverything, resetStep, setLevel } from "@/server/debug/actions";
import { getDebugState } from "@/server/debug/state";
import { isDebugEnabled, setSwitches } from "@/server/debug/switches";
import { CAT_COOKIE, CAT_COOKIE_MAX_AGE, getCurrentCat } from "@/server/session";

type Ctx = { params: Promise<{ action: string }> };

const notFound = () => Response.json({ error: "not found" }, { status: 404 });
const done = (message: string, extra: Record<string, unknown> = {}) => Response.json({ ok: true, message, ...extra });
const fail = (message: string, status = 400) => Response.json({ ok: false, message }, { status });

const Fill = z.enum(["none", "correct", "wrong"]).default("none");
const Bodies = {
  "new-cat": z.object({ name: z.string().max(30).default("Lea"), level: LevelSchema.default("older") }),
  "goto-step": z.object({ n: z.number().int().min(1), fill: Fill, topicId: z.string().optional() }),
  "goto-exam": z.object({ fill: Fill, topicId: z.string().optional() }),
  "set-level": z.object({ level: LevelSchema }),
  clock: z.object({ addDays: z.number().int().min(1).max(60).optional(), reset: z.boolean().optional() }),
  inject: z.object({ slotId: z.string().min(1), variant: z.enum(["correct", "wrong"]) }),
  switches: z.object({
    allowPaste: z.boolean().optional(),
    skipReading: z.boolean().optional(),
    llmMode: z.enum(["live", "mock"]).nullable().optional(),
    cacheMode: z.enum(["off", "record", "replay"]).nullable().optional(),
    showKeys: z.boolean().optional(),
  }),
};

export async function GET(_req: Request, ctx: Ctx) {
  if (!isDebugEnabled()) return notFound();
  const { action } = await ctx.params;
  const cat = await getCurrentCat();
  if (action === "state") return Response.json(getDebugState(getDb(), cat));
  if (action === "calls") return Response.json({ calls: lastCalls(cat?.id ?? null, 10) });
  return notFound();
}

export async function POST(req: Request, ctx: Ctx) {
  if (!isDebugEnabled()) return notFound();
  const { action } = await ctx.params;
  const db = getDb();
  const jar = await cookies();
  const body: unknown = await req.json().catch(() => ({}));
  const cat = await getCurrentCat();
  const currentStepId = cat ? repo.getProgress(db, cat.id).find((p) => p.status === "current")?.conceptId : undefined;

  switch (action) {
    case "reset-all": {
      const n = resetEverything(db);
      jar.delete(CAT_COOKIE);
      return done(`Done: deleted ${n} cat(s)`, { href: "/" });
    }
    case "new-cat": {
      const p = Bodies["new-cat"].safeParse(body);
      if (!p.success) return fail("name or level invalid");
      const created = newCat(db, p.data.name, p.data.level);
      jar.set(CAT_COOKIE, created.id, { path: "/", maxAge: CAT_COOKIE_MAX_AGE, sameSite: "lax" });
      return done(`Done: ${created.name} (${created.level}), step 1 is current`, { href: "/path" });
    }
    case "clock": {
      const p = Bodies.clock.safeParse(body);
      if (!p.success) return fail("bad clock");
      const days = p.data.reset ? 0 : clockOffsetDays(db) + (p.data.addDays ?? 0);
      setClockOffsetDays(db, days);
      return done(`Done: clock offset ${days} day(s)`, { offsetDays: days });
    }
    case "switches": {
      const p = Bodies.switches.safeParse(body);
      if (!p.success) return fail("bad switches");
      setSwitches(p.data);
      return done(`Done: switches ${JSON.stringify(p.data)}`);
    }
  }

  if (!cat) return fail("no cat in this browser", 409);

  switch (action) {
    case "reset-step": {
      if (!currentStepId) return fail("no current step", 409);
      resetStep(db, cat.id, currentStepId);
      return done(`Done: step ${findStep(currentStepId)?.step?.order} reset`);
    }
    case "goto-step": {
      const p = Bodies["goto-step"].safeParse(body);
      if (!p.success || !goToStep(db, cat.id, p.data.n, p.data.fill, p.data.topicId)) return fail("bad step number");
      return done(`Done: step ${p.data.n} is current (earlier steps: ${p.data.fill})`, { href: "/path" });
    }
    case "goto-exam": {
      const p = Bodies["goto-exam"].safeParse(body);
      if (!p.success || !goToExam(db, cat.id, p.data.fill, p.data.topicId)) return fail("bad fill");
      return done(`Done: all steps passed (filled: ${p.data.fill})`, { href: "/exam" });
    }
    case "set-level": {
      const p = Bodies["set-level"].safeParse(body);
      if (!p.success) return fail("bad level");
      setLevel(db, cat.id, p.data.level);
      return done(`Done: level ${p.data.level}`);
    }
    case "inject": {
      const p = Bodies.inject.safeParse(body);
      if (!p.success || !currentStepId) return fail("bad inject");
      const entry = injectAnswer(db, cat.id, currentStepId, p.data.slotId, p.data.variant);
      if (!entry) return fail(`no ${p.data.variant} answer for ${p.data.slotId}`);
      return done(`Done: ${p.data.slotId} ${p.data.variant === "correct" ? "✓" : "✗"} "${entry.text}"`);
    }
  }
  return notFound();
}
