/**
 * The live code path against a fake OpenAI-compatible server on 127.0.0.1. No real network, no key:
 * this checks retries, the response_format fallback and robust parsing deterministically.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { llm, parseJsonObject, resetLlmClientForTests } from "@/server/ai/client";

type Reply = { status: number; body: unknown };
let queue: Reply[] = [];
let requests: { path: string; body: Record<string, unknown>; headers: http.IncomingHttpHeaders }[] = [];
let server: http.Server;

function chat(content: string): Reply {
  return { status: 200, body: { id: "x", object: "chat.completion", created: 0, model: "m", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }] } };
}

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      requests.push({ path: req.url ?? "", body: data ? JSON.parse(data) : {}, headers: req.headers });
      const next = queue.shift() ?? { status: 500, body: { error: { message: "queue empty" } } };
      res.writeHead(next.status, { "content-type": "application/json" });
      res.end(JSON.stringify(next.body));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

beforeEach(() => {
  queue = [];
  requests = [];
  vi.stubEnv("LLM_MODE", "live");
  vi.stubEnv("LLM_BASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`);
  vi.stubEnv("LLM_API_KEY", "test-key");
  resetLlmClientForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetLlmClientForTests();
});

const Schema = z.object({ ok: z.boolean() });
const req = { kind: "test", temperature: 0.3, system: "s", user: "u", schema: Schema, mock: () => ({ ok: true }) };

describe("live chat (fake gateway)", () => {
  it("sends JSON mode, temperature, max_tokens >= 1024 and a generic User-Agent", async () => {
    queue = [chat('{"ok": true}')];
    expect(await llm.chatJson(req)).toEqual({ ok: true });
    const body = requests[0].body;
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.temperature).toBe(0.3);
    expect(body.max_tokens as number).toBeGreaterThanOrEqual(1024);
    expect(requests[0].headers["user-agent"]).toBe("teach-the-cat/0.1");
  });

  it("parses a fenced reply with text around it", async () => {
    queue = [chat('Sure!\n```json\n{"ok": true}\n```\nbye')];
    expect(await llm.chatJson(req)).toEqual({ ok: true });
  });

  it("retries once on a 5xx", async () => {
    queue = [{ status: 503, body: { error: { message: "busy" } } }, chat('{"ok": true}')];
    expect(await llm.chatJson(req)).toEqual({ ok: true });
    expect(requests).toHaveLength(2);
  });

  it("does not retry a 401", async () => {
    queue = [{ status: 401, body: { error: { message: "bad key" } } }];
    await expect(llm.chatJson(req)).rejects.toThrow(/HTTP 401/);
    expect(requests).toHaveLength(1);
  });

  it("drops response_format when the gateway rejects it, and remembers", async () => {
    queue = [{ status: 400, body: { error: { message: "Unsupported parameter: response_format" } } }, chat('{"ok": true}'), chat('{"ok": false}')];
    expect(await llm.chatJson(req)).toEqual({ ok: true });
    expect(await llm.chatJson(req)).toEqual({ ok: false });
    expect(requests.map((r) => "response_format" in r.body)).toEqual([true, false, false]);
  });

  it("retries once on empty content, then fails", async () => {
    queue = [chat(""), chat("")];
    await expect(llm.chatJson(req)).rejects.toThrow(/empty content/);
    expect(requests).toHaveLength(2);
  });

  it("retries once on a wrong JSON shape and accepts the second reply", async () => {
    queue = [chat('{"ok": "yes"}'), chat('{"ok": true}')];
    expect(await llm.chatJson(req)).toEqual({ ok: true });
  });

  it("normalizes embedding vectors", async () => {
    queue = [{ status: 200, body: { object: "list", model: "m", data: [{ object: "embedding", index: 0, embedding: [3, 4] }], usage: {} } }];
    const [v] = await llm.embed(["x"]);
    expect(v[0]).toBeCloseTo(0.6);
    expect(v[1]).toBeCloseTo(0.8);
  });
});

describe("parseJsonObject", () => {
  it("takes the first balanced object and ignores braces in strings", () => {
    expect(parseJsonObject('x {"a": "}{", "b": {"c": 1}} {"z": 2}')).toEqual({ a: "}{", b: { c: 1 } });
  });
  it("throws without an object", () => {
    expect(() => parseJsonObject("no json here")).toThrow();
  });
});
