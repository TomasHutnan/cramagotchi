/**
 * The only module that talks to the LLM gateway. No other file imports `openai`.
 *
 * LLM_MODE=mock: no network. Chat calls return the caller's deterministic `mock` value,
 * embeddings are a hashed bag of words (similar words -> similar vectors), so the
 * retrieval gate behaves sensibly offline.
 */
import OpenAI from "openai";
import type { z } from "zod";
import { getEnv } from "../env";

export interface ChatJsonRequest<T> {
  system: string;
  user: string;
  schema: z.ZodType<T>;
  /** Deterministic fake response used in mock mode. */
  mock: () => T;
  temperature?: number;
}

export const MOCK_EMBED_DIM = 256;

let openaiClient: OpenAI | null = null;
let modeLogged = false;

/** The mode is logged on the server, never shown on a screen. */
function logModeOnce(): void {
  if (modeLogged || process.env.VITEST) return;
  modeLogged = true;
  const env = getEnv();
  console.info(`[llm] LLM_MODE=${env.llmMode}${env.llmMode === "live" ? ` chat=${env.chatModel} embed=${env.embedModel}` : ""}`);
}

function getOpenAI(): OpenAI {
  if (openaiClient) return openaiClient;
  const env = getEnv();
  if (!env.llmBaseUrl || !env.llmApiKey) {
    throw new Error("LLM_MODE=live needs LLM_BASE_URL and LLM_API_KEY (see .env.example)");
  }
  openaiClient = new OpenAI({ baseURL: env.llmBaseUrl, apiKey: env.llmApiKey });
  return openaiClient;
}

function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("LLM reply contains no JSON object");
  return JSON.parse(trimmed.slice(start, end + 1));
}

async function chatJson<T>(req: ChatJsonRequest<T>): Promise<T> {
  logModeOnce();
  const env = getEnv();
  if (env.llmMode === "mock") return req.schema.parse(req.mock());

  const client = getOpenAI();
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.chat.completions.create({
      model: env.chatModel,
      temperature: req.temperature ?? 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.user },
      ],
    });
    try {
      const parsed = req.schema.safeParse(extractJson(res.choices[0]?.message?.content ?? ""));
      if (parsed.success) return parsed.data;
      lastError = parsed.error;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`LLM returned invalid JSON twice: ${String(lastError)}`);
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

export function mockEmbedding(text: string): number[] {
  const v = new Array<number>(MOCK_EMBED_DIM).fill(0);
  for (const word of tokenize(text)) {
    // crude stemming so "korene" and "koreňmi" share a bucket
    const stem = word.length > 4 ? word.slice(0, 5) : word;
    v[hashWord(stem) % MOCK_EMBED_DIM] += 1;
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return norm === 0 ? v : v.map((x) => x / norm);
}

async function embed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  logModeOnce();
  const env = getEnv();
  if (env.llmMode === "mock") return texts.map(mockEmbedding);

  const res = await getOpenAI().embeddings.create({ model: env.embedModel, input: texts });
  return res.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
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
