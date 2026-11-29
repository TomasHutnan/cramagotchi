/**
 * Demo class seed (TASK8 part 1). No LLM calls, deterministic (seeded random, seed 42), idempotent.
 * It writes rows exactly like the app does: messages, notes with slot_id and source_message_id, step_progress,
 * slot_progress, checks and their answers with cited entry ids and misconception ids.
 * Only the simulated students are random; ids are random UUIDs (they do not change any number).
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { questionsFor, slotsFor } from "../content/levels";
import { getDemoTopic, getSteps, localize, type Level, type Question, type StepConcept, type Topic } from "../content/topics";
import type { Db } from "../db";
import { DEMO_CLASS_ID } from "../db/repo";
import { getEnv } from "../env";
import { gradeFor } from "../game/grade";
import { histogram } from "../game/stats";

export const DEMO_CLASS = { id: DEMO_CLASS_ID, name: "8.B", subject: "Biológia" } as const;
export const CLASS_8A = { id: "8a", name: "8.A", subject: "Biológia" } as const;
/** Lea (exam-ready, for jurors who try the exam and the diploma) keeps a fixed id, so the switch link stays the same after a re-seed. */
export const LEA_ID = "00000000-0000-4000-8000-000000000025";
/** Reteach after a failed step check with this probability; otherwise the step stays done and the student moves on. */
const RETEACH = 0.8;
const LEVEL: Level = "older";
const STUDENTS = 24;
const FINISHERS = 17; // about 70% of 24
const CAT_NAMES = [
  "Luna", "Čierna", "Tiger", "Bodka", "Murko", "Žofka", "Garfield", "Lízka", "Ninja", "Uhlík", "Pazúrik", "Kitty",
  "Snehulienka", "Mňau", "Bublina", "Tlapka", "Felix", "Kakao", "Oreo", "Šedko", "Minca", "Pusinka", "Cica", "Batman",
];

// ---- random ----

/** mulberry32: small, fast, deterministic. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rng: () => number, mean: number, sd: number): number {
  const u = Math.max(rng(), 1e-12);
  const v = rng();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const int = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = <T>(rng: () => number, xs: T[]): T => xs[Math.floor(rng() * xs.length)];

function shuffle<T>(rng: () => number, xs: T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- content for notes ----

interface WrongText {
  text: string;
  option: string;
  misconception: string;
}

interface SlotTexts {
  correct: string;
  wrong: WrongText[];
}

interface DebugAnswers {
  slots: Record<string, { correct: string; wrong: string }>;
}
interface LeakCases {
  cases: { questionId: string; option: string; misconception: string; slot: string; note: string }[];
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

/** The check question of one slot at a level (one per slot; TASK5). */
export function checkQuestionOf(topic: Topic, slotId: string, level: Level): Question | undefined {
  return (topic.checks?.questions ?? []).find((q) => q.slots?.includes(slotId) && (!q.levels || q.levels.includes(level)));
}

function slotTexts(topic: Topic, level: Level): Map<string, SlotTexts> {
  const contentRoot = path.resolve(getEnv().contentDir, "..");
  const debug = readJson<DebugAnswers>(path.join(contentRoot, "debug-answers.json"));
  const leak = readJson<LeakCases>(path.join(contentRoot, "evals", "leak-cases.json"));
  const out = new Map<string, SlotTexts>();
  for (const step of getSteps(topic)) {
    for (const slot of slotsFor(step, level)) {
      const q = checkQuestionOf(topic, slot.id, level);
      const d = debug.slots[slot.id];
      if (!q || !d) throw new Error(`seed: slot ${slot.id} has no check question or debug answer`);
      const firstWrong = q.options.find((o) => o.misconception !== null)!;
      const wrong: WrongText[] = [{ text: d.wrong, option: firstWrong.id, misconception: firstWrong.misconception! }];
      for (const c of leak.cases.filter((c) => c.questionId === q.id)) wrong.push({ text: c.note, option: c.option, misconception: c.misconception });
      out.set(slot.id, { correct: d.correct, wrong });
    }
  }
  return out;
}

// ---- writer: plain SQL in the same shape as the app ----

interface NoteState {
  id: string;
  text: string;
  slotId: string;
  conceptId: string;
  correct: boolean;
  misconception: string | null;
  option: string | null;
  active: boolean;
}

class Writer {
  private msgSeq: number;
  private entrySeq: number;
  private clock = 0;
  notes: NoteState[] = [];

  constructor(
    private db: Db,
    private catId: string,
    private now: number,
    private rng: () => number,
  ) {
    this.msgSeq = (db.prepare("SELECT COALESCE(MAX(seq), 0) AS n FROM messages").get() as { n: number }).n;
    this.entrySeq = (db.prepare("SELECT COALESCE(MAX(seq), 0) AS n FROM notebook_entries").get() as { n: number }).n;
  }

  /** Moves the clock to an afternoon session on the local day `daysAgo` (today: earlier than now), or a few minutes on. */
  day(daysAgo: number): void {
    const midnight = new Date(this.now);
    midnight.setHours(0, 0, 0, 0);
    midnight.setDate(midnight.getDate() - daysAgo);
    let start = midnight.getTime() + 14 * 3_600_000 + Math.floor(this.rng() * 90) * 60_000;
    if (daysAgo === 0) start = Math.min(start, Math.max(midnight.getTime(), this.now - 150 * 60_000));
    this.clock = Math.max(this.clock + 60_000, start);
  }

  tick(): string {
    this.clock += (1 + Math.floor(this.rng() * 3)) * 60_000;
    return new Date(this.clock).toISOString();
  }

  message(conceptId: string, role: "student" | "cat", text: string, slotId: string | null, kind: string | null): string {
    const id = randomUUID();
    this.db
      .prepare("INSERT INTO messages (id, cat_id, concept_id, role, text, slot_id, kind, created_at, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, this.catId, conceptId, role, text, slotId, kind, this.tick(), ++this.msgSeq);
    return id;
  }

  /** One taught answer: the cat's question, the student's message, the note under that slot. */
  teach(step: StepConcept, slotId: string, ask: string, text: string, w: Omit<NoteState, "id" | "text" | "slotId" | "conceptId" | "active">): NoteState {
    this.message(step.id, "cat", ask, slotId, null);
    const msgId = this.message(step.id, "student", text, slotId, "claim");
    const id = randomUUID();
    this.db
      .prepare(
        "INSERT INTO notebook_entries (id, cat_id, concept_id, slot_id, text, source_message_id, active, created_at, seq) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)",
      )
      .run(id, this.catId, step.id, slotId, text, msgId, this.tick(), ++this.entrySeq);
    this.db.prepare("UPDATE slot_progress SET status = 'answered' WHERE cat_id = ? AND concept_id = ? AND slot_id = ?").run(this.catId, step.id, slotId);
    const note: NoteState = { id, text, slotId, conceptId: step.id, active: true, ...w };
    this.notes.push(note);
    return note;
  }

  catLine(conceptId: string, text: string, kind: string | null = null): void {
    this.message(conceptId, "cat", text, null, kind);
  }

  /** Step checks pass when all answers are correct; exams store the grade from gradeFor and pass with a grade better than 5. */
  check(kind: "step" | "exam", conceptId: string | null, answers: SeedAnswer[]): { id: string; passed: boolean; createdAt: string } {
    const id = randomUUID();
    const score = answers.filter((a) => a.correct).length;
    const grade = kind === "exam" ? gradeFor(score, answers.length).value : null;
    const passed = grade !== null ? grade < 5 : score === answers.length;
    const createdAt = this.tick();
    this.db
      .prepare("INSERT INTO checks (id, cat_id, kind, concept_id, grade, score, total, passed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, this.catId, kind, conceptId, grade, score, answers.length, passed ? 1 : 0, createdAt);
    const ins = this.db.prepare(
      "INSERT INTO check_answers (check_id, position, question_id, choice, unknown, correct, misconception_id, cited_entry_ids, line) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)",
    );
    answers.forEach((a, i) => ins.run(id, i, a.questionId, a.choice, a.correct ? 1 : 0, a.misconceptionId, JSON.stringify(a.cited), a.line));
    return { id, passed, createdAt };
  }

  crossOut(ids: string[]): void {
    const stmt = this.db.prepare("UPDATE notebook_entries SET active = 0 WHERE cat_id = ? AND id = ?");
    for (const id of ids) {
      stmt.run(this.catId, id);
      const n = this.notes.find((x) => x.id === id);
      if (n) n.active = false;
    }
    this.db
      .prepare("UPDATE slot_progress SET status = 'open' WHERE cat_id = ? AND status = 'answered' AND slot_id NOT IN (SELECT slot_id FROM notebook_entries WHERE cat_id = ? AND active = 1 AND slot_id IS NOT NULL)")
      .run(this.catId, this.catId);
  }

  openStep(step: StepConcept, slotIds: string[]): void {
    const stmt = this.db.prepare("INSERT OR IGNORE INTO slot_progress (cat_id, concept_id, slot_id, position) VALUES (?, ?, ?, ?)");
    slotIds.forEach((s, i) => stmt.run(this.catId, step.id, s, i));
    this.db.prepare("UPDATE step_progress SET status = 'current' WHERE cat_id = ? AND concept_id = ? AND status = 'locked'").run(this.catId, step.id);
  }

  passStep(step: StepConcept, at: string): void {
    this.db
      .prepare("UPDATE step_progress SET status = 'passed', passed_at = COALESCE(passed_at, ?) WHERE cat_id = ? AND concept_id = ?")
      .run(at, this.catId, step.id);
  }

  /** Checked with errors and not retaught: the step stays done, the next one opens anyway. */
  doneStep(step: StepConcept): void {
    this.db.prepare("UPDATE step_progress SET status = 'done' WHERE cat_id = ? AND concept_id = ?").run(this.catId, step.id);
  }
}

interface SeedAnswer {
  questionId: string;
  choice: string;
  correct: boolean;
  misconceptionId: string | null;
  cited: string[];
  line: string;
}

const lineCorrect = () => "Hm. Toto som vedela.";
const lineWrong = (note: string) => `Toto mám od teba: „${note}“. Tak som tomu verila.`;

/** A step check: one question per slot, answered from that slot's active notes only. */
function stepAnswers(topic: Topic, step: StepConcept, notes: NoteState[]): SeedAnswer[] {
  return slotsFor(step, LEVEL).map((slot) => {
    const q = checkQuestionOf(topic, slot.id, LEVEL)!;
    const active = notes.filter((n) => n.active && n.slotId === slot.id);
    const wrong = active.find((n) => !n.correct);
    if (wrong) {
      return { questionId: q.id, choice: wrong.option!, correct: false, misconceptionId: wrong.misconception, cited: [wrong.id], line: "" };
    }
    return { questionId: q.id, choice: q.answer, correct: true, misconceptionId: null, cited: active.map((n) => n.id), line: lineCorrect() };
  });
}

// ---- schedule ----

/**
 * Days (days ago) for `passes` passed checks so that the streak is exactly `streak` days ending `lastDay` days ago.
 * Returns the day of each step pass in order, plus extra review days when the streak is longer than the passes.
 */
function scheduleDays(rng: () => number, passes: number, streak: number, lastDay: number): { passDays: number[]; reviewDays: number[] } {
  const streakDays = Array.from({ length: streak }, (_, i) => lastDay + streak - 1 - i); // oldest first
  const inStreak = Math.min(passes, streak);
  const before = passes - inStreak;
  const earliest = lastDay + streak + 1; // one free day breaks the streak
  const earlier = Array.from({ length: before }, () => int(rng, earliest, Math.max(earliest, 13))).sort((a, b) => b - a);
  // Step passes take the oldest streak days; the newer streak days get review re-checks of passed steps.
  const passDays = [...earlier, ...streakDays.slice(0, inStreak)];
  if (passes > 0 && streak === 0) {
    // No streak: the last pass is on lastDay at the earliest (lastDay >= 2 gives streak 0).
    passDays[passDays.length - 1] = Math.min(passDays[passDays.length - 1], lastDay);
  }
  const reviewDays = streakDays.slice(inStreak);
  return { passDays: passDays.sort((a, b) => b - a), reviewDays };
}

// ---- students ----

interface StudentPlan {
  label: string;
  name: string;
  skill: number;
  finishes: boolean;
  stopAt: number; // index of the step where a non-finisher stopped studying (mid-step)
  classId?: string;
}

function seedStudent(db: Db, topic: Topic, texts: Map<string, SlotTexts>, rng: () => number, now: number, p: StudentPlan): number | null {
  const catId = randomUUID();
  const steps = getSteps(topic);
  // Students who stop have stopped studying: no activity in the last 4 to 9 days.
  const lastDay = p.finishes ? int(rng, 0, 2) : int(rng, 4, 9);
  const passes = p.finishes ? steps.length : p.stopAt;
  const streak = lastDay <= 1 ? (passes === 0 ? 0 : int(rng, 1, 9)) : 0;
  const { passDays, reviewDays } = scheduleDays(rng, passes, streak, lastDay);
  const createdAt = new Date(now - ((passDays[0] ?? lastDay) + 1) * 86_400_000).toISOString();

  db.prepare(
    "INSERT INTO cats (id, name, level, created_at, class_id, seeded, student_label, leaderboard_opt_in) VALUES (?, ?, ?, ?, ?, 1, ?, 1)",
  ).run(catId, p.name, LEVEL, createdAt, p.classId ?? DEMO_CLASS.id, p.label);
  const prog = db.prepare("INSERT INTO step_progress (cat_id, concept_id, status) VALUES (?, ?, 'locked')");
  for (const s of steps) prog.run(catId, s.id);

  const w = new Writer(db, catId, now, rng);
  const lines = readJson<{ ready: { sk: string }[] }>(path.resolve(getEnv().contentDir, "..", "cat-lines.json"));

  const passedSteps: number[] = [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const slots = slotsFor(step, LEVEL);
    w.day(i < passes ? passDays[i] : lastDay);
    w.openStep(step, slots.map((s) => s.id));
    const stopsHere = !p.finishes && i === p.stopAt;

    // Teach: one message per slot; the first note is correct with p = skill.
    // A student who stopped studying stops mid-step: some slots taught, the rest open, no check.
    const picks = slots.map((slot) => (rng() < p.skill ? null : pick(rng, texts.get(slot.id)!.wrong)));
    const taught = stopsHere ? int(rng, 1, Math.max(1, slots.length - 1)) : slots.length;
    for (let k = 0; k < taught; k++) {
      const wt = picks[k];
      w.teach(step, slots[k].id, localize(slots[k].ask), wt ? wt.text : texts.get(slots[k].id)!.correct, {
        correct: wt === null, misconception: wt?.misconception ?? null, option: wt?.option ?? null,
      });
    }
    if (stopsHere) break;
    w.catLine(step.id, lines.ready[0].sk);

    let check = w.check("step", step.id, fillLines(stepAnswers(topic, step, w.notes), w.notes));
    if (!check.passed && rng() < RETEACH) {
      // Reteach: "Nauč ma to znova" crosses out the cited wrong notes, the student teaches the slot again.
      const wrongIds = w.notes.filter((n) => n.active && !n.correct && n.conceptId === step.id).map((n) => n.id);
      w.crossOut(wrongIds);
      for (const slot of slots) {
        if (w.notes.some((n) => n.active && n.slotId === slot.id)) continue;
        w.teach(step, slot.id, localize(slot.ask), texts.get(slot.id)!.correct, { correct: true, misconception: null, option: null });
      }
      w.catLine(step.id, lines.ready[0].sk);
      check = w.check("step", step.id, fillLines(stepAnswers(topic, step, w.notes), w.notes));
    }
    if (check.passed) {
      w.passStep(step, check.createdAt);
      passedSteps.push(i);
    } else {
      w.doneStep(step);
    }
    if (i === passes - 1) review(reviewDays);
  }
  if (passes === 0) review(reviewDays);

  // Review re-checks of passed steps keep the streak going on days without a new step (in time order).
  function review(days: number[]): void {
    if (passedSteps.length === 0) return;
    for (const d of days) {
      const step = steps[pick(rng, passedSteps)];
      w.day(d);
      w.check("step", step.id, fillLines(stepAnswers(topic, step, w.notes), w.notes));
    }
  }

  if (!p.finishes) return null;

  // Later revisits: some students add a second, wrong explanation to a passed step.
  // The step check never saw it; the final exam does.
  w.day(lastDay);
  const late = (1 - p.skill) * 0.35;
  for (const step of steps) {
    for (const slot of slotsFor(step, LEVEL)) {
      if (rng() >= late) continue;
      const wt = pick(rng, texts.get(slot.id)!.wrong);
      w.teach(step, slot.id, localize(slot.ask), wt.text, { correct: false, misconception: wt.misconception, option: wt.option });
    }
  }

  // Final exam: correct when every active note in its slots is correct, then each result flips with p = 0.1.
  const exam = questionsFor(topic, LEVEL).map((q): SeedAnswer => {
    const active = w.notes.filter((n) => n.active && q.slots!.includes(n.slotId));
    const wrong = active.find((n) => !n.correct);
    let a: SeedAnswer;
    if (wrong) {
      const opt = q.options.find((o) => o.misconception === wrong.misconception) ?? q.options.find((o) => o.misconception !== null)!;
      a = { questionId: q.id, choice: opt.id, correct: false, misconceptionId: opt.misconception, cited: [wrong.id], line: "" };
    } else {
      a = { questionId: q.id, choice: q.answer, correct: true, misconceptionId: null, cited: active.map((n) => n.id), line: "" };
    }
    if (rng() < 0.1) {
      if (a.correct) {
        const plain = q.options.filter((o) => o.id !== q.answer && o.misconception === null);
        const opt = plain.length > 0 ? pick(rng, plain) : q.options.find((o) => o.id !== q.answer)!;
        a = { ...a, choice: opt.id, correct: false, misconceptionId: opt.misconception };
      } else {
        a = { ...a, choice: q.answer, correct: true, misconceptionId: null };
      }
    }
    return a;
  });
  const filled = fillLines(exam, w.notes);
  w.check("exam", null, filled);
  return filled.filter((a) => a.correct).length;
}

function fillLines(answers: SeedAnswer[], notes: NoteState[]): SeedAnswer[] {
  return answers.map((a) => {
    if (a.line) return a;
    if (a.correct) return { ...a, line: lineCorrect() };
    const cited = notes.find((n) => n.id === a.cited[0]);
    return { ...a, line: cited ? lineWrong(cited.text) : "Hm. Toto som si tipla." };
  });
}

/** Lea: every step passed with correct notes, a 5-day streak, no exam yet. Not in any class, so the teacher app never shows her. */
function seedLea(db: Db, topic: Topic, texts: Map<string, SlotTexts>, rng: () => number, now: number): void {
  const steps = getSteps(topic);
  db.prepare(
    "INSERT INTO cats (id, name, level, created_at, class_id, seeded, student_label, leaderboard_opt_in) VALUES (?, 'Lea', ?, ?, NULL, 1, NULL, 0)",
  ).run(LEA_ID, LEVEL, new Date(now - 6 * 86_400_000).toISOString());
  const prog = db.prepare("INSERT INTO step_progress (cat_id, concept_id, status) VALUES (?, ?, 'locked')");
  for (const s of steps) prog.run(LEA_ID, s.id);
  const w = new Writer(db, LEA_ID, now, rng);
  const days = [4, 3, 2, 1, 0, 0];
  steps.forEach((step, i) => {
    const slots = slotsFor(step, LEVEL);
    w.day(days[i]);
    w.openStep(step, slots.map((s) => s.id));
    for (const slot of slots) w.teach(step, slot.id, localize(slot.ask), texts.get(slot.id)!.correct, { correct: true, misconception: null, option: null });
    const check = w.check("step", step.id, fillLines(stepAnswers(topic, step, w.notes), w.notes));
    w.passStep(step, check.createdAt);
  });
}

export interface SeedResult {
  classId: string;
  leaId: string;
  students: number;
  examScores: number[];
  histogram: string;
}

/** Deletes every seeded cat (live cats stay, still in 8b) and writes the class again. */
export function seedDemo(db: Db, now = Date.now()): SeedResult {
  const topic = getDemoTopic();
  const texts = slotTexts(topic, LEVEL);
  const rng = makeRng(42);

  const scores: number[] = [];
  db.transaction(() => {
    db.prepare(
      "INSERT INTO classes (id, name, subject, simulated) VALUES (?, ?, ?, 1) ON CONFLICT(id) DO UPDATE SET name = excluded.name, subject = excluded.subject, simulated = 1",
    ).run(DEMO_CLASS.id, DEMO_CLASS.name, DEMO_CLASS.subject);
    // Notes point to messages: delete them first, then the cats (the rest cascades).
    db.prepare("DELETE FROM notebook_entries WHERE cat_id IN (SELECT id FROM cats WHERE seeded = 1)").run();
    db.prepare("DELETE FROM cats WHERE seeded = 1").run();

    const finishers = new Set(shuffle(rng, Array.from({ length: STUDENTS }, (_, i) => i)).slice(0, FINISHERS));
    const stops = shuffle(rng, [0, 1, 2, 3, 4, 5, 2]);
    let s = 0;
    const names = shuffle(rng, CAT_NAMES);
    for (let i = 0; i < STUDENTS; i++) {
      const skill = Math.min(0.97, Math.max(0.25, normal(rng, 0.68, 0.15)));
      const finishes = finishers.has(i);
      const score = seedStudent(db, topic, texts, rng, now, {
        label: `Žiak ${i + 1}`, name: names[i], skill, finishes, stopAt: finishes ? -1 : stops[s++],
      });
      if (score !== null) scores.push(score);
    }
    seedLea(db, topic, texts, rng, now);

    // Class 8.A (TASK11): 16 strong students, almost every first try correct, so the material is too easy.
    db.prepare(
      "INSERT INTO classes (id, name, subject, simulated) VALUES (?, ?, ?, 1) ON CONFLICT(id) DO UPDATE SET name = excluded.name, subject = excluded.subject, simulated = 1",
    ).run(CLASS_8A.id, CLASS_8A.name, CLASS_8A.subject);
    db.prepare("DELETE FROM class_topic_level WHERE class_id IN (?, ?)").run(CLASS_8A.id, DEMO_CLASS.id);
    const rngA = makeRng(43);
    const namesA = shuffle(rngA, CAT_NAMES);
    for (let i = 0; i < 16; i++) {
      seedStudent(db, topic, texts, rngA, now, { label: `Žiak ${i + 1}`, name: namesA[i], skill: 0.995, finishes: true, stopAt: -1, classId: CLASS_8A.id });
    }
  })();

  const total = questionsFor(topic, LEVEL).length;
  const h = histogram(scores, total);
  const width = Math.max(1, ...h.bins);
  const chart = h.bins.map((n, score) => `${String(score).padStart(2)} | ${"#".repeat(Math.round((n / width) * 20)).padEnd(20)} ${n}`).join("\n");
  return {
    classId: DEMO_CLASS.id,
    leaId: LEA_ID,
    students: STUDENTS,
    examScores: scores,
    histogram: `${chart}\nmean ${h.mean.toFixed(2)}, median ${h.median}, sd ${h.sd.toFixed(2)}, n ${scores.length}`,
  };
}
