/**
 * "Pošli späť na opravu" (TASK11 part 4): for each student whose latest answer to the misconception's question
 * is still wrong, cross out the cited notes and reopen their slots, exactly like the student's own reteach.
 */
import { findStep } from "../content/topics";
import { nowIso } from "../clock";
import type { Db } from "../db";
import * as repo from "../db/repo";
import { reopenEmptySlots } from "../dialogueState";
import type { AnswerRow } from "../game/stats";
import { loadClass } from "./classData";

interface Candidate {
  catId: string;
  questionId: string;
  cited: string[];
}

/** Latest answer per student and question; candidates are the still-wrong ones with this misconception. */
export function sendBackCandidates(answers: AnswerRow[], misconceptionId: string, questionIds: string[]): Candidate[] {
  const latest = new Map<string, AnswerRow>();
  for (const a of answers) {
    if (!questionIds.includes(a.questionId)) continue;
    const k = `${a.catId}\u0000${a.questionId}`;
    const prev = latest.get(k);
    if (!prev || a.at >= prev.at) latest.set(k, a);
  }
  const out: Candidate[] = [];
  for (const a of latest.values()) {
    if (a.correct || a.misconceptionId !== misconceptionId || out.some((c) => c.catId === a.catId)) continue;
    out.push({ catId: a.catId, questionId: a.questionId, cited: a.citedEntryIds });
  }
  return out;
}

export function pendingSendBackCount(db: Db, classId: string, misconceptionId: string): number {
  const data = loadClass(db, classId);
  const m = data?.misconceptions.find((x) => x.misconceptionId === misconceptionId);
  return data && m ? sendBackCandidates(data.answers, misconceptionId, m.questionIds).length : 0;
}

/** Returns how many students were sent back. */
export function sendBack(db: Db, classId: string, misconceptionId: string): number {
  const data = loadClass(db, classId);
  const m = data?.misconceptions.find((x) => x.misconceptionId === misconceptionId);
  if (!data || !m) return 0;
  const candidates = sendBackCandidates(data.answers, misconceptionId, m.questionIds);
  const at = nowIso(db);
  db.transaction(() => {
    for (const c of candidates) {
      const concepts = new Set(c.cited.map((id) => repo.getEntry(db, id)?.conceptId).filter((x): x is string => !!x));
      repo.deactivateEntries(db, c.catId, c.cited);
      for (const conceptId of concepts) reopenEmptySlots(db, c.catId, conceptId);
      const conceptId = [...concepts][0] ?? m.conceptId;
      db.prepare("INSERT INTO send_backs (class_id, misconception_id, cat_id, concept_id, created_at) VALUES (?, ?, ?, ?, ?)").run(
        classId, misconceptionId, c.catId, conceptId, at,
      );
    }
  })();
  return candidates.length;
}

/** Per misconception: sent back and fixed (a passed check of that step after the send-back). */
export function sendBackStats(db: Db, classId: string): Map<string, { sent: number; fixed: number }> {
  const rows = db
    .prepare(
      `SELECT s.misconception_id AS m, COUNT(*) AS sent,
              SUM(EXISTS (SELECT 1 FROM checks c WHERE c.cat_id = s.cat_id AND c.concept_id = s.concept_id AND c.passed = 1 AND c.created_at > s.created_at)) AS fixed
       FROM send_backs s WHERE s.class_id = ? GROUP BY s.misconception_id`,
    )
    .all(classId) as { m: string; sent: number; fixed: number }[];
  return new Map(rows.map((r) => [r.m, { sent: r.sent, fixed: r.fixed }]));
}

/** Home: "Úloha od učiteľky: oprav krok {n}" while a send-back is not fixed. */
export function openSendBackStep(db: Db, catId: string): number | null {
  const row = db
    .prepare(
      `SELECT s.concept_id AS conceptId FROM send_backs s WHERE s.cat_id = ?
         AND NOT EXISTS (SELECT 1 FROM checks c WHERE c.cat_id = s.cat_id AND c.concept_id = s.concept_id AND c.passed = 1 AND c.created_at > s.created_at)
       ORDER BY s.created_at DESC LIMIT 1`,
    )
    .get(catId) as { conceptId: string } | undefined;
  return row ? (findStep(row.conceptId)?.step.order ?? null) : null;
}
