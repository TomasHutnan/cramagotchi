import { describe, expect, it } from "vitest";
import { fillLine, hashString, pickLine } from "@/server/game/lines";

const pool = ["a", "b", "c", "d", "e"];
const seed = { catKey: "cat-1", conceptId: "c1", messageCount: 3 };

describe("line selection", () => {
  it("is deterministic", () => {
    expect(pickLine(pool, seed)).toBe(pickLine(pool, { ...seed }));
    expect(hashString("abc")).toBe(hashString("abc"));
  });

  it("follows hash(catKey + conceptId + messageCount) % length", () => {
    expect(pickLine(pool, seed)).toBe(pool[hashString("cat-1c13") % pool.length]);
  });

  it("varies with the message count", () => {
    const picks = new Set(Array.from({ length: 30 }, (_, n) => pickLine(pool, { ...seed, messageCount: n })));
    expect(picks.size).toBeGreaterThan(1);
  });

  it("a one-line pool always gives that line; an empty pool throws", () => {
    expect(pickLine(["x"], seed)).toBe("x");
    expect(() => pickLine([], seed)).toThrow();
  });

  it("fills {ask}", () => {
    expect(fillLine("Späť k veci: {ask}", "Je rastlina hlinu?")).toBe("Späť k veci: Je rastlina hlinu?");
    expect(fillLine("Hm.", "x")).toBe("Hm.");
  });
});
