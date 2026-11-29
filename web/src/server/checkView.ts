/** What the graded paper and the result sheet show. Never includes the correct answer of a missed question. */
import { t } from "@/lib/i18n";
import { questionSlotIds } from "./ai/answer";
import { askFor, DEFAULT_LEVEL, findQuestion, levelIn } from "./content/levels";
import { findSlot, getStep, getSteps, getTopic, localize, type Question } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { getSwitches } from "./debug/switches";
import { gradeFor, gradeWord, type GradeValue } from "./game/grade";

export interface CheckRow {
  questionId: string;
  question: string;
  /** Program code that is part of the question (a code block under the question text). */
  code: string | null;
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
  /**
   * Unknown rows: the question of the slot nobody answered, in the cat's level wording ("Na toto mi nikto
   * neodpovedal:"). For a question with several slots, the first one that is open or skipped. Null otherwise.
   */
  unknownAsk: string | null;
  /** Correct rows: the raw student message behind the most recent cited note ("Vďaka tebe: '...'"). Never a key. */
  thanks: string | null;
}

export interface CheckView {
  id: string;
  catId: string;
  kind: repo.CheckKind;
  conceptId: string | null;
  /** "Test · Krok 1: ..." for a quick check, "Záverečná skúška: Fotosyntéza" for the exam. */
  title: string;
  stepOrder: number | null;
  stepName: string | null;
  score: number;
  total: number;
  passed: boolean;
  rows: CheckRow[];
  /** Where "Ďalší krok" goes after a pass: the next step's teach screen, or the path at the end. */
  nextHref: string;
  /** "POKRAČOVAŤ" after a failed step check: the step after this one, or the path at the end. */
  continueHref: string;
  topicId: string;
  /** Exams: the grade from gradeFor. */
  grade: { value: number; word: string } | null;
}

export function getCheckView(db: Db, checkId: string): CheckView | undefined {
  const check = repo.getCheck(db, checkId);
  if (!check) return undefined;
  const topic = getTopic(check.topicId);
  if (!topic) return undefined;
  const allEntries = repo.listEntries(db, check.catId);
  const entries = new Map(allEntries.map((e) => [e.id, e]));
  const seqOf = new Map(allEntries.map((e, i) => [e.id, i]));
  /** The raw message behind the most recent cited note (listEntries is oldest first). */
  const thanks = (cited: string[]): string | null => {
    const latest = cited.filter((id) => entries.has(id)).sort((a, b) => seqOf.get(b)! - seqOf.get(a)!)[0];
    return latest ? entries.get(latest)!.sourceText : null;
  };
  const step = check.conceptId ? getStep(topic, check.conceptId) : undefined;
  const showKeys = getSwitches().showKeys;
  const cat = repo.getCat(db, check.catId);
  const level = levelIn(topic, cat?.level ?? DEFAULT_LEVEL);
  const slotStatus = new Map<string, repo.SlotStatus>();
  for (const c of topic.concepts) for (const r of repo.getSlotProgress(db, check.catId, c.id)) slotStatus.set(r.slotId, r.status);

  /** The slot question an unknown row shows: the first of the question's slots that is open or skipped. */
  const unknownAsk = (q: Question): string | null => {
    const ids = questionSlotIds(q, level);
    const id = ids.find((s) => slotStatus.get(s) === "open" || slotStatus.get(s) === "skipped") ?? ids[0];
    const slot = id ? findSlot(topic, id)?.slot : undefined;
    return slot ? localize(askFor(slot, level)) : null;
  };

  const rows: CheckRow[] = check.answers.map((a) => {
    const q = findQuestion(topic, a.questionId)!;
    const option = a.choice ? q.options.find((o) => o.id === a.choice) : undefined;
    const concept = topic.concepts.find((c) => c.id === q.concept)!;
    const status = a.unknown ? "unknown" : a.correct ? "correct" : "wrong";
    const key = showKeys ? q.options.find((o) => o.id === q.answer) : undefined;
    return {
      debugKey: key ? `${key.id}) ${localize(key.text)}` : null,
      unknownAsk: status === "unknown" ? unknownAsk(q) : null,
      thanks: status === "correct" ? thanks(a.citedEntryIds) : null,
      questionId: q.id,
      question: localize(q.text),
      code: q.code ?? null,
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

  const stepIds = new Set(getSteps(topic).map((s) => s.id));
  const progress = repo.getProgress(db, check.catId).filter((p) => stepIds.has(p.conceptId));
  const current = progress.find((p) => p.status === "current");
  return {
    id: check.id,
    catId: check.catId,
    kind: check.kind,
    conceptId: check.conceptId,
    topicId: topic.id,
    title: step ? t().checkTitle(step.order, localize(step.name)) : t().examTitle(localize(topic.title)),
    stepOrder: step?.order ?? null,
    stepName: step ? localize(step.name) : null,
    score: check.score,
    total: check.total,
    passed: check.passed,
    rows,
    nextHref: current ? `/step/${current.conceptId}` : `/path/${topic.id}`,
    continueHref: (() => {
      const steps = getSteps(topic);
      const next = check.conceptId ? steps[steps.findIndex((s) => s.id === check.conceptId) + 1] : undefined;
      const open = next && progress.find((p) => p.conceptId === next.id)?.status !== "locked";
      return next && open ? `/step/${next.id}` : `/path/${topic.id}`;
    })(),
    grade:
      check.kind === "exam"
        ? (() => {
            const g = gradeFor(check.score, check.total);
            const value = check.grade ?? g.value;
            return { value, word: gradeWord(value as GradeValue) };
          })()
        : null,
  };
}
