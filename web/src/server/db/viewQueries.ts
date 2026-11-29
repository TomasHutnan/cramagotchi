/** Read-only queries for the student screens (Home, Topics, Exam hall). No writes here. */
import type { Db } from "./index";

export interface ExamSummary {
  id: string;
  score: number;
  total: number;
  passed: boolean;
}

/** The cat's latest final exam, or undefined if it has none. */
/** The newest exam of the cat, optionally of one topic. */
export function getLatestExam(db: Db, catId: string, topicId?: string): ExamSummary | undefined {
  const row = db
    .prepare(
      "SELECT id, score, total, passed FROM checks WHERE cat_id = ? AND kind = 'exam' AND (? IS NULL OR topic_id = ?) ORDER BY created_at DESC, rowid DESC LIMIT 1",
    )
    .get(catId, topicId ?? null, topicId ?? null) as { id: string; score: number; total: number; passed: number } | undefined;
  return row && { id: row.id, score: row.score, total: row.total, passed: row.passed === 1 };
}
