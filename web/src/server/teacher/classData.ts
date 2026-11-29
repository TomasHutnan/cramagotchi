/**
 * The teacher app's data: plain SQL for one class, then pure functions from game/stats.ts.
 * No LLM anywhere here (tests/teacher-no-llm.test.ts checks the imports).
 */
import { questionsFor } from "../content/levels";
import { getDemoTopic, getSteps, localize, type Question, type StepConcept, type Topic } from "../content/topics";
import type { Db } from "../db";
import { DEMO_CLASS_ID } from "../db/repo";
import { bestGrade, gradeFor, type GradeValue } from "../game/grade";
import { now as clockNow } from "../clock";
import { slotFreshness } from "../freshness";
import { topicLevels } from "../content/levels";
import { getClassTopicLevel } from "../db/repo";
import { catStreak } from "../path";
import {
  activity, atRisk, coverage, difficultyVerdict, firstTryScores, forTomorrow, gradeDistribution, histogram, misconceptions, questionStats, riskLabel, selfCorrections,
  type AnswerRow, type CellState, type CoverageRow, type GradeDistribution, type ForTomorrowItem, type Histogram, type MisconceptionStat, type NoteRow,
  type DifficultyVerdict, type QuestionStat, type RiskReason, type SelfCorrections,
} from "../game/stats";

export interface ClassInfo {
  id: string;
  name: string;
  subject: string;
  simulated: boolean;
}

export interface StudentSummary {
  catId: string;
  catName: string;
  label: string;
  /** "Žiak 7 · Luna" */
  display: string;
  live: boolean;
  level: string;
  passed: number;
  /** Steps that stayed done (checked with errors). */
  doneSteps: number;
  totalSteps: number;
  /** Every step passed or done: the exam is open. */
  finished: boolean;
  /** The latest exam attempt. */
  exam: { score: number; total: number; at: string } | null;
  /** The best grade over all exam attempts. */
  bestGrade: number | null;
  examAttempts: number;
  /** Slots of the topic the cat has forgotten (none after a finished exam). */
  forgottenSlots: number;
  openMisconceptions: number;
  selfCorrections: number;
  lastActivity: string | null;
  streak: number;
  risk: RiskReason | null;
  riskLabel: string | null;
  coverage: CoverageRow;
}

export interface ClassData {
  info: ClassInfo;
  topic: Topic;
  steps: StepConcept[];
  examTotal: number;
  students: StudentSummary[];
  answers: AnswerRow[];
  notes: NoteRow[];
  misconceptions: MisconceptionStat[];
  selfCorrections: SelfCorrections;
  histogram: Histogram;
  /** Each student's best grade. */
  grades: GradeDistribution;
  withoutExam: number;
  forTomorrow: ForTomorrowItem[];
  questionStats: QuestionStat[];
  activity: { day: string; count: number }[];
  passedShare: number;
  difficulty: { scores: number[]; verdict: DifficultyVerdict; mean: number; perfectShare: number; level: string | null; levels: string[] };
}

/** Every question of the topic by id: the per-slot checks first, then the exam. */
export function questionIndex(topic: Topic): Map<string, Question & { isCheck: boolean }> {
  const m = new Map<string, Question & { isCheck: boolean }>();
  for (const q of topic.checks?.questions ?? []) m.set(q.id, { ...q, isCheck: true });
  for (const q of topic.gym.questions) if (!m.has(q.id)) m.set(q.id, { ...q, isCheck: false });
  return m;
}

export function misconceptionText(topic: Topic, id: string): string {
  const m = topic.misconceptions.find((x) => x.id === id);
  return m ? localize(m.text) : id;
}

export function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getClassInfo(db: Db, classId = DEMO_CLASS_ID): ClassInfo | undefined {
  const r = db.prepare("SELECT id, name, subject, simulated FROM classes WHERE id = ?").get(classId) as
    | { id: string; name: string; subject: string; simulated: number }
    | undefined;
  return r && { ...r, simulated: r.simulated === 1 };
}

interface CatRow {
  id: string;
  name: string;
  level: string;
  label: string | null;
  seeded: number;
}

export function loadClass(db: Db, classId = DEMO_CLASS_ID, now = clockNow(db)): ClassData | undefined {
  const info = getClassInfo(db, classId);
  if (!info) return undefined;
  const topic = getDemoTopic();
  const steps = getSteps(topic);
  const stepOrder = Object.fromEntries(steps.map((s) => [s.id, s.order]));
  const qIndex = questionIndex(topic);

  const cats = db
    .prepare("SELECT id, name, level, student_label AS label, seeded FROM cats WHERE class_id = ? ORDER BY created_at")
    .all(classId) as CatRow[];

  const answers = (
    db
      .prepare(
        `SELECT c.cat_id AS catId, c.id AS checkId, c.kind, a.question_id AS questionId, a.choice, a.correct, a.unknown,
                a.misconception_id AS misconceptionId, a.cited_entry_ids AS cited, c.created_at AS at, a.position
         FROM check_answers a JOIN checks c ON c.id = a.check_id JOIN cats k ON k.id = c.cat_id
         WHERE k.class_id = ? ORDER BY c.created_at, a.position`,
      )
      .all(classId) as {
      catId: string; checkId: string; kind: "step" | "exam"; questionId: string; choice: string | null; correct: number; unknown: number;
      misconceptionId: string | null; cited: string; at: string; position: number;
    }[]
  ).map(
    (r): AnswerRow => ({
      ...r,
      conceptId: qIndex.get(r.questionId)?.concept ?? "",
      correct: r.correct === 1,
      unknown: r.unknown === 1,
      citedEntryIds: JSON.parse(r.cited) as string[],
    }),
  );

  const notes = (
    db
      .prepare(
        `SELECT e.id, e.cat_id AS catId, e.concept_id AS conceptId, e.slot_id AS slotId, e.text, m.text AS sourceText, e.active, e.created_at AS at
         FROM notebook_entries e JOIN messages m ON m.id = e.source_message_id JOIN cats k ON k.id = e.cat_id
         WHERE k.class_id = ? ORDER BY e.seq`,
      )
      .all(classId) as (Omit<NoteRow, "active"> & { active: number })[]
  ).map((n): NoteRow => ({ ...n, active: n.active === 1 }));

  const progress = db
    .prepare(
      "SELECT p.cat_id AS catId, p.concept_id AS conceptId, p.status, p.passed_at AS passedAt FROM step_progress p JOIN cats k ON k.id = p.cat_id WHERE k.class_id = ?",
    )
    .all(classId) as { catId: string; conceptId: string; status: CellState; passedAt: string | null }[];

  const stepChecks = db
    .prepare(
      "SELECT c.cat_id AS catId, c.concept_id AS conceptId, c.passed, c.created_at AS at FROM checks c JOIN cats k ON k.id = c.cat_id WHERE k.class_id = ? AND c.kind = 'step'",
    )
    .all(classId) as { catId: string; conceptId: string; passed: number; at: string }[];

  const exams = db
    .prepare(
      "SELECT c.cat_id AS catId, c.score, c.total, c.grade, c.created_at AS at FROM checks c JOIN cats k ON k.id = c.cat_id WHERE k.class_id = ? AND c.kind = 'exam' AND c.topic_id = ? ORDER BY c.created_at",
    )
    .all(classId, topic.id) as { catId: string; score: number; total: number; grade: number | null; at: string }[];
  const latestExam = new Map<string, { score: number; total: number; at: string }>();
  const examGrades = new Map<string, GradeValue[]>();
  for (const e of exams) {
    latestExam.set(e.catId, { score: e.score, total: e.total, at: e.at });
    examGrades.set(e.catId, [...(examGrades.get(e.catId) ?? []), (e.grade ?? gradeFor(e.score, e.total).value) as GradeValue]);
  }

  const lastActivity = new Map(
    (
      db
        .prepare(
          `SELECT cat_id AS catId, MAX(t) AS t FROM (
             SELECT m.cat_id, m.created_at AS t FROM messages m JOIN cats k ON k.id = m.cat_id WHERE k.class_id = ?
             UNION ALL SELECT c.cat_id, c.created_at FROM checks c JOIN cats k ON k.id = c.cat_id WHERE k.class_id = ?
           ) GROUP BY cat_id`,
        )
        .all(classId, classId) as { catId: string; t: string }[]
    ).map((r) => [r.catId, r.t]),
  );

  const mis = misconceptions({ answers, notes, stepOrder });
  const self = selfCorrections({ answers, notes });
  const openByCat = new Map<string, number>();
  for (const m of mis) for (const s of m.students) if (!s.fixed) openByCat.set(s.catId, (openByCat.get(s.catId) ?? 0) + 1);

  const cov = coverage(
    cats.map((c) => ({
      catId: c.id,
      steps: Object.fromEntries(progress.filter((p) => p.catId === c.id).map((p) => [p.conceptId, p.status])),
      checks: stepChecks.filter((x) => x.catId === c.id).map((x) => ({ conceptId: x.conceptId, passed: x.passed === 1, at: x.at })),
      exam: latestExam.get(c.id) ?? null,
    })),
    steps.map((s) => s.id),
  );

  const nowIso = now.toISOString();
  const students = cats.map((c, i): StudentSummary => {
    const row = cov[i];
    const exam = latestExam.get(c.id) ?? null;
    const finished = row.passed + row.done === steps.length;
    const open = openByCat.get(c.id) ?? 0;
    const risk = atRisk({ finished, lastActivity: lastActivity.get(c.id) ?? null, now: nowIso, exam, openMisconceptions: open });
    const label = c.label ?? "Žiak";
    return {
      catId: c.id,
      catName: c.name,
      label,
      display: `${label} · ${c.name}`,
      live: c.seeded === 0,
      level: c.level,
      passed: row.passed,
      doneSteps: row.done,
      totalSteps: steps.length,
      finished,
      exam,
      bestGrade: bestGrade(examGrades.get(c.id) ?? []),
      examAttempts: examGrades.get(c.id)?.length ?? 0,
      forgottenSlots: [...slotFreshness(db, c.id, topic, now.getTime()).values()].filter((f) => f === "forgotten").length,
      openMisconceptions: open,
      selfCorrections: self.perStudent[c.id]?.corrected ?? 0,
      lastActivity: lastActivity.get(c.id) ?? null,
      streak: catStreak(db, c.id, now),
      risk,
      riskLabel: risk && riskLabel(risk),
      coverage: row,
    };
  });

  const examTotal = questionsFor(topic, "older").length;
  const scores = students.flatMap((s) => (s.exam ? [s.exam.score] : []));
  const checkIds = (topic.checks?.questions ?? []).map((q) => q.id);
  const today = localDay(nowIso);
  const passEvents = progress.flatMap((p) => (p.passedAt ? [localDay(p.passedAt)] : []));

  return {
    info,
    topic,
    steps,
    examTotal,
    students,
    answers,
    notes,
    misconceptions: mis,
    selfCorrections: self,
    histogram: histogram(scores, examTotal),
    grades: gradeDistribution(students.flatMap((s) => (s.bestGrade === null ? [] : [s.bestGrade]))),
    withoutExam: students.length - scores.length,
    forTomorrow: forTomorrow(mis, checkIds),
    questionStats: questionStats(answers),
    activity: activity(passEvents, 14, today),
    difficulty: (() => {
      const scores = firstTryScores(answers).map((x) => x.score);
      const mean = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      return {
        scores,
        verdict: difficultyVerdict(scores),
        mean,
        perfectShare: scores.length ? scores.filter((x) => x >= 1).length / scores.length : 0,
        level: getClassTopicLevel(db, classId, topic.id),
        levels: topicLevels(topic),
      };
    })(),
    passedShare: students.length === 0 ? 0 : students.reduce((a, s) => a + s.passed, 0) / (students.length * steps.length),
  };
}

/** "Krok 2 · Suroviny" */
export function stepLabel(steps: StepConcept[], conceptId: string): string {
  const s = steps.find((x) => x.id === conceptId);
  return s ? `Krok ${s.order} · ${localize(s.name)}` : conceptId;
}
