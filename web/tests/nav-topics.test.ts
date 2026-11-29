/** TASK9 part 3: navigation views per topic. */
import { beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { newCat } from "@/server/debug/actions";
import { getNavView, topicCardRows } from "@/server/homeView";

let db: Db;
let catId: string;
beforeEach(() => {
  db = resetDbForTests();
  catId = newCat(db, "Lea", "older").id;
});

describe("nav view per topic", () => {
  it("defaults to the current topic and follows the newest activity", () => {
    const cat = repo.getCat(db, catId)!;
    expect(getNavView(db, cat).topicId).toBe("photosynthesis");
    repo.insertMessage(db, catId, "m1", "student", "broker");
    const v = getNavView(db, cat);
    expect(v).toMatchObject({ topicId: "iot-mqtt", examQuestionCount: 8, examUnlocked: false });
    expect(v.steps).toHaveLength(5);
  });

  it("a given topic id wins", () => {
    const v = getNavView(db, repo.getCat(db, catId)!, "iot-mqtt");
    expect(v.steps[0]).toMatchObject({ conceptId: "m1", status: "current" });
  });

  it("topic card rows treat done steps as finished", () => {
    const rows = topicCardRows([
      { status: "passed", order: 1, name: "a" },
      { status: "done", order: 2, name: "b" },
    ]);
    expect(rows).toEqual([{ kind: "step", status: "done", order: 2, name: "b" }, { kind: "exam" }]);
  });
});
