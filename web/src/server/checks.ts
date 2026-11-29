/** Runs a quick check or the final exam on the shared engine, stores it, and unlocks the next step. */
import { t } from "@/lib/i18n";
import { answerQuestion } from "./ai/answer";
import { levelIn, questionsFor, stepQuestionsFor } from "./content/levels";
import { DEMO_TOPIC_ID, getSteps, getTopic, topicOfConcept, type Level, type Question, type Topic } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { openStep } from "./dialogueState";
import { gradeFor } from "./game/grade";
import { gradeAnswer, totals } from "./game/grading";
import { stepOpen } from "./ai/teach";

export type RunCheckResult =
  | { ok: true; checkId: string; passed: boolean; score: number; total: number; grade?: number }
  | { ok: false; error: "locked" | "noQuestions" };

/** An exam counts as passed with any grade better than 5 (nedostatočný). Computed in code, never by the model. */
export function examPassed(score: number, total: number): boolean {
  return total > 0 && gradeFor(score, total).value < 5;
}

/** Checks and exams use the class's level for the topic when the teacher set one (TASK11), else the cat's own. */
export function checkLevel(db: Db, cat: repo.Cat, topic: Topic): Level {
  return levelIn(topic, (repo.classLevelForCat(db, cat.id, topic.id) as Level | null) ?? cat.level);
}

/** The quick check of a step: the step's check questions at the cat's level, in slot order. */
export function stepQuestions(topic: Topic, conceptId: string, level: Level): Question[] {
  const concept = topic.concepts.find((c) => c.id === conceptId);
  return concept ? stepQuestionsFor(topic, concept, level) : [];
}

/**
 * The shared engine: for each question, one after another, the slot gate (no note: unknown, no LLM call),
 * one answer call, citation check, and grading in code.
 */
async function answerAll(db: Db, catId: string, questions: Question[], level: Level): Promise<repo.StoredAnswer[]> {
  // Sequential on purpose: the gateway rate-limits, and the order of log lines stays readable.
  const answers: repo.StoredAnswer[] = [];
  for (const q of questions) {
    const result = await answerQuestion(db, catId, q, level);
    const graded = gradeAnswer(q, result);
    answers.push({
      questionId: q.id,
      choice: graded.choice,
      unknown: graded.unknown,
      correct: graded.correct,
      misconceptionId: graded.misconceptionId,
      citedEntryIds: graded.unknown ? [] : result.citedEntryIds,
      line: graded.unknown ? t().unknownLine : result.line,
    });
  }
  return answers;
}

export async function runStepCheck(db: Db, catId: string, conceptId: string): Promise<RunCheckResult> {
  const topic = topicOfConcept(conceptId);
  const cat = repo.getCat(db, catId);
  const status = repo.getStepProgress(db, catId, conceptId)?.status;
  if (!topic || !cat || !stepOpen(status)) return { ok: false, error: "locked" };
  const level = checkLevel(db, cat, topic);
  const questions = stepQuestions(topic, conceptId, level);
  if (questions.length === 0) return { ok: false, error: "noQuestions" };

  const answers = await answerAll(db, catId, questions, level);
  const sum = totals(answers);
  const checkId = repo.insertCheck(db, { catId, kind: "step", conceptId, topicId: topic.id, level, score: sum.score, total: sum.total, passed: sum.passed, answers });

  // Any finished check unlocks the next step (TASK7 part 2): passed when all correct, else done.
  const steps = getSteps(topic);
  const next = steps[steps.findIndex((s) => s.id === conceptId) + 1];
  repo.finishStep(db, catId, conceptId, sum.passed, next?.id);
  if (next) openStep(db, catId, next.id);
  return { ok: true, checkId, passed: sum.passed, score: sum.score, total: sum.total };
}

/** Every step is passed or done: only then the exam hall opens. */
export function examUnlocked(db: Db, catId: string, topicId: string = DEMO_TOPIC_ID): boolean {
  const topic = getTopic(topicId);
  if (!topic) return false;
  const progress = new Map(repo.getProgress(db, catId).map((p) => [p.conceptId, p.status]));
  const steps = getSteps(topic);
  return steps.length > 0 && steps.every((s) => progress.get(s.id) === "passed" || progress.get(s.id) === "done");
}

/**
 * The final exam: the exam questions (`gym`) at the cat's level on the same engine as the quick check.
 * Stored as kind `exam` with no concept. Retakes are new checks; the latest one counts. Steps never change here.
 */
export async function runExam(db: Db, catId: string, topicId: string = DEMO_TOPIC_ID): Promise<RunCheckResult> {
  const cat = repo.getCat(db, catId);
  const topic = getTopic(topicId);
  if (!cat || !topic || !examUnlocked(db, catId, topicId)) return { ok: false, error: "locked" };
  const level = checkLevel(db, cat, topic);
  const questions = questionsFor(topic, level);
  if (questions.length === 0) return { ok: false, error: "noQuestions" };

  const answers = await answerAll(db, catId, questions, level);
  const score = answers.filter((a) => a.correct).length;
  const total = answers.length;
  const grade = gradeFor(score, total);
  const passed = grade.value < 5;
  const checkId = repo.insertCheck(db, { catId, kind: "exam", conceptId: null, topicId, grade: grade.value, level, score, total, passed, answers });
  return { ok: true, checkId, passed, score, total, grade: grade.value };
}
