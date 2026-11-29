/** Pure. How well the cat remembers a slot, from the age of its newest active note in whole days. */
export type Freshness = "fresh" | "fading" | "forgotten";

const DAY_MS = 86_400_000;
/** 0 to 3 days fresh, 4 to 6 fading, 7 or more forgotten. */
export const FADING_AFTER_DAYS = 4;
export const FORGOTTEN_AFTER_DAYS = 7;

export function ageInDays(iso: string, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - Date.parse(iso)) / DAY_MS));
}

export function freshnessOf(newestNoteIso: string, nowMs: number): Freshness {
  const days = ageInDays(newestNoteIso, nowMs);
  return days >= FORGOTTEN_AFTER_DAYS ? "forgotten" : days >= FADING_AFTER_DAYS ? "fading" : "fresh";
}

const RANK: Record<Freshness, number> = { fresh: 0, fading: 1, forgotten: 2 };

/** The worst of several; fresh when there are none. */
export function worstFreshness(xs: Iterable<Freshness>): Freshness {
  let worst: Freshness = "fresh";
  for (const x of xs) if (RANK[x] > RANK[worst]) worst = x;
  return worst;
}
