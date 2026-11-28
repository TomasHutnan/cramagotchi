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
      system: "s",
      user: "u",
      schema: z.object({ mood: z.enum(["happy", "confused", "curious"]) }),
      mock: () => ({ mood: "curious" as const }),
    });
    expect(out).toEqual({ mood: "curious" });
  });

  it("chatJson rejects a mock that breaks the schema", async () => {
    await expect(
      llm.chatJson({ system: "s", user: "u", schema: z.object({ n: z.number() }), mock: () => ({ n: "x" }) as never }),
    ).rejects.toThrow();
  });

  it("embeddings are deterministic and unit length", async () => {
    const [a, b] = await llm.embed(["Heavier things fall faster", "Heavier things fall faster"]);
    expect(a).toEqual(b);
    expect(Math.hypot(...a)).toBeCloseTo(1, 6);
  });

  it("related texts are more similar than unrelated ones", async () => {
    const [q, related, unrelated] = await llm.embed([
      "Which lands first, a hammer or a feather?",
      "A hammer and a feather land at the same time",
      "A recursive function needs a base case",
    ]);
    expect(cosineSimilarity(q, related)).toBeGreaterThan(cosineSimilarity(q, unrelated));
  });

  it("embedding nothing makes no call", async () => {
    expect(await llm.embed([])).toEqual([]);
  });
});
