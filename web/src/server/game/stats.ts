/** Class statistics for the teacher app (TASK8). Pure functions, no I/O, no LLM. */

// ---- histogram ----

export interface Histogram {
  /** bins[k] = number of scores equal to k, for k = 0..max. */
  bins: number[];
  mean: number;
  median: number;
  /** Population standard deviation. */
  sd: number;
  n: number;
}

export function histogram(scores: number[], max: number): Histogram {
  const bins = Array.from({ length: max + 1 }, () => 0);
  for (const s of scores) if (s >= 0 && s <= max) bins[Math.round(s)]++;
  const n = scores.length;
  if (n === 0) return { bins, mean: 0, median: 0, sd: 0, n };
  const mean = scores.reduce((a, b) => a + b, 0) / n;
  const sorted = scores.slice().sort((a, b) => a - b);
  const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const sd = Math.sqrt(scores.reduce((a, s) => a + (s - mean) ** 2, 0) / n);
  return { bins, mean, median, sd, n };
}

// ---- input rows ----

/** One answer of a check or exam. `at` is an ISO time; rows of one check share it, `position` orders them. */
export interface AnswerRow {
  catId: string;
  checkId: string;
  kind: "step" | "exam";
  questionId: string;
  /** The step (concept) the question belongs to. */
  conceptId: string;
  choice: string | null;
  correct: boolean;
  unknown: boolean;
  misconceptionId: string | null;
  citedEntryIds: string[];
  at: string;
  position?: number;
}

/** A note with its raw source message. */
export interface NoteRow {
  id: string;
  catId: string;
  conceptId: string;
  slotId: string | null;
  text: string;
  sourceText: string;
  active: boolean;
  at: string;
}

const byTime = (a: AnswerRow, b: AnswerRow) => a.at.localeCompare(b.at) || (a.position ?? 0) - (b.position ?? 0);

/** Answers grouped by student and question, oldest first. */
function attempts(answers: AnswerRow[]): Map<string, AnswerRow[]> {
  const m = new Map<string, AnswerRow[]>();
  for (const a of answers.slice().sort(byTime)) {
    const k = `${a.catId}\u0000${a.questionId}`;
    m.set(k, [...(m.get(k) ?? []), a]);
  }
  return m;
}

// ---- misconceptions ----

export interface MisconceptionExample {
  catId: string;
  text: string;
  at: string;
  fixed: boolean;
}

export interface MisconceptionStudent {
  catId: string;
  fixed: boolean;
  /** Raw messages behind the notes cited by this student's wrong answers. */
  sentences: { text: string; at: string }[];
}

export interface MisconceptionStat {
  misconceptionId: string;
  affected: number;
  fixed: number;
  open: number;
  /** The step of the earliest-ordered question that exposed it. */
  conceptId: string;
  stepOrder: number;
  questionIds: string[];
  /** How often each option was chosen for it, per question. */
  choices: { questionId: string; choice: string; count: number }[];
  /** Up to 3 raw messages from different students. */
  examples: MisconceptionExample[];
  students: MisconceptionStudent[];
}

export interface MisconceptionInput {
  answers: AnswerRow[];
  notes: NoteRow[];
  stepOrder: Record<string, number>;
}

/**
 * Per misconception: the students whose cat answered with it. A student has it fixed when every question
 * that exposed it was answered correctly at a later attempt; open when the latest attempt is still wrong.
 * Sorted by open (most first), then by step order, then by affected.
 */
export function misconceptions(input: MisconceptionInput): MisconceptionStat[] {
  const notes = new Map(input.notes.map((n) => [n.id, n]));
  const att = attempts(input.answers);
  const order = (c: string) => input.stepOrder[c] ?? Number.MAX_SAFE_INTEGER;

  const byMis = new Map<string, AnswerRow[]>();
  for (const a of input.answers) {
    if (a.correct || a.unknown || !a.misconceptionId) continue;
    byMis.set(a.misconceptionId, [...(byMis.get(a.misconceptionId) ?? []), a]);
  }

  const out: MisconceptionStat[] = [];
  for (const [misconceptionId, wrong] of byMis) {
    const students: MisconceptionStudent[] = [];
    for (const catId of [...new Set(wrong.map((a) => a.catId))]) {
      const mine = wrong.filter((a) => a.catId === catId).sort(byTime);
      const fixed = [...new Set(mine.map((a) => a.questionId))].every((q) => {
        const tries = att.get(`${catId}\u0000${q}`) ?? [];
        return tries.length > 0 && tries[tries.length - 1].correct;
      });
      const sentences: { text: string; at: string }[] = [];
      for (const a of mine) {
        for (const id of a.citedEntryIds) {
          const n = notes.get(id);
          if (n && !sentences.some((s) => s.text === n.sourceText)) sentences.push({ text: n.sourceText, at: n.at });
        }
      }
      students.push({ catId, fixed, sentences });
    }
    const questionIds = [...new Set(wrong.map((a) => a.questionId))];
    const concepts = [...new Set(wrong.map((a) => a.conceptId))].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
    const choiceCounts = new Map<string, { questionId: string; choice: string; count: number }>();
    for (const a of wrong) {
      if (!a.choice) continue;
      const k = `${a.questionId}\u0000${a.choice}`;
      const c = choiceCounts.get(k) ?? { questionId: a.questionId, choice: a.choice, count: 0 };
      c.count++;
      choiceCounts.set(k, c);
    }
    const examples: MisconceptionExample[] = [];
    // Open students first: their sentences are what the teacher still has to deal with.
    for (const s of students.slice().sort((a, b) => Number(a.fixed) - Number(b.fixed))) {
      if (examples.length >= 3) break;
      const first = s.sentences.find((x) => !examples.some((e) => e.text === x.text));
      if (first) examples.push({ catId: s.catId, text: first.text, at: first.at, fixed: s.fixed });
    }
    const fixed = students.filter((s) => s.fixed).length;
    out.push({
      misconceptionId,
      affected: students.length,
      fixed,
      open: students.length - fixed,
      conceptId: concepts[0],
      stepOrder: order(concepts[0]),
      questionIds,
      choices: [...choiceCounts.values()].sort((a, b) => b.count - a.count || a.questionId.localeCompare(b.questionId)),
      examples,
      students,
    });
  }
  return out.sort((a, b) => b.open - a.open || a.stepOrder - b.stepOrder || b.affected - a.affected || a.misconceptionId.localeCompare(b.misconceptionId));
}

// ---- self-corrections ----

export interface SelfCorrections {
  /** Wrong notes: notes cited by a wrong answer. */
  wrongNotes: number;
  corrected: number;
  share: number;
  perStudent: Record<string, { wrongNotes: number; corrected: number }>;
  /** The corrected notes with the question and the time of the correct answer. */
  items: { catId: string; noteId: string; questionId: string; wrongAt: string; correctAt: string }[];
}

/**
 * A self-correction: a wrong note (cited by a wrong answer) that was crossed out by reteaching,
 * followed by a correct answer to the same question.
 */
export function selfCorrections(input: { answers: AnswerRow[]; notes: NoteRow[] }): SelfCorrections {
  const notes = new Map(input.notes.map((n) => [n.id, n]));
  const att = attempts(input.answers);
  const wrongNotes = new Map<string, AnswerRow>(); // note id -> first wrong answer citing it
  for (const a of input.answers.slice().sort(byTime)) {
    if (a.correct || a.unknown) continue;
    for (const id of a.citedEntryIds) if (notes.has(id) && !wrongNotes.has(id)) wrongNotes.set(id, a);
  }
  const perStudent: SelfCorrections["perStudent"] = {};
  const items: SelfCorrections["items"] = [];
  for (const [noteId, a] of wrongNotes) {
    const p = (perStudent[a.catId] ??= { wrongNotes: 0, corrected: 0 });
    p.wrongNotes++;
    if (notes.get(noteId)!.active) continue;
    const later = (att.get(`${a.catId}\u0000${a.questionId}`) ?? []).find((x) => x.correct && byTime(x, a) > 0);
    if (!later) continue;
    p.corrected++;
    items.push({ catId: a.catId, noteId, questionId: a.questionId, wrongAt: a.at, correctAt: later.at });
  }
  const total = wrongNotes.size;
  return { wrongNotes: total, corrected: items.length, share: total === 0 ? 0 : items.length / total, perStudent, items };
}

// ---- coverage ----

export type CellState = "passed" | "done" | "current" | "locked";

export interface CoverageStudent {
  catId: string;
  steps: Record<string, CellState>;
  /** Step checks, any order. */
  checks: { conceptId: string; passed: boolean; at: string }[];
  exam: { score: number; total: number } | null;
}

export interface CoverageRow {
  catId: string;
  cells: { conceptId: string; state: CellState; failsBeforePass: number }[];
  passed: number;
  /** Steps checked with errors and not passed later. */
  done: number;
  exam: { score: number; total: number } | null;
}

/** Per student and step: the state and the failed checks before the first pass (or so far); plus the exam score. */
export function coverage(students: CoverageStudent[], steps: string[]): CoverageRow[] {
  return students.map((s) => {
    const cells = steps.map((conceptId) => {
      const checks = s.checks.filter((c) => c.conceptId === conceptId).sort((a, b) => a.at.localeCompare(b.at));
      const firstPass = checks.findIndex((c) => c.passed);
      const failsBeforePass = (firstPass === -1 ? checks : checks.slice(0, firstPass)).filter((c) => !c.passed).length;
      return { conceptId, state: s.steps[conceptId] ?? "locked", failsBeforePass };
    });
    return {
      catId: s.catId,
      cells,
      passed: cells.filter((c) => c.state === "passed").length,
      done: cells.filter((c) => c.state === "done").length,
      exam: s.exam,
    };
  });
}

// ---- difficulty (TASK11 part 2) ----

/** Per student: the share of correct answers over the first attempt at each step check (retakes do not count). */
export function firstTryScores(answers: AnswerRow[]): { catId: string; score: number }[] {
  const first = new Map<string, { checkId: string; at: string }>();
  for (const a of answers) {
    if (a.kind !== "step") continue;
    const k = `${a.catId}\u0000${a.conceptId}`;
    const f = first.get(k);
    if (!f || a.at < f.at) first.set(k, { checkId: a.checkId, at: a.at });
  }
  const firstIds = new Set([...first.values()].map((f) => f.checkId));
  const per = new Map<string, { ok: number; n: number }>();
  for (const a of answers) {
    if (!firstIds.has(a.checkId)) continue;
    const p = per.get(a.catId) ?? { ok: 0, n: 0 };
    p.n++;
    if (a.correct) p.ok++;
    per.set(a.catId, p);
  }
  return [...per].map(([catId, p]) => ({ catId, score: p.n === 0 ? 0 : p.ok / p.n }));
}

/** Per question: p = the share of students who got it right on their first try. */
export function itemDifficulty(answers: AnswerRow[]): { questionId: string; p: number; students: number }[] {
  return questionStats(answers).map((q) => ({ questionId: q.questionId, p: q.firstTryRate, students: q.students }));
}

export type DifficultyVerdict = "ok" | "tooEasy" | "tooHard";

/** scores 0..1 per student. tooEasy: mean 90 %+ or 70 %+ of students all correct; tooHard: mean under 40 %. */
export function difficultyVerdict(scores: number[], _items: unknown[] = []): DifficultyVerdict {
  void _items;
  if (scores.length === 0) return "ok";
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const perfect = scores.filter((s) => s >= 1).length / scores.length;
  if (mean >= 0.9 || perfect >= 0.7) return "tooEasy";
  if (mean < 0.4) return "tooHard";
  return "ok";
}

// ---- grades ----

export interface GradeDistribution {
  /** counts[0] is grade 1, counts[4] is grade 5. */
  counts: number[];
  n: number;
  mean: number;
}

/** Students per grade 1 to 5 (each student's best grade) and the mean grade. */
export function gradeDistribution(grades: number[]): GradeDistribution {
  const counts = [0, 0, 0, 0, 0];
  for (const g of grades) if (Number.isInteger(g) && g >= 1 && g <= 5) counts[g - 1]++;
  const n = counts.reduce((a, b) => a + b, 0);
  const mean = n === 0 ? 0 : counts.reduce((a, c, i) => a + c * (i + 1), 0) / n;
  return { counts, n, mean };
}

// ---- at risk ----

export interface RiskInput {
  finished: boolean;
  /** ISO time of the latest message or check, null when the student never did anything. */
  lastActivity: string | null;
  now: string;
  exam: { score: number; total: number } | null;
  openMisconceptions: number;
}

export type RiskReason = { kind: "inactive"; days: number } | { kind: "exam"; score: number; total: number } | { kind: "open"; count: number };

const DAY_MS = 86_400_000;

/** Calendar days between two times (local days): yesterday 23:00 to today 07:00 is 1. */
export function calendarDaysBetween(fromIso: string, toIso: string): number {
  const a = new Date(fromIso);
  const b = new Date(toIso);
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

/** Why a student needs help, or null. Inactivity first, then a weak exam, then open misconceptions. */
export function atRisk(s: RiskInput): RiskReason | null {
  if (!s.finished) {
    const days = s.lastActivity ? calendarDaysBetween(s.lastActivity, s.now) : Number.POSITIVE_INFINITY;
    if (days >= 4) return { kind: "inactive", days: Number.isFinite(days) ? days : 4 };
  }
  if (s.exam && s.exam.score * 2 < s.exam.total) return { kind: "exam", score: s.exam.score, total: s.exam.total };
  if (s.openMisconceptions >= 3) return { kind: "open", count: s.openMisconceptions };
  return null;
}

/** Slovak label of a risk reason: "4 dni bez aktivity", "skúška 3 z 8", "3 otvorené chyby". */
export function riskLabel(r: RiskReason): string {
  switch (r.kind) {
    case "inactive":
      return `${r.days} ${r.days >= 5 ? "dní" : "dni"} bez aktivity`;
    case "exam":
      return `skúška ${r.score} z ${r.total}`;
    case "open":
      return `${r.count} ${r.count >= 5 ? "otvorených chýb" : "otvorené chyby"}`;
  }
}

// ---- for tomorrow ----

export interface ForTomorrowItem {
  misconceptionId: string;
  open: number;
  example: string | null;
  /** The question to open the next lesson with: the check question that exposed it, else the exam question. */
  questionId: string;
}

/** Top 3 misconceptions by open count (ties: affected, then step order), each with its opening question. */
export function forTomorrow(stats: MisconceptionStat[], checkQuestionIds: string[]): ForTomorrowItem[] {
  const checks = new Set(checkQuestionIds);
  return stats
    .filter((m) => m.open > 0)
    .sort((a, b) => b.open - a.open || b.affected - a.affected || a.stepOrder - b.stepOrder || a.misconceptionId.localeCompare(b.misconceptionId))
    .slice(0, 3)
    .map((m) => {
      const byCount = m.questionIds
        .map((q) => ({ q, n: m.choices.filter((c) => c.questionId === q).reduce((s, c) => s + c.count, 0) }))
        .sort((a, b) => Number(checks.has(b.q)) - Number(checks.has(a.q)) || b.n - a.n || a.q.localeCompare(b.q));
      const open = m.examples.find((e) => !e.fixed) ?? m.examples[0];
      return { misconceptionId: m.misconceptionId, open: m.open, example: open?.text ?? null, questionId: byCount[0].q };
    });
}

// ---- questions ----

export interface QuestionStat {
  questionId: string;
  /** Students who answered it at least once. */
  students: number;
  firstTryCorrect: number;
  firstTryRate: number;
  topWrong: { choice: string; misconceptionId: string | null; count: number } | null;
}

/** Per question: the share of students right on the first try, and the most chosen wrong option (all attempts). */
export function questionStats(answers: AnswerRow[]): QuestionStat[] {
  const att = attempts(answers);
  const byQ = new Map<string, { students: number; first: number; wrong: Map<string, { misconceptionId: string | null; count: number }> }>();
  for (const tries of att.values()) {
    const q = tries[0].questionId;
    const s = byQ.get(q) ?? { students: 0, first: 0, wrong: new Map() };
    s.students++;
    if (tries[0].correct) s.first++;
    for (const t of tries) {
      if (t.correct || !t.choice) continue;
      const w = s.wrong.get(t.choice) ?? { misconceptionId: t.misconceptionId, count: 0 };
      w.count++;
      s.wrong.set(t.choice, w);
    }
    byQ.set(q, s);
  }
  return [...byQ.entries()]
    .map(([questionId, s]) => {
      const top = [...s.wrong.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))[0];
      return {
        questionId,
        students: s.students,
        firstTryCorrect: s.first,
        firstTryRate: s.students === 0 ? 0 : s.first / s.students,
        topWrong: top ? { choice: top[0], misconceptionId: top[1].misconceptionId, count: top[1].count } : null,
      };
    })
    .sort((a, b) => a.questionId.localeCompare(b.questionId));
}

// ---- activity ----

function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Passed steps per day for the `days` days ending `today` (days are "YYYY-MM-DD"), oldest first. */
export function activity(events: string[], days: number, today: string): { day: string; count: number }[] {
  const out = Array.from({ length: days }, (_, i) => ({ day: addDays(today, i - days + 1), count: 0 }));
  const idx = new Map(out.map((d, i) => [d.day, i]));
  for (const e of events) {
    const i = idx.get(e);
    if (i !== undefined) out[i].count++;
  }
  return out;
}
