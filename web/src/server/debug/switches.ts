/**
 * Debug switches (TASK4 section 5). Kept in server memory only: a server restart resets them.
 * They only take effect when DEBUG_TOOLS=1; with the flag off every switch reads as its default.
 */
export type LlmModeOverride = "live" | "mock";
export type CacheMode = "off" | "record" | "replay";

export interface DebugSwitches {
  allowPaste: boolean;
  skipReading: boolean;
  llmMode: LlmModeOverride | null;
  cacheMode: CacheMode | null;
  showKeys: boolean;
}

const DEFAULTS: DebugSwitches = { allowPaste: false, skipReading: false, llmMode: null, cacheMode: null, showKeys: false };

// Survives Next.js dev hot reloads.
const g = globalThis as unknown as { __catDebugSwitches?: DebugSwitches };

export function isDebugEnabled(): boolean {
  return process.env.DEBUG_TOOLS === "1";
}

export function getSwitches(): DebugSwitches {
  if (!isDebugEnabled()) return { ...DEFAULTS };
  return { ...DEFAULTS, ...g.__catDebugSwitches };
}

export function setSwitches(patch: Partial<DebugSwitches>): DebugSwitches {
  g.__catDebugSwitches = { ...DEFAULTS, ...g.__catDebugSwitches, ...patch };
  return getSwitches();
}

export function resetSwitches(): void {
  g.__catDebugSwitches = { ...DEFAULTS };
}
