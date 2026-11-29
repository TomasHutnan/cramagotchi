/** What the graded paper and the result sheet show. Never includes the correct answer of a missed question. */
import { findQuestion } from "./content/levels";
import { getDemoTopic, getStep, localize } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { getSwitches } from "./debug/switches";

export interface CheckRow {
  questionId: string;
  question: string;
  status: "correct" | "wrong" | "unknown";
  /** The option the cat chose (its own answer). Null for unknown. */
  chosen: { id: string; text: string } | null;
  line: string;
  conceptId: string;
  conceptName: string;
  /** Wrong rows: the cited notes, each with the original student message behind it. */
  cited: { entryId: string; note: string; active: boolean; sourceMessageId: string; sourceText: string }[];
  /** Debug only ("Show answer keys", DEBUG_TOOLS=1): the keyed option. Null otherwise, always on real use. */
  debugKey: string | null;
}

export interface CheckView {
  id: string;
  catId: string;
  kind: repo.CheckKind;
  conceptId: string | null;
  stepOrder: number | null;
  stepName: string | null;
  score: number;
  total: number;
  passed: boolean;
  rows: CheckRow[];
  /** Where "Ďalší krok" goes after a pass: the next step's teach screen, or the path at the end. */
  nextHref: string;
}

export function getCheckView(db: Db, checkId: string): CheckView | undefined {
  const check = repo.getCheck(db, checkId);
  if (!check) return undefined;
  const topic = getDemoTopic();
  const entries = new Map(repo.listEntries(db, check.catId).map((e) => [e.id, e]));
  const step = check.conceptId ? getStep(topic, check.conceptId) : undefined;
  const showKeys = getSwitches().showKeys;

  const rows: CheckRow[] = check.answers.map((a) => {
    const q = findQuestion(topic, a.questionId)!;
    const option = a.choice ? q.options.find((o) => o.id === a.choice) : undefined;
    const concept = topic.concepts.find((c) => c.id === q.concept)!;
    const status = a.unknown ? "unknown" : a.correct ? "correct" : "wrong";
    const key = showKeys ? q.options.find((o) => o.id === q.answer) : undefined;
    return {
      debugKey: key ? `${key.id}) ${localize(key.text)}` : null,
      questionId: q.id,
      question: localize(q.text),
      status,
      chosen: option ? { id: option.id, text: localize(option.text) } : null,
      line: a.line,
      conceptId: q.concept,
      conceptName: localize(concept.name),
      cited:
        status === "wrong"
          ? a.citedEntryIds.flatMap((id) => {
              const e = entries.get(id);
              return e ? [{ entryId: e.id, note: e.text, active: e.active, sourceMessageId: e.sourceMessageId, sourceText: e.sourceText }] : [];
            })
          : [],
    };
  });

  const progress = repo.getProgress(db, check.catId);
  const current = progress.find((p) => p.status === "current");
  return {
    id: check.id,
    catId: check.catId,
    kind: check.kind,
    conceptId: check.conceptId,
    stepOrder: step?.order ?? null,
    stepName: step ? localize(step.name) : null,
    score: check.score,
    total: check.total,
    passed: check.passed,
    rows,
    nextHref: current ? `/step/${current.conceptId}` : "/path",
  };
}
