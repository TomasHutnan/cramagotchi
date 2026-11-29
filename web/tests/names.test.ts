import { describe, expect, it } from "vitest";
import { formatCatName } from "@/server/game/names";

describe("cat name", () => {
  it("capitalizes the first letter", () => {
    expect(formatCatName("mica")).toBe("Mica");
  });
  it("handles Slovak letters and extra spaces", () => {
    expect(formatCatName("  čierna   mica ")).toBe("Čierna mica");
  });
  it("keeps an already capitalized name", () => {
    expect(formatCatName("Mica")).toBe("Mica");
  });
});
