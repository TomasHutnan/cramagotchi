/**
 * `npm run llm:check`: checks the live gateway from web/.env.local. Never prints the key.
 * Exit code 0 when chat and embeddings both work.
 */
import "./load-env";
import { APIError } from "openai";
import { getOpenAI, parseJsonObject, rawChat, resetLlmClientForTests, CHAT_MAX_TOKENS } from "../src/server/ai/client";
import { getEnv } from "../src/server/env";

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) teach-the-cat/0.1";

function explain(err: unknown): string {
  if (err instanceof APIError) {
    const body = typeof err.error === "string" ? err.error : JSON.stringify(err.error ?? "");
    if (err.status === 401) return "401: the key is wrong or expired. Check LLM_API_KEY in web/.env.local.";
    if (err.status === 403 && /<html|<!doctype/i.test(`${body} ${err.message}`))
      return "403 with an HTML page: a proxy or Cloudflare blocked the request (not the API itself).";
    if (err.status === 403) return `403: the key has no access to this model or endpoint. ${err.message}`;
    if (err.status === 404)
      return "404: wrong model name or wrong base URL path. Check LLM_CHAT_MODEL / LLM_EMBED_MODEL, and whether LLM_BASE_URL needs /v1 at the end.";
    if (err.status === 400) return `400: the gateway rejected the request: ${err.message}`;
    if (err.status && err.status >= 500) return `${err.status}: the gateway has a server error. Try again in a minute.`;
    return `${err.status ?? "network"}: ${err.message}`;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/timed? ?out/i.test(msg)) return `timeout: the gateway did not answer in time. ${msg}`;
  if (/ENOTFOUND|ECONNREFUSED|fetch failed|Connection error/i.test(msg)) return `cannot reach the gateway (${msg}). Check LLM_BASE_URL and your network.`;
  return msg;
}

function isHtml403(err: unknown): boolean {
  return err instanceof APIError && err.status === 403 && /<html|<!doctype/i.test(`${JSON.stringify(err.error ?? "")} ${err.message}`);
}

/** Runs a step; on a 403 HTML block, retries once with a browser-like User-Agent. */
async function step<T>(name: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (err) {
    if (isHtml403(err) && !process.env.LLM_USER_AGENT) {
      console.log(`  ${name}: 403 HTML block, retrying with an explicit browser-like User-Agent...`);
      process.env.LLM_USER_AGENT = BROWSER_UA;
      resetLlmClientForTests();
      try {
        const out = await fn();
        console.log(`  that worked: set LLM_USER_AGENT="${BROWSER_UA}" in web/.env.local`);
        return out;
      } catch (err2) {
        console.log(`FAIL ${name}: ${explain(err2)}`);
        return undefined;
      }
    }
    console.log(`FAIL ${name}: ${explain(err)}`);
    return undefined;
  }
}

async function main() {
  const env = getEnv();
  console.log(`LLM_MODE      ${env.llmMode}`);
  console.log(`base URL      ${env.llmBaseUrl || "(not set)"}`);
  console.log(`chat model    ${env.chatModel}`);
  console.log(`embed model   ${env.embedModel}`);
  console.log(`key           ${env.llmApiKey ? "set" : "(not set)"}`);
  if (!env.llmBaseUrl || !env.llmApiKey) {
    console.log("FAIL: put LLM_BASE_URL and LLM_API_KEY into web/.env.local (copy .env.example).");
    process.exit(1);
  }
  if (env.llmMode !== "live") console.log("note: LLM_MODE is not live; this check still calls the gateway, but the app will run in mock mode.");

  // 1. Models
  const models = await step("GET /models", async () => {
    const ids: string[] = [];
    for await (const m of getOpenAI().models.list()) ids.push(m.id);
    return ids;
  });
  if (models) {
    console.log(`ok   GET /models: ${models.length} models`);
    for (const want of [env.chatModel, env.embedModel]) {
      console.log(`     ${models.includes(want) ? "found  " : "MISSING"} ${want}`);
    }
  } else {
    console.log("     (some gateways do not support /models; continuing)");
  }

  // 2. Chat must return {"ok": true}
  let chatOk = false;
  const started = Date.now();
  const raw = await step("chat", () => rawChat('Reply with JSON only: {"ok": true}', "ping", 0));
  if (raw !== undefined) {
    const ms = Date.now() - started;
    if (raw.trim() === "") {
      console.log(`FAIL chat: empty message content after ${ms} ms. The model probably used its token budget on reasoning; raise max_tokens (now ${CHAT_MAX_TOKENS}).`);
    } else {
      try {
        const parsed = parseJsonObject(raw) as { ok?: unknown };
        chatOk = parsed.ok === true;
        console.log(chatOk ? `ok   chat: {"ok": true} in ${ms} ms` : `FAIL chat: JSON without ok=true in ${ms} ms. Raw text:\n${raw}`);
      } catch {
        console.log(`FAIL chat: invalid JSON in ${ms} ms. Raw text:\n${raw}`);
      }
    }
  }

  // 3. Embedding
  let embedOk = false;
  const t2 = Date.now();
  const emb = await step("embedding", () => getOpenAI().embeddings.create({ model: env.embedModel, input: ["Rastlina berie jedlo z hliny."] }, { timeout: 10_000 }));
  if (emb) {
    const len = emb.data[0]?.embedding.length ?? 0;
    embedOk = len > 0;
    console.log(`${embedOk ? "ok  " : "FAIL"} embedding: vector length ${len} in ${Date.now() - t2} ms${len === 1024 ? " (bge-m3 size)" : ""}`);
  }

  const pass = chatOk && embedOk;
  console.log(pass ? "\nPASS: the live model is ready." : "\nFAIL: see the lines above.");
  process.exit(pass ? 0 : 1);
}

main().catch((err) => {
  console.log(`FAIL: ${explain(err)}`);
  process.exit(1);
});
