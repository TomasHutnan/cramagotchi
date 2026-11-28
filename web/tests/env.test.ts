import { afterEach, describe, expect, it, vi } from "vitest";
import { getEnv } from "@/server/env";

afterEach(() => vi.unstubAllEnvs());

describe("env", () => {
  it("rejects an unknown LLM_MODE", () => {
    vi.stubEnv("LLM_MODE", "banana");
    expect(() => getEnv()).toThrow(/LLM_MODE/);
  });

  it("rejects a bad RELEVANCE_THRESHOLD", () => {
    vi.stubEnv("RELEVANCE_THRESHOLD", "2");
    expect(() => getEnv()).toThrow(/RELEVANCE_THRESHOLD/);
  });

  it("defaults the threshold to 0.55", () => {
    vi.stubEnv("RELEVANCE_THRESHOLD", undefined as unknown as string);
    expect(getEnv().relevanceThreshold).toBe(0.55);
  });
});
