/**
 * The app clock (TASK7 part 4): real time plus a debug offset in days, stored in the `settings` table.
 * New rows (messages, notes, checks, passes), freshness, streaks and "last activity" all use it, so "+7 dní"
 * in the debug menu ages every note by a week without touching any row.
 */
import type { Db } from "./db";

export const DAY_MS = 86_400_000;
const KEY = "clock_offset_days";

export function clockOffsetDays(db: Db): number {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(KEY) as { value: string } | undefined;
  const n = row ? Number(row.value) : 0;
  return Number.isFinite(n) ? n : 0;
}

export function setClockOffsetDays(db: Db, days: number): void {
  if (days === 0) db.prepare("DELETE FROM settings WHERE key = ?").run(KEY);
  else db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(KEY, String(days));
}

export function now(db: Db): Date {
  return new Date(Date.now() + clockOffsetDays(db) * DAY_MS);
}

export function nowIso(db: Db): string {
  return now(db).toISOString();
}
