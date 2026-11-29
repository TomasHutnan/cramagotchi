/**
 * Ring buffer of the last LLM calls, for the debug menu's "Last AI calls". Server memory only.
 * It stores the parsed output and the deterministic overrides, never the API key or the prompts.
 */
export interface CallTrace {
  catId: string | null;
  kind: string;
  at: string;
  latencyMs: number;
  /** "cached" (replayed from LLM_CACHE), "live" (gateway) or "mock". */
  source: "cached" | "live" | "mock";
  ok: boolean;
  output: unknown;
  error: string | null;
  /** Code rules that changed the model's output, e.g. "? rule: claim to guess". */
  overrides: string[];
}

export const CALL_LOG_SIZE = 50;

const g = globalThis as unknown as { __catCallLog?: CallTrace[] };

function buffer(): CallTrace[] {
  g.__catCallLog ??= [];
  return g.__catCallLog;
}

/** Adds a trace; the caller may keep the object and add overrides later. */
export function recordCall(trace: CallTrace): CallTrace {
  const b = buffer();
  b.push(trace);
  if (b.length > CALL_LOG_SIZE) b.splice(0, b.length - CALL_LOG_SIZE);
  return trace;
}

/** Newest first. With a cat id, only that cat's calls. */
export function lastCalls(catId: string | null, limit = 10): CallTrace[] {
  return [...buffer()]
    .reverse()
    .filter((c) => catId === null || c.catId === catId)
    .slice(0, limit);
}

export function clearCallLog(): void {
  g.__catCallLog = [];
}
