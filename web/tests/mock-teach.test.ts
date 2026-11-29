import { describe, expect, it } from "vitest";
import { firstSentence, mockTeachReply, TeachReplySchema } from "@/server/ai/teach";

describe("mock teach reply", () => {
  it("keeps the student's claim as the note, even when it is wrong", () => {
    const reply = mockTeachReply("Rastlina berie jedlo z hliny cez korene.", 0);
    expect(reply.understood).toEqual(["Rastlina berie jedlo z hliny cez korene."]);
    expect(reply.mood).toBe("gotIt");
    expect(TeachReplySchema.safeParse(reply).success).toBe(true);
  });

  it("shortens to one sentence", () => {
    expect(firstSentence("Prvá veta. Druhá veta!")).toBe("Prvá veta.");
    expect(firstSentence("  bez bodky  ")).toBe("bez bodky");
  });

  it("rotates follow-ups deterministically", () => {
    const a = mockTeachReply("x", 0).followUp;
    const b = mockTeachReply("x", 1).followUp;
    expect(a).not.toBe(b);
    expect(mockTeachReply("x", 0).followUp).toBe(a);
  });
});
