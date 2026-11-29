/**
 * Deterministic line selection (pure). The same cat, step and message count always pick the same line,
 * so a stage demo replays identically with LLM_CACHE=replay.
 */

/** FNV-1a, 32 bit. Small, stable across runs and platforms. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface LineSeed {
  catId: string;
  conceptId: string;
  /** Messages already in this step (student and cat). */
  messageCount: number;
}

/** `hash(catId + conceptId + messageCount) % pool.length`. `salt` separates two picks in one reply. */
export function pickLine(pool: readonly string[], seed: LineSeed, salt = ""): string {
  if (pool.length === 0) throw new Error("empty line pool");
  const i = hashString(`${seed.catId}${seed.conceptId}${seed.messageCount}${salt}`) % pool.length;
  return pool[i];
}

/** Replaces `{ask}` with the current slot question. */
export function fillLine(line: string, ask: string): string {
  return line.replaceAll("{ask}", ask);
}
