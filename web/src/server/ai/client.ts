/**
 * The only module that talks to the LLM gateway. No other file imports `openai`.
 *
 * LLM_MODE=mock: no network. Chat calls return the caller's deterministic `mock` value,
 * embeddings are a hashed bag of words (similar words -> similar vectors), so the
 * retrieval gate behaves sensibly offline.
 *
 * Live mode: timeouts (25 s chat, 10 s embeddings, per attempt), one retry on network errors and 5xx,
 * up to two waits and retries on HTTP 429 (Retry-After up to 5 s, else 1 s then 3 s), a second attempt
 * with a corrective line after bad output,
 * JSON mode with a fallback for gateways that reject `response_format`, robust JSON parsing,
 * and one log line per call (kind, model, latency, ok or error, cached or live). Never the key, never prompts.
 *
 * LLM_CACHE=record saves every successful live reply to web/data/llm-cache.json; replay answers from it
 * first (a miss calls live and saves). The debug menu can override LLM_MODE and LLM_CACHE at runtime.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import OpenAI, { APIConnectionError, APIError } from "openai";
import type { z } from "zod";
import { getSwitches } from "../debug/switches";
import { getEnv, type LlmCacheMode, type LlmMode } from "../env";
import { recordCall, type CallTrace } from "./callLog";

export interface ChatJsonRequest<T> {
  /** Short label for the log line, e.g. "teach" or "answer". */
  kind: string;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  /** Deterministic fake response used in mock mode. */
  mock: () => T;
  /** 0.3 for teach, 0 for answering. */
  temperature: number;
  /** The cat this call is for (debug menu: "Last AI calls"). */
  catId?: string | null;
  /** Gets the recorded trace, so the caller can add the overrides it applied. */
  onTrace?: (trace: CallTrace) => void;
}

export const MOCK_EMBED_DIM = 256;
export const CHAT_TIMEOUT_MS = 25_000;
export const EMBED_TIMEOUT_MS = 10_000;
/** A reasoning model can spend its budget thinking and return empty content; keep this generous. */
export const CHAT_MAX_TOKENS = 2048;
/** Generic client name, so proxies that block unknown clients let us through. No personal data. */
export const DEFAULT_USER_AGENT = "teach-the-cat/0.1";

let openaiClient: OpenAI | null = null;
let modeLogged = false;
/** Set once the gateway rejects `response_format`; later calls go without it. */
let jsonModeUnsupported = false;

function log(line: string): void {
  if (!process.env.VITEST) console.info(`[llm] ${line}`);
}

/** The mode is logged on the server, never shown on a screen. */
function logModeOnce(): void {
  if (modeLogged) return;
  modeLogged = true;
  const env = getEnv();
  log(`LLM_MODE=${env.llmMode} LLM_CACHE=${env.llmCache}${env.llmMode === "live" ? ` chat=${env.chatModel} embed=${env.embedModel}` : ""}`);
}

export function getOpenAI(): OpenAI {
  if (openaiClient) return openaiClient;
  const env = getEnv();
  if (!env.llmBaseUrl || !env.llmApiKey) {
    throw new Error("LLM_MODE=live needs LLM_BASE_URL and LLM_API_KEY in web/.env.local (see .env.example)");
  }
  openaiClient = new OpenAI({
    baseURL: env.llmBaseUrl,
    apiKey: env.llmApiKey,
    maxRetries: 0, // retries are done below, with our own rules
    defaultHeaders: { "User-Agent": process.env.LLM_USER_AGENT || DEFAULT_USER_AGENT },
  });
  return openaiClient;
}

/** Network failures and 5xx are worth one retry; other 4xx are not (wrong key, model or request). 429 has its own rule. */
export function isRetryable(err: unknown): boolean {
  if (err instanceof APIConnectionError) return true;
  if (err instanceof APIError) return typeof err.status === "number" && err.status >= 500;
  return false;
}

/** HTTP 429 from the shared gateway: wait and retry, at most twice. */
export const RATE_LIMIT_RETRIES = 2;
/** Waits when Retry-After is missing or longer than 5 s: 1 s, then 3 s. */
export const RATE_LIMIT_WAITS_MS = [1000, 3000];
const MAX_RETRY_AFTER_S = 5;

function isRateLimited(err: unknown): err is APIError {
  return err instanceof APIError && err.status === 429;
}

/** Retry-After in ms when it is a number of seconds between 0 and 5; otherwise undefined. */
function retryAfterMs(err: APIError): number | undefined {
  const raw = (err.headers as Headers | undefined)?.get?.("retry-after");
  const seconds = raw == null || raw.trim() === "" ? NaN : Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 && seconds <= MAX_RETRY_AFTER_S ? seconds * 1000 : undefined;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isResponseFormatRejected(err: unknown): boolean {
  return err instanceof APIError && err.status === 400 && /response_format|json_object/i.test(String(err.message));
}

/** Short, key-free description of an error for logs. */
export function describeError(err: unknown): string {
  if (err instanceof APIError && err.status) return `HTTP ${err.status}`;
  if (err instanceof APIConnectionError) return err.constructor.name;
  return err instanceof Error ? err.message.slice(0, 120) : String(err).slice(0, 120);
}

/** One retry for network errors and 5xx; up to two waits and retries for 429. Each attempt keeps its own timeout. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let transient = 0;
  let limited = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (isRateLimited(err) && limited < RATE_LIMIT_RETRIES) {
        const wait = retryAfterMs(err) ?? RATE_LIMIT_WAITS_MS[limited];
        limited++;
        log(`HTTP 429, waiting ${wait} ms (retry ${limited} of ${RATE_LIMIT_RETRIES})`);
        await sleep(wait);
        continue;
      }
      if (isRetryable(err) && transient < 1) {
        transient++;
        continue;
      }
      throw err;
    }
  }
}

/**
 * Takes the first balanced `{...}` block out of a model reply: strips code fences and any text
 * around the object, and ignores braces inside strings. Throws when there is no object.
 */
export function parseJsonObject(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, "");
  const start = cleaned.indexOf("{");
  if (start === -1) throw new Error("reply contains no JSON object");
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return JSON.parse(cleaned.slice(start, i + 1));
  }
  throw new Error("reply has an unclosed JSON object");
}

/** One raw chat completion (live only). Used by chatJson and by `npm run llm:check`. */
export async function rawChat(system: string, user: string, temperature: number): Promise<string> {
  const env = getEnv();
  const client = getOpenAI();
  const call = (jsonMode: boolean) =>
    withRetry(() =>
      client.chat.completions.create(
        {
          model: env.chatModel,
          temperature,
          max_tokens: CHAT_MAX_TOKENS,
          ...(jsonMode ? { response_format: { type: "json_object" as const } } : {}),
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        },
        { timeout: CHAT_TIMEOUT_MS },
      ),
    );
  let res;
  try {
    res = await call(!jsonModeUnsupported);
  } catch (err) {
    if (jsonModeUnsupported || !isResponseFormatRejected(err)) throw err;
    jsonModeUnsupported = true;
    log("gateway rejected response_format, sending without it from now on");
    res = await call(false);
  }
  return res.choices[0]?.message?.content ?? "";
}

/** Added to the user message on the second attempt after bad output (not JSON, wrong shape, empty). */
export const BAD_OUTPUT_RETRY_LINE = "Your previous reply was not valid JSON in the required shape. Reply again with JSON only.";

/** The LLM mode in effect: the debug override first (TASK4), then LLM_MODE. */
export function effectiveLlmMode(): LlmMode {
  return getSwitches().llmMode ?? getEnv().llmMode;
}

/** The cache mode in effect: the debug override first, then LLM_CACHE. */
export function effectiveCacheMode(): LlmCacheMode {
  return getSwitches().cacheMode ?? getEnv().llmCache;
}

// ---- demo cache (LLM_CACHE=off|record|replay) ----

type CacheFile = Record<string, { kind: string; reply: unknown; savedAt: string }>;
const cacheState = globalThis as unknown as { __catLlmCache?: { file: string; entries: CacheFile } };

export function cacheFilePath(): string {
  return process.env.LLM_CACHE_FILE || path.resolve(process.cwd(), "data", "llm-cache.json");
}

function loadCache(): CacheFile {
  const file = cacheFilePath();
  if (cacheState.__catLlmCache?.file === file) return cacheState.__catLlmCache.entries;
  let entries: CacheFile = {};
  try {
    entries = JSON.parse(fs.readFileSync(file, "utf8")) as CacheFile;
  } catch {
    entries = {};
  }
  cacheState.__catLlmCache = { file, entries };
  return entries;
}

/** Atomic: write a temp file next to the cache, then rename over it. */
function saveCache(entries: CacheFile): void {
  const file = cacheFilePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(entries, null, 1));
  fs.renameSync(tmp, file);
}

/** SHA-256 of the request parts that decide the reply. */
export function cacheKey(req: { kind: string; system: string; user: string; temperature: number }, model: string): string {
  const payload = JSON.stringify({ kind: req.kind, model, system: req.system, user: req.user, temperature: req.temperature });
  return createHash("sha256").update(payload).digest("hex");
}

/** Tests: forget the in-memory copy of the cache file. */
export function resetLlmCacheForTests(): void {
  delete cacheState.__catLlmCache;
}

async function chatJson<T>(req: ChatJsonRequest<T>): Promise<T> {
  logModeOnce();
  const env = getEnv();
  const started = Date.now();
  const trace = (t: Pick<CallTrace, "source" | "ok" | "output" | "error">) => {
    const recorded = recordCall({ catId: req.catId ?? null, kind: req.kind, at: new Date().toISOString(), latencyMs: Date.now() - started, overrides: [], ...t });
    req.onTrace?.(recorded);
  };

  if (effectiveLlmMode() === "mock") {
    const data = req.schema.parse(req.mock());
    trace({ source: "mock", ok: true, output: data, error: null });
    return data;
  }

  const cacheMode = effectiveCacheMode();
  const key = cacheMode === "off" ? "" : cacheKey(req, env.chatModel);
  if (cacheMode === "replay") {
    const hit = loadCache()[key];
    const parsed = hit ? req.schema.safeParse(hit.reply) : undefined;
    // An invalid entry counts as a miss.
    if (parsed?.success) {
      log(`chat kind=${req.kind} model=${env.chatModel} 0ms ok cached`);
      trace({ source: "cached", ok: true, output: parsed.data, error: null });
      return parsed.data;
    }
  }

  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const attemptStarted = Date.now();
    try {
      // With temperature 0 the same request usually gives the same bad reply, so the second attempt says what was wrong.
      const user = attempt === 1 ? req.user : `${req.user}

${BAD_OUTPUT_RETRY_LINE}`;
      const content = await rawChat(req.system, user, req.temperature);
      if (content.trim() === "") throw new Error("empty content (reasoning used the token budget?)");
      const raw = parseJsonObject(content);
      const parsed = req.schema.safeParse(raw);
      if (!parsed.success) throw new Error(`JSON shape invalid: ${parsed.error.issues[0]?.message ?? "?"}`);
      log(`chat kind=${req.kind} model=${env.chatModel} ${Date.now() - attemptStarted}ms ok live`);
      if (cacheMode !== "off") {
        // Only successful replies are cached; failures never are.
        const entries = loadCache();
        entries[key] = { kind: req.kind, reply: raw, savedAt: new Date().toISOString() };
        saveCache(entries);
      }
      trace({ source: "live", ok: true, output: parsed.data, error: null });
      return parsed.data;
    } catch (err) {
      lastError = describeError(err);
      log(`chat kind=${req.kind} model=${env.chatModel} ${Date.now() - attemptStarted}ms error=${lastError} attempt=${attempt} live`);
      // Transport errors were already retried once inside rawChat; only bad output gets a second try here.
      if (err instanceof APIError) break;
    }
  }
  trace({ source: "live", ok: false, output: null, error: lastError });
  throw new Error(`LLM call "${req.kind}" failed: ${lastError}`);
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
}

function hashWord(word: string): number {
  let h = 2166136261;
  for (let i = 0; i < word.length; i++) {
    h ^= word.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function normalize(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return norm === 0 ? v : v.map((x) => x / norm);
}

export function mockEmbedding(text: string): number[] {
  const v = new Array<number>(MOCK_EMBED_DIM).fill(0);
  for (const word of tokenize(text)) {
    // crude stemming so "korene" and "koreňmi" share a bucket
    const stem = word.length > 4 ? word.slice(0, 5) : word;
    v[hashWord(stem) % MOCK_EMBED_DIM] += 1;
  }
  return normalize(v);
}

/** Raw embeddings, unit length. Callers normally go through `embeddings.ts`, which caches by text. */
async function embed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  logModeOnce();
  const env = getEnv();
  if (effectiveLlmMode() === "mock") return texts.map(mockEmbedding);

  const started = Date.now();
  try {
    const res = await withRetry(() =>
      getOpenAI().embeddings.create({ model: env.embedModel, input: texts }, { timeout: EMBED_TIMEOUT_MS }),
    );
    const vectors = res.data.sort((a, b) => a.index - b.index).map((d) => normalize(d.embedding));
    log(`embed n=${texts.length} model=${env.embedModel} ${Date.now() - started}ms ok`);
    return vectors;
  } catch (err) {
    log(`embed n=${texts.length} model=${env.embedModel} ${Date.now() - started}ms error=${describeError(err)}`);
    throw err;
  }
}

/** Tests: forget the cached client and the JSON-mode flag (e.g. after changing LLM_BASE_URL). */
export function resetLlmClientForTests(): void {
  openaiClient = null;
  jsonModeUnsupported = false;
}

/** Exported as one object so tests can `vi.spyOn(llm, "chatJson")`. */
export const llm = { chatJson, embed };

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}`);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}
