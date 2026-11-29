/** The exam grade (pure). Computed in code from the score, never by the model (docs/DIALOGUE.md "Final exam"). */

export type GradeValue = 1 | 2 | 3 | 4 | 5;

export interface Grade {
  value: GradeValue;
  /** The Slovak word: výborný, chválitebný, dobrý, dostatočný, nedostatočný. */
  word: string;
}

/** Lower bounds of the share of correct answers, best grade first. */
const BOUNDS: { min: number; grade: Grade }[] = [
  { min: 0.9, grade: { value: 1, word: "výborný" } },
  { min: 0.75, grade: { value: 2, word: "chválitebný" } },
  { min: 0.5, grade: { value: 3, word: "dobrý" } },
  { min: 0.3, grade: { value: 4, word: "dostatočný" } },
];
const FAIL: Grade = { value: 5, word: "nedostatočný" };

export function gradeFor(score: number, total: number): Grade {
  if (total <= 0) return FAIL;
  const share = score / total;
  // A tiny epsilon so 9 of 10 or 3 of 4 never fall below a bound through float rounding.
  return BOUNDS.find((b) => share + 1e-9 >= b.min)?.grade ?? FAIL;
}

export function gradeWord(value: GradeValue): string {
  return value === 5 ? FAIL.word : BOUNDS.find((b) => b.grade.value === value)!.grade.word;
}

/** The best (lowest) grade of the attempts; null when there is none. */
export function bestGrade(values: GradeValue[]): GradeValue | null {
  return values.length === 0 ? null : (Math.min(...values) as GradeValue);
}
