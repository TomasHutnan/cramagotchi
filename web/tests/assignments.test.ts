import { beforeEach, describe, expect, it } from "vitest";
import { getDemoTopic, getSteps } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { assignmentProgress, createAssignment, formatDue, latestAssignmentForCat, listAssignments } from "@/server/teacher/assignments";
import { LEA_ID, seedDemo } from "@/server/teacher/seed";

let db: Db;
beforeEach(() => {
  db = resetDbForTests();
  seedDemo(db);
});

describe("assignments", () => {
  it("creates, lists newest first, and shows the newest on the cat's Home", () => {
    const live = repo.createCat(db, "Naživo", getSteps(getDemoTopic()).map((s) => s.id));
    db.prepare("UPDATE cats SET class_id = '8b' WHERE id = ?").run(live.id);
    expect(latestAssignmentForCat(db, live.id)).toBeUndefined();
    createAssignment(db, "8b", "photosynthesis", "2026-12-01");
    const b = createAssignment(db, "8b", "photosynthesis", "2026-12-04");
    expect(listAssignments(db, "8b")[0].id).toBe(b.id);
    expect(latestAssignmentForCat(db, live.id)).toMatchObject({ id: b.id, topicTitle: "Fotosyntéza" });
    expect(latestAssignmentForCat(db, LEA_ID)).toBeUndefined(); // Lea is in no class
    expect(formatDue("2026-12-04")).toBe("4. 12.");
  });

  it("a cat outside any class sees no assignment", () => {
    db.prepare("DELETE FROM classes").run(); // cats keep class_id = NULL via ON DELETE SET NULL
    const cat = repo.createCat(db, "Sama", getSteps(getDemoTopic()).map((s) => s.id));
    expect(latestAssignmentForCat(db, cat.id)).toBeUndefined();
  });

  it("progress is passed steps over all steps of the class", () => {
    const a = createAssignment(db, "8b", "photosynthesis", "2026-12-04");
    const p = assignmentProgress(db, a);
    expect(p.students).toBe(24);
    expect(p.allSteps).toBe(144);
    expect(p.passedSteps).toBeGreaterThan(90);
    expect(p.studentsDone).toBeLessThanOrEqual(17); // finishers whose steps all passed
    expect(p.studentsDone).toBeGreaterThan(5);
    expect(p.share).toBeCloseTo(p.passedSteps / 144);
  });

  it("rejects a bad date or topic", () => {
    expect(() => createAssignment(db, "8b", "photosynthesis", "4.12.")).toThrow();
    expect(() => createAssignment(db, "8b", "nope", "2026-12-04")).toThrow();
  });
});
