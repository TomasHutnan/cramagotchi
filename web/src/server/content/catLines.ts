/** Typed loader for `content/cat-lines.json`: everything the cat says that is not a slot question. */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getEnv } from "../env";
import { LocalizedText, localize, PROBES, type Probe } from "./topics";

const Pool = z.array(LocalizedText).min(1);

export const CatLinesSchema = z.object({
  ack: Pool,
  probe: z.object({ why: Pool, how: Pool, example: Pool }),
  probeSkipped: Pool,
  guess: Pool,
  dontKnow: Pool,
  dontKnowAgain: Pool,
  confused: Pool,
  retraction: Pool,
  offTopic: Pool,
  extra: Pool,
  ready: Pool,
  refusedPaste: Pool,
  skipped: Pool,
  incomplete: Pool,
});
export type CatLinesRaw = z.infer<typeof CatLinesSchema>;

/** The same pools as plain Slovak strings (falling back to English), ready for the dialogue code. */
export type PoolName = Exclude<keyof CatLinesRaw, "probe">;
export interface CatLines {
  pools: Record<PoolName, string[]>;
  probes: Record<Probe, string[]>;
}

export function parseCatLines(raw: unknown): CatLines {
  const parsed = CatLinesSchema.parse(raw);
  const { probe, ...rest } = parsed;
  const pools = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v.map(localize)])) as Record<PoolName, string[]>;
  const probes = Object.fromEntries(PROBES.map((p) => [p, probe[p].map(localize)])) as Record<Probe, string[]>;
  return { pools, probes };
}

export function catLinesPath(): string {
  return path.resolve(getEnv().contentDir, "..", "cat-lines.json");
}

let cache: CatLines | null = null;

export function getCatLines(): CatLines {
  if (!cache) cache = parseCatLines(JSON.parse(fs.readFileSync(catLinesPath(), "utf8")));
  return cache;
}
