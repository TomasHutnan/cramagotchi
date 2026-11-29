/**
 * Read-only views for the navigation screens: Home, Topics, Path and the Exam hall.
 * The pure parts (card rows, home line, progress) are exported for tests.
 */
import type { ScreenLines } from "./content/catLines";
import { getScreenLines } from "./content/catLines";
import { goalFor, levelIn, questionsFor } from "./content/levels";
import { DEMO_TOPIC_ID, getSteps, getTopic, localize } from "./content/topics";
import type { Db } from "./db";
import type * as repo from "./db/repo";
import { getLatestExam, type ExamSummary } from "./db/viewQueries";
import { getPathView, type PathStep } from "./path";
import { gradeWord } from "./game/grade";
import { currentTopicId, topicProgress as topicProgressView } from "./progressView";

export interface NavStep extends PathStep {
  goal: string;
}

export interface NavView {
  catId: string;
  catName: string;
  topicId: string;
  streak: number;
  /** 0..1: passed steps (and a passed exam) out of steps + 1. */
  progress: number;
  topicTitle: string;
  subject: string;
  steps: NavStep[];
  passed: number;
  examUnlocked: boolean;
  exam: ExamSummary | null;
  examQuestionCount: number;
  /** The best exam grade of the topic so far (exam hall). */
  bestGrade: { value: number; word: string } | null;
  homeLine: string;
}

export type CardRow =
  | { kind: "step"; status: repo.StepStatus | "done"; order: number; name: string }
  | { kind: "exam" };

/** Three rows around the current step for the topic card (TASK6 part 3). */
export function topicCardRows(steps: { status: repo.StepStatus | "done"; order: number; name: string }[]): CardRow[] {
  const row = (s: { status: repo.StepStatus | "done"; order: number; name: string }): CardRow => ({ kind: "step", status: s.status, order: s.order, name: s.name });
  if (steps.length === 0) return [];
  // Every step finished (passed, or checked with errors): the last step, then the exam as the current row.
  if (steps.every((s) => s.status === "passed" || s.status === "done")) return [row(steps[steps.length - 1]), { kind: "exam" }];
  const ci = steps.findIndex((s) => s.status === "current");
  const at = ci === -1 ? 0 : ci;
  if (at === 0) return steps.slice(0, 3).map(row);
  return steps.slice(at - 1, at + 2).map(row);
}

export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** The status line in the Home bubble. */
export function homeLine(
  lines: ScreenLines["home"],
  state: { topic: string; passed: number; total: number; exam: Pick<ExamSummary, "score" | "total"> | null },
): string {
  if (state.exam) return fill(lines.done, { score: state.exam.score, total: state.exam.total });
  if (state.passed === 0) return lines.new;
  if (state.passed >= state.total) return lines.ready;
  return fill(lines.inProgress, { topic: state.topic, passed: state.passed, total: state.total });
}

/** Passed steps / (steps + 1): the exam is the last part, counted when it is passed. */
export function topicProgress(passed: number, steps: number, examPassed: boolean): number {
  return steps === 0 ? 0 : (passed + (examPassed ? 1 : 0)) / (steps + 1);
}

/** Home, Path and the Exam hall of one topic; by default the current topic (newest activity). */
export function getNavView(db: Db, cat: repo.Cat, topicId?: string): NavView {
  const id = topicId ?? currentTopicId(db, cat.id) ?? DEMO_TOPIC_ID;
  const topic = getTopic(id);
  if (!topic) throw new Error(`unknown topic "${id}"`);
  const level = levelIn(topic, cat.level);
  const path = getPathView(db, cat, topic.id);
  const concepts = new Map(getSteps(topic).map((c) => [c.id, c]));
  const steps = path.steps.map((s) => {
    const c = concepts.get(s.conceptId);
    return { ...s, goal: c ? localize(goalFor(c, level)) : "" };
  });
  const passed = steps.filter((s) => s.status === "passed").length;
  const exam = getLatestExam(db, cat.id, topic.id) ?? null;
  return {
    catId: cat.id,
    catName: cat.name,
    topicId: topic.id,
    streak: path.streak,
    progress: topicProgress(passed, steps.length, exam?.passed ?? false),
    topicTitle: path.topicTitle,
    subject: topic.subject,
    steps,
    passed,
    examUnlocked: path.examUnlocked,
    exam,
    examQuestionCount: questionsFor(topic, level).length,
    bestGrade: (() => {
      const best = topicProgressView(db, cat.id, topic.id)?.exam.bestGrade ?? null;
      return best ? { value: best, word: gradeWord(best) } : null;
    })(),
    homeLine: homeLine(getScreenLines().home, { topic: path.topicTitle, passed, total: steps.length, exam }),
  };
}
