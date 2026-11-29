/** The student's class leaderboard (TASK8 part 5). SQL plus the pure ranking; no exam scores, no student labels. */
import type { Db } from "./db";
import { rankBoard, type Board } from "./game/leaderboard";
import { now as clockNow } from "./clock";
import { catStreak } from "./path";

export type BoardTab = "week" | "streak";

export interface LeaderboardView {
  inClass: boolean;
  className: string;
  board: Board | null;
}

const WEEK_MS = 7 * 86_400_000;

export function getLeaderboardView(db: Db, catId: string, tab: BoardTab, now = clockNow(db)): LeaderboardView {
  const me = db.prepare("SELECT k.class_id AS classId, c.name AS className FROM cats k LEFT JOIN classes c ON c.id = k.class_id WHERE k.id = ?").get(catId) as
    | { classId: string | null; className: string | null }
    | undefined;
  if (!me?.classId) return { inClass: false, className: "", board: null };

  const cats = db.prepare("SELECT id, name, leaderboard_opt_in AS optIn FROM cats WHERE class_id = ?").all(me.classId) as { id: string; name: string; optIn: number }[];
  const since = new Date(now.getTime() - WEEK_MS).toISOString();
  const weekly = new Map(
    (
      db
        .prepare(
          "SELECT p.cat_id AS catId, COUNT(*) AS n FROM step_progress p JOIN cats k ON k.id = p.cat_id WHERE k.class_id = ? AND p.passed_at IS NOT NULL AND p.passed_at >= ? GROUP BY p.cat_id",
        )
        .all(me.classId, since) as { catId: string; n: number }[]
    ).map((r) => [r.catId, r.n]),
  );
  const entries = cats.map((c) => ({
    catId: c.id,
    name: c.name,
    optIn: c.optIn === 1,
    value: tab === "week" ? (weekly.get(c.id) ?? 0) : catStreak(db, c.id, now),
  }));
  return { inClass: true, className: me.className ?? "", board: rankBoard(entries, catId) };
}

export function setLeaderboardOptIn(db: Db, catId: string, optIn: boolean): boolean {
  return db.prepare("UPDATE cats SET leaderboard_opt_in = ? WHERE id = ?").run(optIn ? 1 : 0, catId).changes === 1;
}
