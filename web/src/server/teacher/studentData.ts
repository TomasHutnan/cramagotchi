/** One student for the teacher: the cat's notebook as written, a timeline, and the student's misconceptions. SQL only. */
import { askFor, slotsFor } from "../content/levels";
import { localize, type Level } from "../content/topics";
import type { Db } from "../db";
import { DEMO_CLASS_ID } from "../db/repo";
import { now as clockNow } from "../clock";
import { gradeFor } from "../game/grade";
import type { AnswerRow, CellState, NoteRow } from "../game/stats";
import { loadClass, localDay, misconceptionText, type ClassData, type StudentSummary } from "./classData";

export interface NotebookNote {
  id: string;
  text: string;
  sourceText: string;
  active: boolean;
  at: string;
}

export interface NotebookPage {
  conceptId: string;
  order: number;
  name: string;
  state: CellState;
  slots: { slotId: string; ask: string; notes: NotebookNote[] }[];
}

export type TimelineEvent =
  | { kind: "teach"; at: string; conceptId: string; messages: number }
  | { kind: "check"; at: string; conceptId: string; passed: boolean; score: number; total: number; level: string | null }
  | { kind: "reteach"; at: string; conceptId: string; note: string }
  | { kind: "exam"; at: string; score: number; total: number; passed: boolean; grade: number; level: string | null };

export interface StudentDetail {
  summary: StudentSummary;
  pages: NotebookPage[];
  timeline: TimelineEvent[];
  misconceptions: { misconceptionId: string; text: string; fixed: boolean; sentences: string[] }[];
  data: ClassData;
}

export function loadStudent(db: Db, catId: string, now = clockNow(db)): StudentDetail | undefined {
  const classId = (db.prepare("SELECT class_id FROM cats WHERE id = ?").pluck().get(catId) as string | null) ?? DEMO_CLASS_ID;
  const data = loadClass(db, classId, now);
  const summary = data?.students.find((s) => s.catId === catId);
  if (!data || !summary) return undefined;
  const level = summary.level as Level;
  const notes = data.notes.filter((n) => n.catId === catId);
  const answers = data.answers.filter((a) => a.catId === catId);

  const pages = data.steps.map((step): NotebookPage => {
    const state = summary.coverage.cells.find((c) => c.conceptId === step.id)?.state ?? "locked";
    return {
      conceptId: step.id,
      order: step.order,
      name: localize(step.name),
      state,
      slots: slotsFor(step, level).map((slot) => ({
        slotId: slot.id,
        ask: localize(askFor(slot, level)),
        notes: notes.filter((n) => n.slotId === slot.id).map(({ id, text, sourceText, active, at }) => ({ id, text, sourceText, active, at })),
      })),
    };
  });

  return {
    summary,
    pages,
    timeline: timeline(db, catId, answers, notes),
    misconceptions: data.misconceptions.flatMap((m) => {
      const s = m.students.find((x) => x.catId === catId);
      return s ? [{ misconceptionId: m.misconceptionId, text: misconceptionText(data.topic, m.misconceptionId), fixed: s.fixed, sentences: s.sentences.map((x) => x.text) }] : [];
    }),
    data,
  };
}

function timeline(db: Db, catId: string, answers: AnswerRow[], notes: NoteRow[]): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  // Teach sessions: the student's messages per step and day.
  const msgs = db
    .prepare("SELECT concept_id AS conceptId, created_at AS at FROM messages WHERE cat_id = ? AND role = 'student' ORDER BY seq")
    .all(catId) as { conceptId: string; at: string }[];
  const sessions = new Map<string, { at: string; conceptId: string; messages: number }>();
  for (const m of msgs) {
    const k = `${localDay(m.at)}\u0000${m.conceptId}`;
    const s = sessions.get(k) ?? { at: m.at, conceptId: m.conceptId, messages: 0 };
    s.messages++;
    sessions.set(k, s);
  }
  for (const s of sessions.values()) events.push({ kind: "teach", ...s });

  // Checks and exams.
  const checks = db
    .prepare("SELECT id, kind, concept_id AS conceptId, score, total, passed, grade, level, created_at AS at FROM checks WHERE cat_id = ? ORDER BY created_at")
    .all(catId) as { id: string; kind: "step" | "exam"; conceptId: string | null; score: number; total: number; passed: number; grade: number | null; level: string | null; at: string }[];
  for (const c of checks) {
    if (c.kind === "exam") {
      events.push({ kind: "exam", at: c.at, score: c.score, total: c.total, passed: c.passed === 1, grade: c.grade ?? gradeFor(c.score, c.total).value, level: c.level });
    }
    else events.push({ kind: "check", at: c.at, conceptId: c.conceptId ?? "", passed: c.passed === 1, score: c.score, total: c.total, level: c.level });
  }

  // Reteaching: a crossed-out note that a wrong answer cited. It was crossed out after that answer,
  // so it is placed at the first student message of that step after the check (or right after the check).
  const done = new Set<string>();
  for (const a of answers) {
    if (a.correct) continue;
    for (const id of a.citedEntryIds) {
      const n = notes.find((x) => x.id === id);
      if (!n || n.active || done.has(id)) continue;
      done.add(id);
      const next = msgs.find((m) => m.conceptId === n.conceptId && m.at > a.at);
      events.push({ kind: "reteach", at: next?.at ?? a.at, conceptId: n.conceptId, note: n.text });
    }
  }

  const rank = { teach: 0, check: 1, reteach: 2, exam: 3 } as const;
  return events.sort((a, b) => b.at.localeCompare(a.at) || rank[b.kind] - rank[a.kind]);
}
