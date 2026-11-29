import { describe, expect, it } from "vitest";
import {
  activity, atRisk, coverage, forTomorrow, gradeDistribution, histogram, misconceptions, questionStats, riskLabel, selfCorrections,
  type AnswerRow, type NoteRow,
} from "@/server/game/stats";

let n = 0;
function ans(p: Partial<AnswerRow> & Pick<AnswerRow, "catId" | "questionId" | "at">): AnswerRow {
  return {
    checkId: `ch${n++}`, kind: "step", conceptId: "c1", choice: p.correct ? "B" : "A", correct: false, unknown: false,
    misconceptionId: p.correct ? null : "pm1", citedEntryIds: [], ...p,
  };
}
function note(p: Partial<NoteRow> & Pick<NoteRow, "id" | "catId">): NoteRow {
  return { conceptId: "c1", slotId: "c1a", text: "n", sourceText: `raw ${p.id}`, active: true, at: "2026-11-01T10:00:00Z", ...p };
}

describe("histogram", () => {
  it("empty input", () => {
    expect(histogram([], 3)).toEqual({ bins: [0, 0, 0, 0], mean: 0, median: 0, sd: 0, n: 0 });
  });
  it("bins, mean, median (even count), sd", () => {
    const h = histogram([2, 4, 4, 6], 8);
    expect(h.bins).toEqual([0, 0, 1, 0, 2, 0, 1, 0, 0]);
    expect(h.mean).toBe(4);
    expect(h.median).toBe(4);
    expect(h.sd).toBeCloseTo(Math.sqrt(2));
  });
  it("odd count median and ignores out-of-range scores in bins", () => {
    const h = histogram([1, 3, 9], 8);
    expect(h.median).toBe(3);
    expect(h.bins.reduce((a, b) => a + b)).toBe(2);
  });
});

describe("misconceptions", () => {
  const notes = [note({ id: "n1", catId: "a", active: false }), note({ id: "n2", catId: "b" }), note({ id: "n3", catId: "c", sourceText: "raw n2" })];
  const answers = [
    ans({ catId: "a", questionId: "k1a", at: "2026-11-01T10:00:00Z", citedEntryIds: ["n1"] }),
    ans({ catId: "a", questionId: "k1a", at: "2026-11-01T11:00:00Z", correct: true }),
    ans({ catId: "b", questionId: "k1a", at: "2026-11-02T10:00:00Z", citedEntryIds: ["n2"] }),
    ans({ catId: "c", questionId: "k1a", at: "2026-11-02T10:00:00Z", citedEntryIds: ["n3"] }),
    ans({ catId: "c", questionId: "q2", conceptId: "c2", at: "2026-11-03T10:00:00Z", misconceptionId: "pm2" }),
  ];

  it("counts affected, fixed and open per misconception", () => {
    const [pm1, pm2] = misconceptions({ answers, notes, stepOrder: { c1: 1, c2: 2 } });
    expect(pm1).toMatchObject({ misconceptionId: "pm1", affected: 3, fixed: 1, open: 2, conceptId: "c1", questionIds: ["k1a"] });
    expect(pm1.students.find((s) => s.catId === "a")!.fixed).toBe(true);
    expect(pm2).toMatchObject({ misconceptionId: "pm2", affected: 1, open: 1 });
  });

  it("examples come from different students, no duplicate sentences, open first, max 3", () => {
    const [pm1] = misconceptions({ answers, notes, stepOrder: { c1: 1 } });
    expect(pm1.examples.map((e) => e.text)).toEqual(["raw n2", "raw n1"]);
    expect(pm1.examples[0].fixed).toBe(false);
  });

  it("sorts by open, then step order (tie)", () => {
    const rows = [
      ans({ catId: "a", questionId: "q5", conceptId: "c5", at: "2026-11-01T10:00:00Z", misconceptionId: "pm5" }),
      ans({ catId: "a", questionId: "q2", conceptId: "c2", at: "2026-11-01T10:00:00Z", misconceptionId: "pm2" }),
    ];
    expect(misconceptions({ answers: rows, notes: [], stepOrder: { c2: 2, c5: 5 } }).map((m) => m.misconceptionId)).toEqual(["pm2", "pm5"]);
  });

  it("an answer correct earlier but wrong at the latest attempt is open", () => {
    const rows = [
      ans({ catId: "a", questionId: "q1", at: "2026-11-01T10:00:00Z" }),
      ans({ catId: "a", questionId: "q1", at: "2026-11-02T10:00:00Z", correct: true }),
      ans({ catId: "a", questionId: "q1", at: "2026-11-03T10:00:00Z" }),
    ];
    expect(misconceptions({ answers: rows, notes: [], stepOrder: {} })[0].open).toBe(1);
  });

  it("ignores unknown answers and empty input", () => {
    expect(misconceptions({ answers: [], notes: [], stepOrder: {} })).toEqual([]);
    expect(misconceptions({ answers: [ans({ catId: "a", questionId: "q", at: "x", unknown: true, choice: null })], notes: [], stepOrder: {} })).toEqual([]);
  });
});

describe("selfCorrections", () => {
  it("counts crossed-out wrong notes followed by a correct answer to the same question", () => {
    const notes = [note({ id: "n1", catId: "a", active: false }), note({ id: "n2", catId: "a", active: false }), note({ id: "n3", catId: "b" })];
    const answers = [
      ans({ catId: "a", questionId: "k1a", at: "2026-11-01T10:00:00Z", citedEntryIds: ["n1"] }),
      ans({ catId: "a", questionId: "k1a", at: "2026-11-01T11:00:00Z", correct: true }),
      // crossed out but never answered correctly afterwards
      ans({ catId: "a", questionId: "k1b", at: "2026-11-01T10:00:00Z", citedEntryIds: ["n2"] }),
      // still active
      ans({ catId: "b", questionId: "k1a", at: "2026-11-01T10:00:00Z", citedEntryIds: ["n3"] }),
      ans({ catId: "b", questionId: "k1a", at: "2026-11-01T12:00:00Z", correct: true }),
    ];
    const r = selfCorrections({ answers, notes });
    expect(r).toMatchObject({ wrongNotes: 3, corrected: 1 });
    expect(r.share).toBeCloseTo(1 / 3);
    expect(r.perStudent).toEqual({ a: { wrongNotes: 2, corrected: 1 }, b: { wrongNotes: 1, corrected: 0 } });
  });
  it("empty input has share 0", () => {
    expect(selfCorrections({ answers: [], notes: [] })).toMatchObject({ wrongNotes: 0, corrected: 0, share: 0 });
  });
});

describe("coverage", () => {
  it("states, failed checks before the first pass, exam", () => {
    const [row] = coverage(
      [
        {
          catId: "a",
          steps: { c1: "passed", c2: "current" },
          checks: [
            { conceptId: "c1", passed: true, at: "2026-11-01T12:00:00Z" },
            { conceptId: "c1", passed: false, at: "2026-11-01T10:00:00Z" },
            { conceptId: "c1", passed: false, at: "2026-11-02T10:00:00Z" },
            { conceptId: "c2", passed: false, at: "2026-11-03T10:00:00Z" },
          ],
          exam: null,
        },
      ],
      ["c1", "c2", "c3"],
    );
    expect(row.cells).toEqual([
      { conceptId: "c1", state: "passed", failsBeforePass: 1 },
      { conceptId: "c2", state: "current", failsBeforePass: 1 },
      { conceptId: "c3", state: "locked", failsBeforePass: 0 },
    ]);
    expect(row.passed).toBe(1);
  });
  it("empty", () => {
    expect(coverage([], ["c1"])).toEqual([]);
  });
  it("a done step is its own state and counted apart from passed", () => {
    const [row] = coverage(
      [{ catId: "a", steps: { c1: "passed", c2: "done", c3: "current" }, checks: [{ conceptId: "c2", passed: false, at: "2026-11-01T10:00:00Z" }], exam: null }],
      ["c1", "c2", "c3"],
    );
    expect(row.cells[1]).toEqual({ conceptId: "c2", state: "done", failsBeforePass: 1 });
    expect(row).toMatchObject({ passed: 1, done: 1 });
  });
});

describe("gradeDistribution", () => {
  it("counts per grade 1 to 5 and the mean", () => {
    expect(gradeDistribution([1, 2, 2, 3, 5])).toEqual({ counts: [1, 2, 1, 0, 1], n: 5, mean: 2.6 });
    expect(gradeDistribution([])).toEqual({ counts: [0, 0, 0, 0, 0], n: 0, mean: 0 });
    expect(gradeDistribution([0, 6, 2.5]).n).toBe(0);
  });
});

describe("atRisk", () => {
  const now = "2026-11-10T12:00:00Z";
  const base = { finished: false, lastActivity: "2026-11-09T12:00:00Z", now, exam: null, openMisconceptions: 0 };
  it("null when fine", () => expect(atRisk(base)).toBeNull());
  it("4 days without activity, not finished", () => {
    const r = atRisk({ ...base, lastActivity: "2026-11-06T11:00:00Z" })!;
    expect(r).toEqual({ kind: "inactive", days: 4 });
    expect(riskLabel(r)).toBe("4 dni bez aktivity");
    expect(riskLabel({ kind: "inactive", days: 6 })).toBe("6 dní bez aktivity");
  });
  it("finished students are never inactive", () => {
    expect(atRisk({ ...base, finished: true, lastActivity: "2026-11-01T11:00:00Z" })).toBeNull();
  });
  it("exam below 50% (4 of 8 is not below)", () => {
    expect(riskLabel(atRisk({ ...base, exam: { score: 3, total: 8 } })!)).toBe("skúška 3 z 8");
    expect(atRisk({ ...base, exam: { score: 4, total: 8 } })).toBeNull();
  });
  it("3 open misconceptions; inactivity wins over the rest", () => {
    expect(riskLabel(atRisk({ ...base, openMisconceptions: 3 })!)).toBe("3 otvorené chyby");
    expect(atRisk({ ...base, openMisconceptions: 2 })).toBeNull();
    expect(atRisk({ ...base, lastActivity: null, openMisconceptions: 5 })!.kind).toBe("inactive");
  });
});

describe("forTomorrow", () => {
  it("top 3 by open count with a check question and an open example", () => {
    const answers = [
      ...["a", "b", "c"].map((c) => ans({ catId: c, questionId: "k1a", at: "2026-11-01T10:00:00Z", citedEntryIds: [`n${c}`] })),
      ans({ catId: "a", questionId: "q1", kind: "exam", at: "2026-11-02T10:00:00Z", citedEntryIds: ["na"] }),
      ...["a", "b"].map((c) => ans({ catId: c, questionId: "k2a", conceptId: "c2", at: "2026-11-01T10:00:00Z", misconceptionId: "pm2" })),
      ans({ catId: "a", questionId: "k3a", conceptId: "c3", at: "2026-11-01T10:00:00Z", misconceptionId: "pm5" }),
      ans({ catId: "b", questionId: "k4a", conceptId: "c4", at: "2026-11-01T10:00:00Z", misconceptionId: "pm6" }),
    ];
    const notes = ["a", "b", "c"].map((c) => note({ id: `n${c}`, catId: c }));
    const stats = misconceptions({ answers, notes, stepOrder: { c1: 1, c2: 2, c3: 3, c4: 4 } });
    const top = forTomorrow(stats, ["k1a", "k2a", "k3a", "k4a"]);
    expect(top.map((t) => t.misconceptionId)).toEqual(["pm1", "pm2", "pm5"]); // pm5 before pm6: step order tie-break
    expect(top[0]).toMatchObject({ open: 3, questionId: "k1a" });
    expect(top[0].example).toMatch(/^raw n/);
  });
  it("skips fully fixed misconceptions and handles empty input", () => {
    expect(forTomorrow([], [])).toEqual([]);
  });
});

describe("questionStats", () => {
  it("first-try rate per student and most chosen wrong option", () => {
    const rows = [
      ans({ catId: "a", questionId: "k1a", at: "1", choice: "A" }),
      ans({ catId: "a", questionId: "k1a", at: "2", correct: true }),
      ans({ catId: "b", questionId: "k1a", at: "1", correct: true }),
      ans({ catId: "c", questionId: "k1a", at: "1", choice: "D", misconceptionId: "pm1" }),
      ans({ catId: "d", questionId: "k1a", at: "1", choice: "D", misconceptionId: "pm1" }),
      ans({ catId: "e", questionId: "k1a", at: "1", choice: null, unknown: true, misconceptionId: null }),
    ];
    const [s] = questionStats(rows);
    expect(s).toMatchObject({ questionId: "k1a", students: 5, firstTryCorrect: 1, topWrong: { choice: "D", misconceptionId: "pm1", count: 2 } });
    expect(s.firstTryRate).toBeCloseTo(0.2);
  });
  it("a tie between wrong options picks the first letter; no wrong answers gives null", () => {
    const rows = [ans({ catId: "a", questionId: "q", at: "1", choice: "C" }), ans({ catId: "b", questionId: "q", at: "1", choice: "A" })];
    expect(questionStats(rows)[0].topWrong!.choice).toBe("A");
    expect(questionStats([ans({ catId: "a", questionId: "q", at: "1", correct: true })])[0].topWrong).toBeNull();
    expect(questionStats([])).toEqual([]);
  });
});

describe("activity", () => {
  it("counts per day over the window, oldest first; ignores days outside", () => {
    expect(activity(["2026-11-10", "2026-11-10", "2026-11-08", "2026-11-01"], 3, "2026-11-10")).toEqual([
      { day: "2026-11-08", count: 1 },
      { day: "2026-11-09", count: 0 },
      { day: "2026-11-10", count: 2 },
    ]);
    expect(activity([], 2, "2026-03-01")).toEqual([{ day: "2026-02-28", count: 0 }, { day: "2026-03-01", count: 0 }]);
  });
});
