import { beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";

let db: Db;
beforeEach(() => {
  db = resetDbForTests();
});

describe("db repository", () => {
  it("a new cat has step 1 current and the rest locked", () => {
    const cat = repo.createCat(db, "Mica", ["c1", "c2", "c3"]);
    expect(cat.name).toBe("Mica");
    const progress = repo.getProgress(db, cat.id);
    expect(Object.fromEntries(progress.map((p) => [p.conceptId, p.status]))).toEqual({ c1: "current", c2: "locked", c3: "locked" });
    expect(progress.every((p) => !p.sourceSeen)).toBe(true);
  });

  it("marks the source as seen", () => {
    const cat = repo.createCat(db, "Mica", ["c1", "c2"]);
    repo.markSourceSeen(db, cat.id, "c1");
    expect(repo.getStepProgress(db, cat.id, "c1")?.sourceSeen).toBe(true);
    expect(repo.getStepProgress(db, cat.id, "c2")?.sourceSeen).toBe(false);
  });

  it("notebook entries keep their source message and concept", () => {
    const cat = repo.createCat(db, "Mica", ["c1"]);
    const msg = repo.insertMessage(db, cat.id, "c1", "student", "Rastlina je hlinu.");
    const [entry] = repo.insertEntries(db, cat.id, "c1", msg.id, [{ text: "Rastlina je hlinu.", embedding: [1, 0] }]);
    expect(entry.sourceMessageId).toBe(msg.id);
    expect(entry.conceptId).toBe("c1");
    expect(entry.active).toBe(true);
    expect(repo.listEntries(db, cat.id)[0].sourceText).toBe("Rastlina je hlinu.");
    expect(repo.countActiveEntries(db, cat.id, "c1")).toBe(1);
  });

  it("lists the last messages of a step in order", () => {
    const cat = repo.createCat(db, "Mica", ["c1", "c2"]);
    for (let i = 1; i <= 8; i++) repo.insertMessage(db, cat.id, "c1", i % 2 ? "student" : "cat", `m${i}`);
    repo.insertMessage(db, cat.id, "c2", "student", "other step");
    expect(repo.listStepMessages(db, cat.id, "c1", 6).map((m) => m.text)).toEqual(["m3", "m4", "m5", "m6", "m7", "m8"]);
    expect(repo.listStepMessages(db, cat.id, "c1")).toHaveLength(8);
  });
});
