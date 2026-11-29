import { describe, expect, it } from "vitest";
import type { CatLines } from "@/server/content/catLines";
import { getCatLines } from "@/server/content/catLines";
import {
  currentSlot,
  isReady,
  openingLine,
  respond,
  skipCurrent,
  type ActiveNote,
  type ClassifiedMessage,
  type DialogueSlot,
} from "@/server/game/dialogue";

const P = (s: string) => [s];
const lines: CatLines = {
  pools: {
    ack: P("ACK"), probeSkipped: P("PSKIP"), guess: P("GUESS"), dontKnow: P("DK"), dontKnowAgain: P("DK2"),
    confused: P("CONF"), retraction: P("RETR"), offTopic: P("OFF"), extra: P("EXTRA"), ready: P("READY"),
    refusedPaste: P("PASTE"), skipped: P("SKIP"), incomplete: P("INC"), lost: P("LOST"), repeat: P("REPEAT"),
  },
  probes: { why: P("WHY"), how: P("HOW"), example: P("EX") },
};
const seed = { catKey: "cat", conceptId: "c1", messageCount: 1 };

function slots(): DialogueSlot[] {
  return [
    { id: "c1a", status: "open", dontKnowCount: 0, confusedCount: 0, ask: "ASK-A", askSimple: "SIMPLE-A", probe: "why" },
    { id: "c1b", status: "open", dontKnowCount: 0, confusedCount: 0, ask: "ASK-B", askSimple: "SIMPLE-B", probe: "how" },
    { id: "c1c", status: "open", dontKnowCount: 0, confusedCount: 0, ask: "ASK-C", askSimple: "SIMPLE-C", probe: null },
  ];
}
const msg = (kind: ClassifiedMessage["kind"], notes: ClassifiedMessage["notes"] = [], retracts: string[] = []): ClassifiedMessage => ({ kind, notes, retracts });
const run = (s: DialogueSlot[], m: ClassifiedMessage, notes: ActiveNote[] = []) => respond({ slots: s, message: m, notes, lines, seed });
const status = (s: DialogueSlot[]) => s.map((x) => x.status);

describe("claims and probes", () => {
  it("claim on the current slot with a probe → probing, ack + probe", () => {
    const out = run(slots(), msg("claim", [{ slot: "c1a", text: "Rastlina je hlinu." }]));
    expect(status(out.slots)).toEqual(["probing", "open", "open"]);
    expect(out.lines).toEqual(["ACK", "WHY"]);
    expect(out.store).toEqual([{ slot: "c1a", text: "Rastlina je hlinu." }]);
    expect(out.expression).toBe("gotit");
  });

  it("claim while probing → answered, ack + next ask", () => {
    const s = slots();
    s[0].status = "probing";
    const out = run(s, msg("claim", [{ slot: "c1a", text: "Lebo z nej rastie." }]));
    expect(status(out.slots)).toEqual(["answered", "open", "open"]);
    expect(out.lines).toEqual(["ACK", "ASK-B"]);
  });

  it("claim on a slot without probe → answered; the last one makes the step ready", () => {
    const s = slots();
    s[0].status = "answered";
    s[1].status = "answered";
    const out = run(s, msg("claim", [{ slot: "c1c", text: "Zo vzduchu." }]));
    expect(status(out.slots)).toEqual(["answered", "answered", "answered"]);
    expect(out.lines).toEqual(["ACK", "READY"]);
    expect(out.actions).toContain("ready");
  });

  it("claim on a non-current slot → that slot answered, the current one keeps going", () => {
    const out = run(slots(), msg("claim", [{ slot: "c1b", text: "B." }]));
    expect(status(out.slots)).toEqual(["open", "answered", "open"]);
    expect(out.lines).toEqual(["ACK", "ASK-A"]);
  });

  it("probe rule: a short one-slot answer is probed", () => {
    const out = respond({ slots: slots(), message: msg("claim", [{ slot: "c1a", text: "Rastlina neje hlinu." }]), notes: [], lines, seed, wordCount: 3 });
    expect(status(out.slots)).toEqual(["probing", "open", "open"]);
    expect(out.lines).toEqual(["ACK", "WHY"]);
  });

  it("probe rule: an answer with notes for two slots is not probed (case 41)", () => {
    const notes = [{ slot: "c1a", text: "Rastlina neje hlinu." }, { slot: "c1b", text: "Rastlina si vyrába jedlo fotosyntézou." }];
    const out = respond({ slots: slots(), message: msg("claim", notes), notes: [], lines, seed, wordCount: 30 });
    expect(status(out.slots)).toEqual(["answered", "answered", "open"]);
    expect(out.lines).toEqual(["ACK", "ASK-C"]);
  });

  it("probe rule: a one-slot answer longer than 8 words is not probed", () => {
    const out = respond({ slots: slots(), message: msg("claim", [{ slot: "c1a", text: "A." }]), notes: [], lines, seed, wordCount: 9 });
    expect(status(out.slots)).toEqual(["answered", "open", "open"]);
    const eight = respond({ slots: slots(), message: msg("claim", [{ slot: "c1a", text: "A." }]), notes: [], lines, seed, wordCount: 8 });
    expect(status(eight.slots)).toEqual(["probing", "open", "open"]);
  });

  it("notes for slots outside the step are dropped; nothing left → incomplete", () => {
    const out = run(slots(), msg("claim", [{ slot: "c9z", text: "X." }]));
    expect(out.kind).toBe("incomplete");
    expect(out.store).toEqual([]);
    expect(out.lines).toEqual(["INC"]);
    expect(status(out.slots)).toEqual(["open", "open", "open"]);
  });
});

describe("other kinds", () => {
  it("lost: the lost line, thinking, refill, no state change", () => {
    const out = run(slots(), msg("lost"));
    expect(out).toMatchObject({ kind: "lost", lines: ["LOST"], expression: "thinking", actions: ["refill"], store: [] });
    expect(out.slots).toEqual(slots());
  });

  it("repeat: the repeat line, then the current question (or ready), gotit, no state change", () => {
    const out = run(slots(), msg("repeat"));
    expect(out).toMatchObject({ kind: "repeat", lines: ["REPEAT", "ASK-A"], expression: "gotit", store: [] });
    expect(out.slots).toEqual(slots());
    const done = slots().map((s) => ({ ...s, status: "answered" as const }));
    expect(run(done, msg("repeat")).lines).toEqual(["REPEAT", "READY"]);
  });

  it("extra: no notes, extra + current ask", () => {
    expect(run(slots(), msg("extra"))).toMatchObject({ lines: ["EXTRA", "ASK-A"], store: [], expression: "curious" });
  });

  it("guess: no notes, guess line, state unchanged", () => {
    const out = run(slots(), msg("guess", [{ slot: "c1a", text: "Korene." }]));
    expect(out).toMatchObject({ lines: ["GUESS"], store: [], expression: "curious" });
    expect(out.slots).toEqual(slots());
  });

  it("incomplete: incomplete line", () => {
    expect(run(slots(), msg("incomplete")).lines).toEqual(["INC"]);
  });

  it("offTopic: offTopic + current ask, idle", () => {
    expect(run(slots(), msg("offTopic"))).toMatchObject({ lines: ["OFF", "ASK-A"], expression: "idle" });
  });

  it("dontKnow: 1st pulses remind, 2nd offers skip", () => {
    const first = run(slots(), msg("dontKnow"));
    expect(first).toMatchObject({ lines: ["DK"], actions: ["pulseRemind"], expression: "thinking" });
    expect(first.slots[0].dontKnowCount).toBe(1);
    const second = run(first.slots, msg("dontKnow"));
    expect(second).toMatchObject({ lines: ["DK2"], actions: ["offerSkip"] });
    expect(second.slots[0].dontKnowCount).toBe(2);
  });

  it("dontKnow while probing skips the probe: answered, probeSkipped + next ask", () => {
    const s = slots();
    s[0].status = "probing";
    const out = run(s, msg("dontKnow"));
    expect(status(out.slots)).toEqual(["answered", "open", "open"]);
    expect(out.lines).toEqual(["PSKIP", "ASK-B"]);
    expect(out.actions).toEqual([]);
  });

  it("confused: simple wording; from the 2nd time also offer skip", () => {
    const first = run(slots(), msg("confused"));
    expect(first).toMatchObject({ lines: ["CONF", "SIMPLE-A"], actions: [], expression: "thinking" });
    const second = run(first.slots, msg("confused"));
    expect(second.actions).toEqual(["offerSkip"]);
    expect(second.slots[0].confusedCount).toBe(2);
  });
});

describe("retractions", () => {
  const answered = () => {
    const s = slots();
    s[0].status = "answered";
    s[1].status = "probing";
    return s;
  };

  it("crosses out the note and stores the new claim", () => {
    const out = run(answered(), msg("retraction", [{ slot: "c1a", text: "Rastlina neje hlinu." }], ["n1"]), [{ id: "n1", slotId: "c1a" }]);
    expect(out.retract).toEqual(["n1"]);
    expect(out.store).toHaveLength(1);
    expect(status(out.slots)).toEqual(["answered", "probing", "open"]);
    expect(out.lines).toEqual(["RETR", "HOW"]);
    expect(out.expression).toBe("gotit");
  });

  it("a slot with no active notes left and no new note reopens and becomes current", () => {
    const out = run(answered(), msg("retraction", [], ["n1"]), [{ id: "n1", slotId: "c1a" }]);
    expect(status(out.slots)).toEqual(["open", "probing", "open"]);
    expect(currentSlot(out.slots)?.id).toBe("c1a");
    expect(out.lines).toEqual(["RETR", "ASK-A"]);
  });

  it("a slot with another active note stays answered", () => {
    const out = run(answered(), msg("retraction", [], ["n1"]), [{ id: "n1", slotId: "c1a" }, { id: "n2", slotId: "c1a" }]);
    expect(status(out.slots)[0]).toBe("answered");
  });

  it("retract ids that are not active notes of this step are ignored", () => {
    const out = run(answered(), msg("retraction", [{ slot: "c1b", text: "Korene." }], ["zzz"]), [{ id: "n1", slotId: "c1a" }]);
    expect(out.retract).toEqual([]);
    expect(out.store).toHaveLength(1);
    expect(out.lines[0]).toBe("ACK");
  });

  it("nothing valid at all → incomplete", () => {
    expect(run(answered(), msg("retraction", [], ["zzz"])).kind).toBe("incomplete");
  });
});

describe("skip and readiness", () => {
  it("skip marks the current slot skipped and asks the next", () => {
    const out = skipCurrent(slots(), lines, seed);
    expect(status(out.slots)).toEqual(["skipped", "open", "open"]);
    expect(out.lines).toEqual(["SKIP", "ASK-B"]);
  });

  it("the step is ready when no slot is open or probing", () => {
    const s = slots();
    expect(isReady(s)).toBe(false);
    s[0].status = "skipped";
    s[1].status = "answered";
    s[2].status = "probing";
    expect(isReady(s)).toBe(false);
    s[2].status = "answered";
    expect(isReady(s)).toBe(true);
    expect(skipCurrent(s, lines, seed).actions).toEqual(["ready"]);
  });

  it("skipping the last slot is ready", () => {
    const s = slots();
    s[0].status = "answered";
    s[1].status = "answered";
    expect(skipCurrent(s, lines, seed)).toMatchObject({ lines: ["SKIP", "READY"], actions: ["ready"] });
  });

  it("opening line: current ask, the probe while probing, or ready", () => {
    const s = slots();
    expect(openingLine(s, lines, seed)).toBe("ASK-A");
    s[0].status = "probing";
    expect(openingLine(s, lines, seed)).toBe("WHY");
    for (const x of s) x.status = "answered";
    expect(openingLine(s, lines, seed)).toBe("READY");
  });

  it("works with the real line pools", () => {
    const out = respond({ slots: slots(), message: msg("guess"), notes: [], lines: getCatLines(), seed });
    expect(getCatLines().pools.guess).toContain(out.lines[0]);
  });
});
