import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/server/ai/client";
import { embedTexts } from "@/server/ai/embeddings";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { blobToVector, vectorToBlob } from "@/server/db/vectors";

let db: Db;
beforeEach(() => {
  db = resetDbForTests();
});
afterEach(() => vi.restoreAllMocks());

describe("embedding storage", () => {
  it("round-trips a vector through a Float32 blob", () => {
    const v = [0.6, -0.8, 0];
    const blob = vectorToBlob(v);
    expect(blob.byteLength).toBe(12);
    blobToVector(blob).forEach((x, i) => expect(x).toBeCloseTo(v[i], 6));
  });

  it("notebook entries store the embedding as a blob", () => {
    const cat = repo.createCat(db, "Mica", ["c1"]);
    const msg = repo.insertMessage(db, cat.id, "c1", "student", "x");
    const [e] = repo.insertEntries(db, cat.id, "c1", msg.id, [{ text: "x", embedding: [0.6, 0.8] }]);
    const back = repo.getEntryEmbedding(db, e.id)!;
    expect(back[0]).toBeCloseTo(0.6, 6);
    expect(back[1]).toBeCloseTo(0.8, 6);
  });
});

describe("embedding cache", () => {
  it("embeds each distinct text once, across calls", async () => {
    const spy = vi.spyOn(llm, "embed");
    const a = await embedTexts(db, ["Rastlina je hlinu.", "Listy berú oxid uhličitý.", "Rastlina je hlinu."]);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toEqual(["Rastlina je hlinu.", "Listy berú oxid uhličitý."]);
    expect(a[0]).toEqual(a[2]);

    const b = await embedTexts(db, ["Listy berú oxid uhličitý."]);
    expect(spy).toHaveBeenCalledTimes(1); // cache hit, no new call
    b[0].forEach((x, i) => expect(x).toBeCloseTo(a[1][i], 6));
  });

  it("returns nothing and calls nothing for an empty list", async () => {
    const spy = vi.spyOn(llm, "embed");
    expect(await embedTexts(db, [])).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });
});
