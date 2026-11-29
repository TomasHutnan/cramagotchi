/** TASK9 part 2: code from the content reaches the chat, the paper and the result sheet. */
import { beforeEach, describe, expect, it } from "vitest";
import { getCheckView } from "@/server/checkView";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { goToStep, newCat } from "@/server/debug/actions";
import { buildChat, getStepView } from "@/server/stepView";

let db: Db;
let catId: string;
beforeEach(() => {
  db = resetDbForTests();
  catId = newCat(db, "Lea", "university").id;
});

const msg = (id: string, role: "cat" | "student", slotId: string | null): repo.Message => ({
  id, catId: "c", conceptId: "m4", role, text: id, slotId, kind: null, createdAt: "2026-11-29T10:00:00Z",
});

describe("code blocks", () => {
  it("a cat bubble carries the slot's code once, when the question moves to that slot", () => {
    const code = new Map([["m4b", "client.subscribe('a/#')"]]);
    const chat = buildChat([msg("a", "cat", "m4a"), msg("s1", "student", "m4a"), msg("b", "cat", "m4b"), msg("s2", "student", "m4b"), msg("c", "cat", "m4b")], [], code);
    const cats = chat.filter((i) => i.kind === "cat");
    expect(cats.map((c) => (c.kind === "cat" ? c.code ?? null : null))).toEqual([null, "client.subscribe('a/#')", null]);
  });

  it("the step view sends slot code, and the opening bubble of a code slot shows it", () => {
    goToStep(db, catId, 4, "correct", "iot-mqtt");
    repo.updateSlot(db, catId, "m4", "m4a", { status: "answered" });
    const v = getStepView(db, catId, "m4")!;
    expect(v.slots.filter((s) => s.code).map((s) => s.id)).toEqual(["m4b", "m4c"]);
    const opening = v.chat.find((i) => i.kind === "cat");
    expect(opening && opening.kind === "cat" && opening.code).toBeTruthy();
  });

  it("check rows carry the question's code", () => {
    const id = repo.insertCheck(db, {
      catId, kind: "step", conceptId: "m4", score: 0, total: 1, passed: false,
      answers: [{ questionId: "km4b", choice: null, unknown: true, correct: false, misconceptionId: null, citedEntryIds: [], line: "x" }],
    });
    expect(getCheckView(db, id)!.rows[0].code).toBeTruthy();
  });
});
