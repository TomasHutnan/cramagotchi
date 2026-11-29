/** TASK11 part 4: "Pošli späť na opravu" crosses out the cited notes and reopens the slot, like the student's reteach. */
import { expect, it } from "vitest";
import { stepQuestions } from "@/server/checks";
import { getDemoTopic } from "@/server/content/topics";
import { resetDbForTests } from "@/server/db";
import * as repo from "@/server/db/repo";
import { goToStep, newCat } from "@/server/debug/actions";
import { openSendBackStep, sendBack, sendBackStats } from "@/server/teacher/sendBack";
import { seedDemo } from "@/server/teacher/seed";

it("reopens the slot of a live cat whose latest answer is still wrong", () => {
  const db = resetDbForTests();
  seedDemo(db);
  const cat = newCat(db, "Lea", "older");
  db.prepare("UPDATE cats SET class_id = '8b' WHERE id = ?").run(cat.id);
  goToStep(db, cat.id, 2, "wrong");
  const q = stepQuestions(getDemoTopic(), "c1", "older")[0];
  const opt = q.options.find((o) => o.misconception)!;
  const note = repo.listActiveStepEntries(db, cat.id, "c1").find((e) => e.slotId === q.slots![0])!;
  repo.insertCheck(db, {
    catId: cat.id, kind: "step", conceptId: "c1", score: 0, total: 1, passed: false,
    answers: [{ questionId: q.id, choice: opt.id, unknown: false, correct: false, misconceptionId: opt.misconception, citedEntryIds: [note.id], line: "" }],
  });

  expect(sendBack(db, "8b", opt.misconception!)).toBeGreaterThanOrEqual(1);
  expect(repo.getEntry(db, note.id)!.active).toBe(false);
  expect(repo.getSlotProgress(db, cat.id, "c1").find((r) => r.slotId === q.slots![0])!.status).toBe("open");
  expect(openSendBackStep(db, cat.id)).toBe(1);
  expect(sendBackStats(db, "8b").get(opt.misconception!)!.fixed).toBe(0);
});
