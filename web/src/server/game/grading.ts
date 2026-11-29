/** Pure grading. The LLM never produces a score: plain code compares the choice with the answer key. */
import type { OptionId, Question } from "../content/topics";

export interface CatAnswer {
  /** null when the cat did not choose (or its choice was rejected). */
  choice: OptionId | null;
  /** True when the gate found no relevant note, the model chose nothing, or no citation was valid. */
  unknown: boolean;
}

export interface GradedAnswer extends CatAnswer {
  questionId: string;
  correct: boolean;
  /** The misconception behind a wrong option, if the topic names one. */
  misconceptionId: string | null;
}

export function gradeAnswer(question: Question, answer: CatAnswer): GradedAnswer {
  if (answer.unknown || answer.choice === null) {
    return { questionId: question.id, choice: null, unknown: true, correct: false, misconceptionId: null };
  }
  const correct = answer.choice === question.answer;
  const option = question.options.find((o) => o.id === answer.choice);
  return {
    questionId: question.id,
    choice: answer.choice,
    unknown: false,
    correct,
    misconceptionId: correct ? null : (option?.misconception ?? null),
  };
}

export interface CheckTotals {
  score: number;
  total: number;
  wrong: number;
  unknown: number;
  /** A step's quick check passes only when every question is correct. */
  passed: boolean;
}

export function totals(answers: Pick<GradedAnswer, "correct" | "unknown">[]): CheckTotals {
  const score = answers.filter((a) => a.correct).length;
  const unknown = answers.filter((a) => a.unknown).length;
  return {
    score,
    total: answers.length,
    wrong: answers.length - score - unknown,
    unknown,
    passed: answers.length > 0 && score === answers.length,
  };
}
