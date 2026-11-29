import { beforeEach, describe, expect, it } from "vitest";
import { skip, teach } from "@/server/ai/teach";
import { getDemoTopic, getSteps } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { openStep } from "@/server/dialogueState";
import { getNotebook } from "@/server/notebookView";

const steps = getSteps(getDemoTopic());
let db: Db;

beforeEach(() => {
  db = resetDbForTests();
});

function newCat(level: repo.CatLevel = "older"): string {
  const id = repo.createCat(db, "Mica", steps.map((s) => s.id), level).id;
  openStep(db, id, "c1");
  return id;
}

describe("notebook by slot", () => {
  it("each step page lists its slot questions in level wording, notes under them", async () => {
    const catId = newCat();
    await teach(db, { catId, conceptId: "c1", text: "ano, je hlinu cez korene", pasted: false });
    const [page1, page2] = getNotebook(db, catId);
    expect(page1.slots.map((s) => s.question)).toEqual(["Je rastlina hlinu?", "Tak odkiaľ berie jedlo?", "Z čoho je väčšina hmoty rastliny?"]);
    expect(page1.slots[0].notes.map((n) => n.text)).toEqual(["Ano, je hlinu cez korene."]);
    expect(page1.slots[0].notes[0].sourceText).toBe("ano, je hlinu cez korene");
    expect(page1.slots[1].notes).toEqual([]);
    expect(page2).toMatchObject({ locked: true, slots: [] });
  });

  it("crossed-out notes stay, inactive; skipped slots are marked", async () => {
    const catId = newCat();
    await teach(db, { catId, conceptId: "c1", text: "ano, je hlinu cez korene", pasted: false });
    const [note] = repo.listEntries(db, catId);
    repo.deactivateEntries(db, catId, [note.id]);
    await teach(db, { catId, conceptId: "c1", text: "neviem", pasted: false }); // skips the probe
    skip(db, catId, "c1");
    const page = getNotebook(db, catId)[0];
    expect(page.slots[0].notes).toMatchObject([{ id: note.id, active: false }]);
    expect(page.slots[1].skipped).toBe(true);
    expect(page.slots[2].skipped).toBe(false);
  });

  it("a younger cat sees only the younger questions, in younger wording", () => {
    const page = getNotebook(db, newCat("younger"))[0];
    expect(page.slots.map((s) => s.question)).toEqual(["Papá rastlina hlinu z kvetináča?", "Tak ako sa rastlina naje?"]);
  });
});
