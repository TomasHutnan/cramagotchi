import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyOverrides, buildClassifyUser, classify, CLASSIFY_SYSTEM, mockClassify, modelCopy, type ClassifyInput } from "@/server/ai/classify";
import { llm } from "@/server/ai/client";
import { getDemoTopic, localize } from "@/server/content/topics";

const base: ClassifyInput = {
  level: "older",
  slots: [
    { id: "c1a", ask: "Je rastlina hlinu?", current: true },
    { id: "c1b", ask: "Tak odkiaľ berie jedlo?", current: false },
    { id: "c1c", ask: "Z čoho je väčšina hmoty rastliny?", current: false },
  ],
  previousCatLine: "Je rastlina hlinu?",
  notes: [],
  message: "",
};
const withMsg = (message: string, extra: Partial<ClassifyInput> = {}): ClassifyInput => ({ ...base, ...extra, message });

afterEach(() => vi.restoreAllMocks());

describe("deterministic overrides", () => {
  it('a message ending with "?" can never be a claim or retraction', () => {
    const out = applyOverrides({ kind: "claim", notes: [{ slot: "c1a", text: "Rastlina je korene." }], retracts: [] }, withMsg("korene?"));
    expect(out).toEqual({ kind: "guess", notes: [], retracts: [], overrides: ["? rule: claim to guess"], dropped: [] });
    const r = applyOverrides({ kind: "retraction", notes: [{ slot: "c1a", text: "Rastlina neje hlinu." }], retracts: ["n1"] }, withMsg("neje?"));
    expect(r.kind).toBe("guess");
  });

  it('"?" keeps confused, offTopic and dontKnow', () => {
    for (const kind of ["confused", "offTopic", "dontKnow"] as const) {
      expect(applyOverrides({ kind, notes: [], retracts: [] }, withMsg("čo?")).kind).toBe(kind);
    }
  });

  it("notes are dropped for every kind except claim and retraction", () => {
    const out = applyOverrides({ kind: "extra", notes: [{ slot: "c1a", text: "Rastliny dýchajú." }], retracts: [] }, withMsg("a dychaju"));
    expect(out.notes).toEqual([]);
  });

  it("a claim with no raw notes: incomplete if unfinished, otherwise lost", () => {
    expect(applyOverrides({ kind: "claim", notes: [], retracts: [] }, withMsg("nie")).kind).toBe("incomplete");
    const long = withMsg("rastlina si jedlo vyrobi sama zo svetla a vody");
    expect(applyOverrides({ kind: "claim", notes: [], retracts: [] }, long).kind).toBe("lost");
  });

  it("a claim whose notes were all dropped: repeat, extra or incomplete, with the reason per note", () => {
    const other = applyOverrides({ kind: "claim", notes: [{ slot: "c9z", text: "Iný krok sem nepatrí." }], retracts: [] }, withMsg("x"));
    expect(other).toMatchObject({ kind: "extra", dropped: ["notInStep"] });
    const short = applyOverrides({ kind: "claim", notes: [{ slot: "c1a", text: "Nie" }], retracts: [] }, withMsg("nie"));
    expect(short).toMatchObject({ kind: "incomplete", dropped: ["tooShort"] });
    const mixed = applyOverrides({ kind: "claim", notes: [{ slot: "c9z", text: "Iný krok sem nepatrí." }, { slot: "c1a", text: "Nie" }], retracts: [] }, withMsg("nie"));
    expect(mixed).toMatchObject({ kind: "incomplete", dropped: ["notInStep", "tooShort"] });
    const input = withMsg("rastlina je hlinu", { notes: [{ id: "id-1", slotId: "c1a", text: "Rastlina je hlinu." }] });
    const dupAndOther = applyOverrides({ kind: "claim", notes: [{ slot: "c9z", text: "Iný krok sem nepatrí." }, { slot: "c1a", text: "rastlina je hlinu" }], retracts: [] }, input);
    expect(dupAndOther).toMatchObject({ kind: "repeat", dropped: ["notInStep", "duplicate"] });
  });

  it("the model says incomplete: kept only when the message looks unfinished, otherwise lost", () => {
    expect(applyOverrides({ kind: "incomplete", notes: [], retracts: [] }, withMsg("lebo..")).kind).toBe("incomplete");
    expect(applyOverrides({ kind: "incomplete", notes: [], retracts: [] }, withMsg("rastlina berie jedlo zo vzduchu a z vody")).kind).toBe("lost");
  });

  it("notes are tidied, kept wrong, deduplicated against active notes", () => {
    const input = withMsg("je hlinu", { notes: [{ id: "id-1", slotId: "c1a", text: "Rastlina je hlinu." }] });
    const dup = applyOverrides({ kind: "claim", notes: [{ slot: "c1a", text: "rastlina je hlinu" }], retracts: [] }, input);
    expect(dup.kind).toBe("repeat");
    const fresh = applyOverrides({ kind: "claim", notes: [{ slot: "c1b", text: "rastlina berie jedlo z hliny" }], retracts: [] }, input);
    expect(fresh.notes).toEqual([{ slot: "c1b", text: "Rastlina berie jedlo z hliny." }]);
  });

  it("retract aliases map back to note ids; unknown ones are dropped", () => {
    const input = withMsg("nie, hlinu neje", { notes: [{ id: "real-uuid", slotId: "c1a", text: "Rastlina je hlinu." }] });
    const out = applyOverrides({ kind: "retraction", notes: [{ slot: "c1a", text: "Rastlina neje hlinu." }], retracts: ["n1", "n9"] }, input);
    expect(out.retracts).toEqual(["real-uuid"]);
    expect(out.notes).toHaveLength(1);
  });
});

describe("prompt input", () => {
  it("shows slots, the current one, the last line, notes with aliases and the message", () => {
    const user = buildClassifyUser(withMsg("lebo z nej rastie", { notes: [{ id: "uuid-x", slotId: "c1a", text: "Rastlina je hlinu." }], previousCatLine: "Prečo?" }));
    expect(user).toContain('c1a (current): "Je rastlina hlinu?"');
    expect(user).toContain('"Prečo?"');
    expect(user).toContain('n1 (c1a): "Rastlina je hlinu."');
    expect(user).not.toContain("uuid-x");
    expect(user).toContain('"lebo z nej rastie"');
  });

  it("never contains the source text, descriptions, exam questions or answer keys", () => {
    const topic = getDemoTopic();
    const prompt = CLASSIFY_SYSTEM + buildClassifyUser(withMsg("x"));
    for (const c of topic.concepts) {
      expect(prompt).not.toContain(localize(c.source!));
      expect(prompt).not.toContain(localize(c.description));
    }
    for (const q of topic.gym.questions) {
      expect(prompt).not.toContain(localize(q.text));
      for (const o of q.options) expect(prompt).not.toContain(localize(o.text));
    }
  });

  it("does not contain the eval cases", () => {
    const file = path.resolve(__dirname, "..", "..", "content", "evals", "classifier-cases.json");
    const cases = JSON.parse(fs.readFileSync(file, "utf8")).cases as { message: string }[];
    for (const c of cases) expect(CLASSIFY_SYSTEM).not.toContain(`"${c.message}"`);
  });
});

describe("mock classifier", () => {
  it.each([
    ["korene?", "guess"],
    ["asi nie", "guess"],
    ["neviem", "dontKnow"],
    ["nechapem otazku", "confused"],
    ["lebo..", "incomplete"],
    ["ahoj mica", "offTopic"],
  ] as const)("%s → %s", (message, kind) => {
    expect(mockClassify(withMsg(message)).kind).toBe(kind);
  });

  it("a claim goes under the current slot, cleaned, still wrong", () => {
    expect(mockClassify(withMsg("ano je hlinu cez korene"))).toEqual({
      kind: "claim",
      notes: [{ slot: "c1a", text: "ano je hlinu cez korene" }],
      retracts: [],
    });
  });

  it("a retraction targets the latest note of the slot", () => {
    const out = mockClassify(withMsg("nie, to som povedal zle, hlinu neje", { notes: [{ id: "u1", slotId: "c1a", text: "Rastlina je hlinu." }] }));
    expect(out.kind).toBe("retraction");
    expect(out.retracts).toEqual(["n1"]);
  });

  it("classify() in mock mode applies the overrides and uses temperature 0", async () => {
    const spy = vi.spyOn(llm, "chatJson");
    const out = await classify(withMsg("ano je hlinu cez korene"));
    expect(out).toEqual({ kind: "claim", notes: [{ slot: "c1a", text: "Ano je hlinu cez korene." }], retracts: [], overrides: [], dropped: [] });
    expect(spy.mock.calls[0][0]).toMatchObject({ kind: "classify", temperature: 0 });
  });
});

describe("prompt quoting", () => {
  it("a message with straight double quotes stays one string in the prompt; the raw text is unchanged", () => {
    const message = 'pre rastliny je "jedlo" glukoza, ktoru samy tvoria';
    const user = buildClassifyUser(withMsg(message, { previousCatLine: 'Povedz "to"', notes: [{ id: "x", slotId: "c1a", text: 'Rastlina "neje" hlinu.' }] }));
    const line = user.split("\n").find((l) => l.startsWith("Student message: "))!;
    const literal = line.slice("Student message: ".length);
    // The whole rest of the line is one JSON string: no unescaped quote inside the message.
    expect(JSON.parse(literal)).toBe(modelCopy(message));
    expect(literal.slice(1, -1)).not.toMatch(/(^|[^\\])"/);
    expect(modelCopy(message)).toBe("pre rastliny je 'jedlo' glukoza, ktoru samy tvoria");
    expect(user).toContain(JSON.stringify('Povedz "to"'));
    expect(user).toContain(JSON.stringify('Rastlina "neje" hlinu.'));
    expect(message).toContain('"jedlo"');
  });
});
