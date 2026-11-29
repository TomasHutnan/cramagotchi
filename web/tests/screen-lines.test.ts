import { describe, expect, it } from "vitest";
import { getCatLines, getScreenLines, parseScreenLines } from "@/server/content/catLines";
import { CAT_EXPRESSIONS, catArtSrc } from "@/components/Cat";

describe("screen lines (pet, home)", () => {
  it("loads the pet pool and the four home lines from content", () => {
    const lines = getScreenLines();
    expect(lines.pet).toHaveLength(4);
    expect(lines.pet[0]).toBe("Hm?");
    expect(lines.home.new).toBe("Ja neviem vôbec nič. Naučíš ma?");
    expect(lines.home.inProgress).toContain("{passed}");
    expect(lines.home.done).toContain("{score}");
  });

  it("is optional: a file without them still loads, and the dialogue pools do not include them", () => {
    const pools = getCatLines().pools as Record<string, unknown>;
    expect(pools.pet).toBeUndefined();
    expect(pools.home).toBeUndefined();
    const pool = [{ en: "x" }];
    const raw = Object.fromEntries(
      ["ack", "probeSkipped", "guess", "dontKnow", "dontKnowAgain", "confused", "retraction", "offTopic", "extra", "ready", "refusedPaste", "skipped", "incomplete", "lost", "repeat"].map((k) => [k, pool]),
    );
    const parsed = parseScreenLines({ ...raw, probe: { why: pool, how: pool, example: pool } });
    expect(parsed.pet.length).toBeGreaterThan(0);
  });
});

describe("cat art", () => {
  it("uses idle.png for every expression without its own PNG", () => {
    for (const e of CAT_EXPRESSIONS) expect(catArtSrc(e)).toBe("/cat/idle.png");
  });
});
