import { describe, expect, it } from "vitest";
import { mockTeachReply, TeachReplySchema } from "@/server/ai/teach";
import { t } from "@/lib/i18n";

describe("mock teach reply", () => {
  it("keeps the student's claim as the note, even when it is wrong", () => {
    const reply = mockTeachReply("Rastlina berie jedlo z hliny cez korene.", 0);
    expect(reply.understood).toEqual(["Rastlina berie jedlo z hliny cez korene."]);
    expect(reply.mood).toBe("gotIt");
    expect(TeachReplySchema.safeParse(reply).success).toBe(true);
  });

  it("removes filler words but not the claim", () => {
    expect(mockTeachReply("nooo akože rastlina je hlinu 😀", 0).understood).toEqual(["rastlina je hlinu"]);
  });

  it("'neviem' gives no note and points to the reading", () => {
    const r = mockTeachReply("neviem", 0);
    expect(r).toEqual({ understood: [], followUp: t().dontKnowFollowUp, mood: "confused" });
    expect(r.followUp).toContain(t().remindMe);
  });

  it("'lebo..' gives no note", () => {
    const r = mockTeachReply("lebo..", 0);
    expect(r.understood).toEqual([]);
    expect(r.mood).toBe("curious");
  });

  it("rotates follow-ups deterministically", () => {
    const a = mockTeachReply("rastlina je hlinu", 0).followUp;
    expect(mockTeachReply("rastlina je hlinu", 1).followUp).not.toBe(a);
    expect(mockTeachReply("rastlina je hlinu", 0).followUp).toBe(a);
  });
});
