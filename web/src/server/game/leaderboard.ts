/** Class leaderboard ranking (pure). Never exam scores; only steps passed this week or the streak. */

export interface BoardEntry {
  catId: string;
  name: string;
  value: number;
  optIn: boolean;
}

export interface BoardRow {
  rank: number;
  catId: string;
  name: string;
  value: number;
  isMe: boolean;
}

export interface Board {
  /** Top rows of the opted-in cats (and me, when I opted in). */
  top: BoardRow[];
  /** My row pinned under the list when I opted in and am outside the top. */
  pinned: BoardRow | null;
  /** My place among the visible cats; shown to me even while I am hidden. */
  myRank: number;
  optedIn: boolean;
}

/** Highest value first; equal values share a rank (1, 2, 2, 4); ties listed by name. */
export function rankBoard(entries: BoardEntry[], meId: string, limit = 10): Board {
  const me = entries.find((e) => e.catId === meId);
  const visible = entries.filter((e) => e.optIn || e.catId === meId);
  const sorted = visible.slice().sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "sk") || a.catId.localeCompare(b.catId));
  const rankOf = (v: number) => sorted.filter((e) => e.value > v).length + 1;
  const myRank = me ? rankOf(me.value) : 0;
  const optedIn = me?.optIn ?? false;
  const listed = sorted
    .filter((e) => e.optIn)
    .map((e) => ({ rank: rankOf(e.value), catId: e.catId, name: e.name, value: e.value, isMe: e.catId === meId }));
  const top = listed.slice(0, limit);
  const mine = listed.find((r) => r.isMe) ?? null;
  return { top, pinned: mine && !top.includes(mine) ? mine : null, myRank, optedIn };
}
