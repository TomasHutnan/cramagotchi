/** TASK8 part 1: the demo seed writes the class like the app does, deterministically and idempotently. */
import { beforeEach, describe, expect, it } from "vitest";
import { GET as useCat } from "@/app/api/debug/use-cat/[id]/route";
import { getDemoTopic, getSteps } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import { gradeFor } from "@/server/game/grade";
import * as repo from "@/server/db/repo";
import { catStreak } from "@/server/path";
import { LEA_ID, seedDemo } from "@/server/teacher/seed";

const steps = getSteps(getDemoTopic()).map((s) => s.id);
let db: Db;
const count = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;

beforeEach(() => {
  db = resetDbForTests();
});

describe("seed:demo", () => {
  it("writes 24 simulated students in class 8b and Lea in no class", () => {
    const r = seedDemo(db);
    expect(r.classId).toBe("8b");
    expect(db.prepare("SELECT name, subject, simulated FROM classes WHERE id = '8b'").get()).toEqual({ name: "8.B", subject: "Biológia", simulated: 1 });
    expect(count("SELECT COUNT(*) AS n FROM cats WHERE class_id = '8b' AND seeded = 1")).toBe(24);
    expect(count("SELECT COUNT(DISTINCT student_label) AS n FROM cats WHERE seeded = 1")).toBe(24);
    expect(db.prepare("SELECT name, class_id AS c FROM cats WHERE id = ?").get(LEA_ID)).toEqual({ name: "Lea", c: null });
    expect(count("SELECT COUNT(*) AS n FROM cats WHERE name IN ('Lea', 'Mica', 'Micka')")).toBe(1);
  });

  it("is deterministic: the same exam scores every run, peaking at 5 or 6 of 8", () => {
    const a = seedDemo(db).examScores;
    const b = seedDemo(db).examScores;
    expect(a).toEqual(b);
    const bins = Array.from({ length: 9 }, (_, k) => a.filter((s) => s === k).length);
    const peak = bins.indexOf(Math.max(...bins));
    expect([5, 6]).toContain(peak);
  });

  it("is idempotent and keeps live cats in the class", () => {
    seedDemo(db);
    const live = repo.createCat(db, "Živá", steps);
    expect(db.prepare("SELECT class_id AS c, student_label AS l, seeded AS s FROM cats WHERE id = ?").get(live.id)).toEqual({ c: "8b", l: "Naživo", s: 0 });
    const before = count("SELECT COUNT(*) AS n FROM notebook_entries");
    seedDemo(db);
    expect(count("SELECT COUNT(*) AS n FROM notebook_entries")).toBe(before);
    expect(count("SELECT COUNT(*) AS n FROM cats")).toBe(42); // 24 in 8.B, Lea, 16 in 8.A, the live cat;
    expect(repo.getCat(db, live.id)).toBeDefined();
  });

  it("every note links to an existing student message of the same cat, under a slot", () => {
    seedDemo(db);
    expect(count("SELECT COUNT(*) AS n FROM notebook_entries")).toBeGreaterThan(300);
    expect(
      count(
        "SELECT COUNT(*) AS n FROM notebook_entries e LEFT JOIN messages m ON m.id = e.source_message_id WHERE m.id IS NULL OR m.cat_id <> e.cat_id OR m.role <> 'student' OR e.slot_id IS NULL",
      ),
    ).toBe(0);
  });

  it("wrong answers cite existing notes and carry a misconception; self-corrections exist", () => {
    seedDemo(db);
    const wrong = db.prepare("SELECT cited_entry_ids AS c, misconception_id AS m FROM check_answers WHERE correct = 0").all() as { c: string; m: string | null }[];
    expect(wrong.length).toBeGreaterThan(10);
    for (const w of wrong) {
      for (const id of JSON.parse(w.c) as string[]) expect(repo.getEntry(db, id)).toBeDefined();
    }
    expect(count("SELECT COUNT(*) AS n FROM check_answers a JOIN checks c ON c.id = a.check_id WHERE c.kind = 'step' AND a.correct = 0 AND a.misconception_id IS NULL")).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM notebook_entries WHERE active = 0")).toBeGreaterThan(5);
  });

  it("about 70% reach the exam; some steps stay done; the rest stopped studying 4 to 9 days ago", () => {
    const now = Date.now();
    seedDemo(db, now);
    const rows = db
      .prepare(
        "SELECT c.id, SUM(p.status IN ('passed', 'done')) AS n, SUM(p.status = 'done') AS d FROM cats c JOIN step_progress p ON p.cat_id = c.id WHERE c.seeded = 1 AND c.class_id = '8b' AND c.id <> ? GROUP BY c.id",
      )
      .all(LEA_ID) as { id: string; n: number; d: number }[];
    expect(rows.filter((p) => p.n === 6).length).toBe(17);
    expect(new Set(rows.filter((p) => p.n < 6).map((p) => p.n)).size).toBeGreaterThanOrEqual(4);
    expect(count("SELECT COUNT(*) AS n FROM checks c JOIN cats k ON k.id = c.cat_id WHERE c.kind = 'exam' AND k.class_id = '8b'")).toBe(17);
    expect(rows.reduce((a, r) => a + r.d, 0)).toBeGreaterThan(0);
    for (const r of rows.filter((x) => x.n < 6)) {
      const last = (db.prepare("SELECT MAX(created_at) AS t FROM messages WHERE cat_id = ?").get(r.id) as { t: string }).t;
      const days = (now - Date.parse(last)) / 86_400_000;
      expect(days).toBeGreaterThan(3);
      expect(days).toBeLessThan(10);
    }
  });

  it("every exam stores its grade from gradeFor; step checks have none; no IoT data", () => {
    seedDemo(db);
    const exams = db.prepare("SELECT score, total, grade, passed FROM checks WHERE kind = 'exam'").all() as { score: number; total: number; grade: number; passed: number }[];
    for (const e of exams) {
      expect(e.grade).toBe(gradeFor(e.score, e.total).value);
      expect(e.passed).toBe(e.grade < 5 ? 1 : 0);
    }
    expect(count("SELECT COUNT(*) AS n FROM checks WHERE kind = 'step' AND grade IS NOT NULL")).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM checks WHERE topic_id <> 'photosynthesis'")).toBe(0);
  });

  it("each cat has exactly one current step unless all are passed or done", () => {
    seedDemo(db);
    const rows = db
      .prepare("SELECT cat_id, SUM(status = 'current') AS cur, SUM(status IN ('passed', 'done')) AS fin FROM step_progress GROUP BY cat_id")
      .all() as { cur: number; fin: number }[];
    for (const r of rows) expect(r.cur).toBe(r.fin === 6 ? 0 : 1);
  });

  it("streaks vary from 0 to 9; Lea is exam-ready with streak 5 and no exam", () => {
    seedDemo(db);
    const ids = (db.prepare("SELECT id FROM cats WHERE seeded = 1 AND id <> ?").all(LEA_ID) as { id: string }[]).map((r) => r.id);
    const streaks = ids.map((id) => catStreak(db, id));
    expect(Math.min(...streaks)).toBe(0);
    expect(Math.max(...streaks)).toBeLessThanOrEqual(9);
    expect(new Set(streaks).size).toBeGreaterThanOrEqual(4);
    expect(catStreak(db, LEA_ID)).toBe(5);
    expect(repo.getProgress(db, LEA_ID).every((p) => p.status === "passed")).toBe(true);
    expect(count("SELECT COUNT(*) AS n FROM checks WHERE cat_id = ? AND kind = 'exam'", LEA_ID)).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM check_answers a JOIN checks c ON c.id = a.check_id WHERE c.cat_id = ? AND a.correct = 0", LEA_ID)).toBe(0);
    expect(count("SELECT leaderboard_opt_in AS n FROM cats WHERE id = ?", LEA_ID)).toBe(0);
    expect(count("SELECT MIN(leaderboard_opt_in) AS n FROM cats WHERE seeded = 1 AND id <> ?", LEA_ID)).toBe(1);
  });

  it("timestamps spread over the last 14 days and none is in the future", () => {
    const now = Date.now();
    seedDemo(db, now);
    const r = db.prepare("SELECT MIN(created_at) AS lo, MAX(created_at) AS hi FROM messages").get() as { lo: string; hi: string };
    expect(Date.parse(r.lo)).toBeGreaterThan(now - 15 * 86_400_000);
    expect(Date.parse(r.lo)).toBeLessThan(now - 9 * 86_400_000);
    expect(Date.parse(r.hi)).toBeLessThanOrEqual(now);
  });
});

describe("debug use-cat", () => {
  it("is 404 without DEBUG_TOOLS and sets the cookie with it", async () => {
    seedDemo(db);
    const ctx = { params: Promise.resolve({ id: LEA_ID }) };
    delete process.env.DEBUG_TOOLS;
    expect((await useCat(new Request("http://x/api/debug/use-cat/" + LEA_ID), ctx)).status).toBe(404);
    process.env.DEBUG_TOOLS = "1";
    const res = await useCat(new Request("http://x/api/debug/use-cat/" + LEA_ID), ctx);
    delete process.env.DEBUG_TOOLS;
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("http://x/home");
    expect(res.headers.get("set-cookie")).toContain(`catId=${LEA_ID}`);
  });
});
