import { beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";

let db: Db;
beforeEach(() => {
  db = resetDbForTests();
});

describe("schema v4: levels, slots, kinds", () => {
  it("a cat stores its level, default older", () => {
    expect(repo.createCat(db, "Mica", ["c1"]).level).toBe("older");
    expect(repo.createCat(db, "Bobo", ["c1"], "younger").level).toBe("younger");
  });

  it("an invalid level is rejected by the database", () => {
    expect(() => repo.createCat(db, "X", ["c1"], "toddler" as repo.CatLevel)).toThrow();
  });

  it("messages store slot and kind, and the raw text is unchanged", () => {
    const cat = repo.createCat(db, "Mica", ["c1"]);
    const m = repo.insertMessage(db, cat.id, "c1", "student", "nn, hlinu nepapa");
    expect(m.slotId).toBeNull();
    repo.setMessageMeta(db, m.id, { slotId: "c1a", kind: "claim" });
    expect(repo.getMessage(db, m.id)).toMatchObject({ slotId: "c1a", kind: "claim", text: "nn, hlinu nepapa" });
  });

  it("notes store slot_id and source_message_id, without an embedding", () => {
    const cat = repo.createCat(db, "Mica", ["c1"]);
    const m = repo.insertMessage(db, cat.id, "c1", "student", "nn, hlinu nepapa");
    const [e] = repo.insertEntries(db, cat.id, "c1", m.id, [{ text: "Rastlina neje hlinu.", slotId: "c1a" }]);
    expect(e).toMatchObject({ slotId: "c1a", sourceMessageId: m.id, sourceText: "nn, hlinu nepapa" });
    expect(repo.getEntryEmbedding(db, e.id)).toBeUndefined();
  });

  it("slot progress is created once, in order, and updated", () => {
    const cat = repo.createCat(db, "Mica", ["c1"]);
    repo.ensureSlotProgress(db, cat.id, "c1", ["c1a", "c1b", "c1c"]);
    repo.updateSlot(db, cat.id, "c1", "c1a", { status: "probing", dontKnowCount: 1 });
    repo.ensureSlotProgress(db, cat.id, "c1", ["c1a", "c1b", "c1c"]);
    const rows = repo.getSlotProgress(db, cat.id, "c1");
    expect(rows.map((r) => r.slotId)).toEqual(["c1a", "c1b", "c1c"]);
    expect(rows[0]).toMatchObject({ status: "probing", dontKnowCount: 1, confusedCount: 0 });
    expect(rows[1].status).toBe("open");
  });

  it("slot entries: active only, these slots only, most recent first, max 6", () => {
    const cat = repo.createCat(db, "Mica", ["c1"]);
    const m = repo.insertMessage(db, cat.id, "c1", "student", "x");
    const many = Array.from({ length: 8 }, (_, i) => ({ text: `Poznámka ${i}.`, slotId: "c1a" }));
    const entries = repo.insertEntries(db, cat.id, "c1", m.id, [...many, { text: "Iná.", slotId: "c1b" }]);
    repo.deactivateEntries(db, cat.id, [entries[7].id]);
    const got = repo.listActiveSlotEntries(db, cat.id, ["c1a"]);
    expect(got.map((e) => e.text)).toEqual(["Poznámka 6.", "Poznámka 5.", "Poznámka 4.", "Poznámka 3.", "Poznámka 2.", "Poznámka 1."]);
    expect(repo.listActiveSlotEntries(db, cat.id, [])).toEqual([]);
    expect(repo.listActiveStepEntries(db, cat.id, "c1")).toHaveLength(8);
  });
});
