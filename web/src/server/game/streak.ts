/** Pure: no I/O. Days are "YYYY-MM-DD" strings. */

function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/**
 * Days in a row with at least one passed step, counted back from today.
 * A streak that ended yesterday still counts (today is not over yet).
 */
export function computeStreak(passedDays: string[], today: string): number {
  const days = new Set(passedDays);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
