/** Runs a quick check (or later the exam) on the shared engine, stores it, and unlocks the next step. */
import { t } from "@/lib/i18n";
import { answerQuestion } from "./ai/answer";
import { stepQuestionsFor } from "./content/levels";
import { getDemoTopic, getSteps, type Level, type Question, type Topic } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { openStep } from "./dialogueState";
import { gradeAnswer, totals } from "./game/grading";

export type RunCheckResult =
  | { ok: true; checkId: string; passed: boolean; score: number; total: number }
  | { ok: false; error: "locked" | "noQuestions" };

/** The quick check of a step: the step's questions at the cat's level, in topic order. */
export function stepQuestions(topic: Topic, conceptId: string, level: Level): Question[] {
  const concept = topic.concepts.find((c) => c.id === conceptId);
  return concept ? stepQuestionsFor(topic, concept, level) : [];
}

export async function runStepCheck(db: Db, catId: string, conceptId: string): Promise<RunCheckResult> {
  const topic = getDemoTopic();
  const cat = repo.getCat(db, catId);
  const status = repo.getStepProgress(db, catId, conceptId)?.status;
  if (!cat || (status !== "current" && status !== "passed")) return { ok: false, error: "locked" };
  const questions = stepQuestions(topic, conceptId, cat.level);
  if (questions.length === 0) return { ok: false, error: "noQuestions" };

  // Sequential on purpose: a step has 1 or 2 questions, and the order of log lines stays readable.
  const answers: repo.StoredAnswer[] = [];
  for (const q of questions) {
    const result = await answerQuestion(db, catId, q, cat.level);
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
  const sum = totals(answers);
  const checkId = repo.insertCheck(db, { catId, kind: "step", conceptId, score: sum.score, total: sum.total, passed: sum.passed, answers });

  if (sum.passed) {
    const steps = getSteps(topic);
    const next = steps[steps.findIndex((s) => s.id === conceptId) + 1];
    repo.passStep(db, catId, conceptId, next?.id);
    if (next) openStep(db, catId, next.id);
  }
  return { ok: true, checkId, passed: sum.passed, score: sum.score, total: sum.total };
}
