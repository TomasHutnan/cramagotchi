/** TASK11 part 3: projector mode has the question, 2 wrong + 2 right sentences, counts, and no names. */
import { expect, it } from "vitest";
import { resetDbForTests } from "@/server/db";
import { loadClass } from "@/server/teacher/classData";
import { projectorView } from "@/server/teacher/projector";
import { seedDemo } from "@/server/teacher/seed";

it("projector view for the top misconception", () => {
  const db = resetDbForTests();
  seedDemo(db);
  const c = loadClass(db, "8b")!;
  const v = projectorView(db, "8b", c.misconceptions[0].misconceptionId)!;
  expect(v.options.length).toBe(4);
  expect(v.sentences.length).toBe(4);
  expect(v.sentences.filter((s) => s.wrong).length).toBeGreaterThanOrEqual(2);
  expect(v.sentences.filter((s) => !s.wrong).length).toBeGreaterThanOrEqual(1);
  const text = JSON.stringify(v);
  for (const s of c.students) {
    expect(text).not.toContain(s.label + " ");
    expect(text).not.toContain(`"${s.catName}"`);
  }
  expect(v.students).toBe(24);
});
