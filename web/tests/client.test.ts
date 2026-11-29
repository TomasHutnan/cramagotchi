import { describe, expect, it } from "vitest";
import { z } from "zod";
import { cosineSimilarity, llm } from "@/server/ai/client";
import { getEnv } from "@/server/env";

describe("ai client in mock mode", () => {
  it("tests run in mock mode", () => {
    expect(getEnv().llmMode).toBe("mock");
  });

  it("chatJson returns the validated mock value", async () => {
    const out = await llm.chatJson({
      kind: "test",
      temperature: 0,
      system: "s",
      user: "u",
      schema: z.object({ mood: z.enum(["gotIt", "curious", "confused"]) }),
      mock: () => ({ mood: "curious" as const }),
    });
    expect(out).toEqual({ mood: "curious" });
  });

  it("chatJson rejects a mock that breaks the schema", async () => {
    await expect(
      llm.chatJson({ kind: "test", temperature: 0, system: "s", user: "u", schema: z.object({ n: z.number() }), mock: () => ({ n: "x" }) as never }),
    ).rejects.toThrow();
  });

  it("embeddings are deterministic and unit length", async () => {
    const [a, b] = await llm.embed(["Rastlina berie jedlo z hliny", "Rastlina berie jedlo z hliny"]);
    expect(a).toEqual(b);
    expect(Math.hypot(...a)).toBeCloseTo(1, 6);
  });

  it("texts that share words score higher than unrelated texts", async () => {
    const [q, related, unrelated] = await llm.embed([
      "Z čoho je väčšina hmoty duba?",
      "Hmota duba je hlavne z oxidu uhličitého a vody",
      "Mačky v noci spia na gauči",
    ]);
    expect(cosineSimilarity(q, related)).toBeGreaterThan(cosineSimilarity(q, unrelated));
  });

  it("embedding nothing makes no call", async () => {
    expect(await llm.embed([])).toEqual([]);
  });
});
