/** Typed repository over plain SQL. Every function takes the db handle, so tests can pass an in-memory one. */
import { randomUUID } from "node:crypto";
import type { Db } from "./index";
import { DEMO_TOPIC_ID, topicOfConcept } from "../content/topics";
import { nowIso } from "../clock";
import { blobToVector, vectorToBlob } from "./vectors";

/** `passed`: the latest check of the step is all correct. `done`: checked, but the latest check has errors. */
export type StepStatus = "locked" | "current" | "passed" | "done";
export type MessageRole = "student" | "cat";
export type CatLevel = "younger" | "older" | "advanced" | "university";
export type SlotStatus = "open" | "probing" | "answered" | "skipped";

export interface Cat {
  id: string;
  name: string;
  level: CatLevel;
  createdAt: string;
}

export interface StepProgress {
  conceptId: string;
  status: StepStatus;
  sourceSeen: boolean;
  passedAt: string | null;
}

export interface Message {
  id: string;
  catId: string;
  conceptId: string;
  role: MessageRole;
  text: string;
  slotId: string | null;
  kind: string | null;
  createdAt: string;
}

export interface NotebookEntry {
  id: string;
  catId: string;
  conceptId: string;
  slotId: string | null;
  text: string;
  sourceMessageId: string;
  active: boolean;
  createdAt: string;
}

export interface NotebookEntryWithSource extends NotebookEntry {
  sourceText: string;
}

// ---- cats and progress ----

/** The class level for a topic (TASK11), or null. */
export function getClassTopicLevel(db: Db, classId: string, topicId: string): string | null {
  return (db.prepare("SELECT level FROM class_topic_level WHERE class_id = ? AND topic_id = ?").pluck().get(classId, topicId) as string | undefined) ?? null;
}

export function setClassTopicLevel(db: Db, classId: string, topicId: string, level: string): void {
  db.prepare("INSERT INTO class_topic_level (class_id, topic_id, level) VALUES (?, ?, ?) ON CONFLICT(class_id, topic_id) DO UPDATE SET level = excluded.level").run(classId, topicId, level);
}

/** The level a cat's checks use for a topic: its class's level when the teacher set one. */
export function classLevelForCat(db: Db, catId: string, topicId: string): string | null {
  return (
    (db
      .prepare("SELECT l.level FROM class_topic_level l JOIN cats k ON k.class_id = l.class_id WHERE k.id = ? AND l.topic_id = ?")
      .pluck()
      .get(catId, topicId) as string | undefined) ?? null
  );
}

/** The demo class (TASK8). A cat created in the app joins it when it exists, so live work shows up in the teacher app. */
export const DEMO_CLASS_ID = "8b";
export const LIVE_STUDENT_LABEL = "Naživo";

/** Creates the cat; the first step in `stepIds` becomes current, the rest locked. */
export function createCat(db: Db, name: string, stepIds: string[], level: CatLevel = "older"): Cat {
  const id = randomUUID();
  const insertProgress = db.prepare("INSERT INTO step_progress (cat_id, concept_id, status) VALUES (?, ?, ?)");
  db.transaction(() => {
    const inClass = db.prepare("SELECT 1 FROM classes WHERE id = ?").get(DEMO_CLASS_ID) !== undefined;
    db.prepare("INSERT INTO cats (id, name, level, class_id, student_label, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
      id, name, level, inClass ? DEMO_CLASS_ID : null, inClass ? LIVE_STUDENT_LABEL : null, nowIso(db),
    );
    stepIds.forEach((conceptId, i) => insertProgress.run(id, conceptId, i === 0 ? "current" : "locked"));
  })();
  return getCat(db, id)!;
}

/** Adds progress rows for steps the cat does not have yet (a new topic). Existing rows are never changed. */
export function addStepProgress(db: Db, catId: string, steps: { conceptId: string; current: boolean }[]): void {
  const stmt = db.prepare("INSERT OR IGNORE INTO step_progress (cat_id, concept_id, status) VALUES (?, ?, ?)");
  db.transaction(() => steps.forEach((s) => stmt.run(catId, s.conceptId, s.current ? "current" : "locked")))();
}

export function getCat(db: Db, id: string): Cat | undefined {
  const row = db.prepare("SELECT id, name, level, created_at AS createdAt FROM cats WHERE id = ?").get(id) as Cat | undefined;
  return row;
}

interface ProgressRow {
  conceptId: string;
  status: StepStatus;
  sourceSeen: number;
  passedAt: string | null;
}

export function getProgress(db: Db, catId: string): StepProgress[] {
  const rows = db
    .prepare("SELECT concept_id AS conceptId, status, source_seen AS sourceSeen, passed_at AS passedAt FROM step_progress WHERE cat_id = ?")
    .all(catId) as ProgressRow[];
  return rows.map((r) => ({ ...r, sourceSeen: r.sourceSeen === 1 }));
}

/**
 * Times of every pass: first passes of steps and passed quick checks (a passed step can be checked again).
 * The streak counts days with at least one of these.
 */
export function listPassTimes(db: Db, catId: string): string[] {
  return (
    db
      .prepare(
        "SELECT passed_at AS t FROM step_progress WHERE cat_id = ? AND passed_at IS NOT NULL UNION ALL SELECT created_at FROM checks WHERE cat_id = ? AND kind = 'step' AND passed = 1",
      )
      .all(catId, catId) as { t: string }[]
  ).map((r) => r.t);
}

export function getStepProgress(db: Db, catId: string, conceptId: string): StepProgress | undefined {
  return getProgress(db, catId).find((p) => p.conceptId === conceptId);
}

export function markSourceSeen(db: Db, catId: string, conceptId: string): void {
  db.prepare("UPDATE step_progress SET source_seen = 1 WHERE cat_id = ? AND concept_id = ?").run(catId, conceptId);
}

// ---- messages ----

export interface MessageMeta {
  slotId?: string | null;
  kind?: string | null;
}

export function insertMessage(db: Db, catId: string, conceptId: string, role: MessageRole, text: string, meta: MessageMeta = {}): Message {
  const id = randomUUID();
  db.prepare(
    "INSERT INTO messages (id, cat_id, concept_id, role, text, slot_id, kind, created_at, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM messages))",
  ).run(id, catId, conceptId, role, text, meta.slotId ?? null, meta.kind ?? null, nowIso(db));
  return getMessage(db, id)!;
}

/** The classifier labels the student message after it was stored raw. */
export function setMessageMeta(db: Db, id: string, meta: MessageMeta): void {
  db.prepare("UPDATE messages SET slot_id = ?, kind = ? WHERE id = ?").run(meta.slotId ?? null, meta.kind ?? null, id);
}

const MESSAGE_COLS = "id, cat_id AS catId, concept_id AS conceptId, role, text, slot_id AS slotId, kind, created_at AS createdAt";

export function getMessage(db: Db, id: string): Message | undefined {
  return db.prepare(`SELECT ${MESSAGE_COLS} FROM messages WHERE id = ?`).get(id) as Message | undefined;
}

/** Messages of one step, oldest first. With `limit`, only the last `limit` messages. */
export function listStepMessages(db: Db, catId: string, conceptId: string, limit?: number): Message[] {
  const rows = db
    .prepare(`SELECT ${MESSAGE_COLS} FROM messages WHERE cat_id = ? AND concept_id = ? ORDER BY seq DESC LIMIT ?`)
    .all(catId, conceptId, limit ?? -1) as Message[];
  return rows.reverse();
}

// ---- notebook ----

export interface NewEntry {
  text: string;
  slotId?: string | null;
  embedding?: number[] | null;
}

export function insertEntries(db: Db, catId: string, conceptId: string, sourceMessageId: string, entries: NewEntry[]): NotebookEntry[] {
  const stmt = db.prepare(
    "INSERT INTO notebook_entries (id, cat_id, concept_id, slot_id, text, source_message_id, embedding, created_at, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM notebook_entries))",
  );
  const at = nowIso(db);
  const ids = db.transaction(() =>
    entries.map((e) => {
      const id = randomUUID();
      stmt.run(id, catId, conceptId, e.slotId ?? null, e.text, sourceMessageId, e.embedding ? vectorToBlob(e.embedding) : null, at);
      return id;
    }),
  )();
  return ids.map((id) => getEntry(db, id)!);
}

interface EntryRow {
  id: string;
  catId: string;
  conceptId: string;
  slotId: string | null;
  text: string;
  sourceMessageId: string;
  active: number;
  createdAt: string;
  sourceText: string;
}

const ENTRY_SELECT = `
  SELECT e.id, e.cat_id AS catId, e.concept_id AS conceptId, e.slot_id AS slotId, e.text, e.source_message_id AS sourceMessageId,
         e.active, e.created_at AS createdAt, m.text AS sourceText
  FROM notebook_entries e JOIN messages m ON m.id = e.source_message_id`;

function toEntry(r: EntryRow): NotebookEntryWithSource {
  return { ...r, active: r.active === 1 };
}

export function getEntry(db: Db, id: string): NotebookEntryWithSource | undefined {
  const row = db.prepare(`${ENTRY_SELECT} WHERE e.id = ?`).get(id) as EntryRow | undefined;
  return row && toEntry(row);
}

/** All entries of a cat (active and inactive), each with its original student message, oldest first. */
export function listEntries(db: Db, catId: string): NotebookEntryWithSource[] {
  return (db.prepare(`${ENTRY_SELECT} WHERE e.cat_id = ? ORDER BY e.seq`).all(catId) as EntryRow[]).map(toEntry);
}

export function countActiveEntries(db: Db, catId: string, conceptId: string): number {
  const row = db
    .prepare("SELECT COUNT(*) AS n FROM notebook_entries WHERE cat_id = ? AND concept_id = ? AND active = 1")
    .get(catId, conceptId) as { n: number };
  return row.n;
}

export function countMessages(db: Db, catId: string): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM messages WHERE cat_id = ?").get(catId) as { n: number }).n;
}

/** The stored embedding of one entry (unit length, float32 precision). */
export function getEntryEmbedding(db: Db, id: string): number[] | undefined {
  const row = db.prepare("SELECT embedding FROM notebook_entries WHERE id = ?").get(id) as { embedding: Buffer | null } | undefined;
  return row?.embedding ? blobToVector(row.embedding) : undefined;
}

/** Active entries from all pages with their embeddings: the only notes the cat may answer from. */
export function listActiveEntriesWithEmbeddings(db: Db, catId: string): (NotebookEntryWithSource & { embedding: number[] })[] {
  const rows = db
    .prepare(`${ENTRY_SELECT.replace("e.active,", "e.active, e.embedding,")} WHERE e.cat_id = ? AND e.active = 1 AND e.embedding IS NOT NULL ORDER BY e.seq`)
    .all(catId) as (EntryRow & { embedding: Buffer })[];
  return rows.map((r) => ({ ...toEntry(r), embedding: blobToVector(r.embedding) }));
}

/** Reteach: the cat crosses these notes out. They stay in the notebook but are never retrieved again. */
export function deactivateEntries(db: Db, catId: string, entryIds: string[]): number {
  const stmt = db.prepare("UPDATE notebook_entries SET active = 0 WHERE cat_id = ? AND id = ?");
  return db.transaction(() => entryIds.reduce((n, id) => n + stmt.run(catId, id).changes, 0))();
}

// ---- progress changes ----

/** Marks the step passed (keeps the first passed_at) and makes the next locked step current. */
export function passStep(db: Db, catId: string, conceptId: string, nextConceptId: string | undefined): void {
  finishStep(db, catId, conceptId, true, nextConceptId);
}

/**
 * A finished check (TASK7 part 2): the step becomes `passed` (all correct) or `done` (errors), and either way
 * the next locked step becomes current. passed_at keeps the first pass.
 */
export function finishStep(db: Db, catId: string, conceptId: string, passed: boolean, nextConceptId: string | undefined): void {
  db.transaction(() => {
    if (passed) {
      db.prepare(
        "UPDATE step_progress SET status = 'passed', passed_at = COALESCE(passed_at, ?) WHERE cat_id = ? AND concept_id = ?",
      ).run(nowIso(db), catId, conceptId);
    } else {
      db.prepare("UPDATE step_progress SET status = 'done' WHERE cat_id = ? AND concept_id = ?").run(catId, conceptId);
    }
    if (nextConceptId) {
      db.prepare("UPDATE step_progress SET status = 'current' WHERE cat_id = ? AND concept_id = ? AND status = 'locked'").run(catId, nextConceptId);
    }
  })();
}

// ---- checks ----

export type CheckKind = "step" | "exam";

export interface StoredAnswer {
  questionId: string;
  choice: string | null;
  unknown: boolean;
  correct: boolean;
  misconceptionId: string | null;
  citedEntryIds: string[];
  line: string;
}

export interface StoredCheck {
  id: string;
  catId: string;
  kind: CheckKind;
  conceptId: string | null;
  /** The topic of the check: the step's topic, or the topic of the exam. */
  topicId: string;
  /** The exam grade 1..5 from gradeFor (exams only). */
  grade: number | null;
  score: number;
  total: number;
  passed: boolean;
  createdAt: string;
  answers: StoredAnswer[];
}

export function insertCheck(
  db: Db,
  c: {
    catId: string;
    kind: CheckKind;
    conceptId: string | null;
    /** Default: the topic of `conceptId`, else the demo topic. */
    topicId?: string;
    grade?: number | null;
    /** The content level the questions were asked at. */
    level?: string | null;
    score: number;
    total: number;
    passed: boolean;
    answers: StoredAnswer[];
  },
): string {
  const topicId = c.topicId ?? (c.conceptId ? topicOfConcept(c.conceptId)?.id : undefined) ?? DEMO_TOPIC_ID;
  const id = randomUUID();
  const ins = db.prepare(
    "INSERT INTO check_answers (check_id, position, question_id, choice, unknown, correct, misconception_id, cited_entry_ids, line) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  db.transaction(() => {
    db.prepare("INSERT INTO checks (id, cat_id, kind, concept_id, topic_id, grade, level, score, total, passed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
      id, c.catId, c.kind, c.conceptId, topicId, c.grade ?? null, c.level ?? null, c.score, c.total, c.passed ? 1 : 0, nowIso(db),
    );
    c.answers.forEach((a, i) =>
      ins.run(id, i, a.questionId, a.choice, a.unknown ? 1 : 0, a.correct ? 1 : 0, a.misconceptionId, JSON.stringify(a.citedEntryIds), a.line),
    );
  })();
  return id;
}

export type CheckSummary = Omit<StoredCheck, "answers">;

/** The cat's checks without answers, oldest first. Optional filters by topic and kind. */
export function listChecks(db: Db, catId: string, filter: { topicId?: string; kind?: CheckKind } = {}): CheckSummary[] {
  const rows = db
    .prepare(
      `SELECT id, cat_id AS catId, kind, concept_id AS conceptId, topic_id AS topicId, grade, score, total, passed, created_at AS createdAt
       FROM checks WHERE cat_id = ? AND (? IS NULL OR topic_id = ?) AND (? IS NULL OR kind = ?) ORDER BY created_at, rowid`,
    )
    .all(catId, filter.topicId ?? null, filter.topicId ?? null, filter.kind ?? null, filter.kind ?? null) as (Omit<CheckSummary, "passed"> & {
    passed: number;
  })[];
  return rows.map((r) => ({ ...r, passed: r.passed === 1 }));
}

/** The newest message time per step (concept) of the cat. */
export function lastMessageTimes(db: Db, catId: string): { conceptId: string; at: string }[] {
  return db
    .prepare("SELECT concept_id AS conceptId, MAX(created_at) AS at FROM messages WHERE cat_id = ? GROUP BY concept_id")
    .all(catId) as { conceptId: string; at: string }[];
}

export function getCheck(db: Db, id: string): StoredCheck | undefined {
  const row = db
    .prepare("SELECT id, cat_id AS catId, kind, concept_id AS conceptId, topic_id AS topicId, grade, score, total, passed, created_at AS createdAt FROM checks WHERE id = ?")
    .get(id) as (Omit<StoredCheck, "passed" | "answers"> & { passed: number }) | undefined;
  if (!row) return undefined;
  const answers = (
    db
      .prepare(
        "SELECT question_id AS questionId, choice, unknown, correct, misconception_id AS misconceptionId, cited_entry_ids AS cited, line FROM check_answers WHERE check_id = ? ORDER BY position",
      )
      .all(id) as { questionId: string; choice: string | null; unknown: number; correct: number; misconceptionId: string | null; cited: string; line: string }[]
  ).map((a) => ({
    questionId: a.questionId,
    choice: a.choice,
    unknown: a.unknown === 1,
    correct: a.correct === 1,
    misconceptionId: a.misconceptionId,
    citedEntryIds: JSON.parse(a.cited) as string[],
    line: a.line,
  }));
  return { ...row, passed: row.passed === 1, answers };
}

// ---- slot progress ----

export interface SlotProgress {
  slotId: string;
  position: number;
  status: SlotStatus;
  dontKnowCount: number;
  confusedCount: number;
}

/** Creates missing rows (status open) for the step's slots at the cat's level. Existing rows are kept. */
export function ensureSlotProgress(db: Db, catId: string, conceptId: string, slotIds: string[]): void {
  const stmt = db.prepare("INSERT OR IGNORE INTO slot_progress (cat_id, concept_id, slot_id, position) VALUES (?, ?, ?, ?)");
  db.transaction(() => slotIds.forEach((slotId, i) => stmt.run(catId, conceptId, slotId, i)))();
}

/** The step's slot rows in slot order. */
export function getSlotProgress(db: Db, catId: string, conceptId: string): SlotProgress[] {
  return db
    .prepare(
      "SELECT slot_id AS slotId, position, status, dont_know_count AS dontKnowCount, confused_count AS confusedCount FROM slot_progress WHERE cat_id = ? AND concept_id = ? ORDER BY position",
    )
    .all(catId, conceptId) as SlotProgress[];
}

export function updateSlot(
  db: Db,
  catId: string,
  conceptId: string,
  slotId: string,
  patch: Partial<Pick<SlotProgress, "status" | "dontKnowCount" | "confusedCount">>,
): void {
  const cur = getSlotProgress(db, catId, conceptId).find((s) => s.slotId === slotId);
  if (!cur) return;
  const next = { ...cur, ...patch };
  db.prepare(
    "UPDATE slot_progress SET status = ?, dont_know_count = ?, confused_count = ? WHERE cat_id = ? AND concept_id = ? AND slot_id = ?",
  ).run(next.status, next.dontKnowCount, next.confusedCount, catId, conceptId, slotId);
}

/** Active notes of one step, oldest first. */
export function listActiveStepEntries(db: Db, catId: string, conceptId: string): NotebookEntryWithSource[] {
  return (
    db.prepare(`${ENTRY_SELECT} WHERE e.cat_id = ? AND e.concept_id = ? AND e.active = 1 ORDER BY e.seq`).all(catId, conceptId) as EntryRow[]
  ).map(toEntry);
}

/** Active notes filed under any of these slots, most recent first: the only notes a question may be answered from. */
export function listActiveSlotEntries(db: Db, catId: string, slotIds: string[], limit = 6): NotebookEntryWithSource[] {
  if (slotIds.length === 0) return [];
  const marks = slotIds.map(() => "?").join(", ");
  return (
    db
      .prepare(`${ENTRY_SELECT} WHERE e.cat_id = ? AND e.active = 1 AND e.slot_id IN (${marks}) ORDER BY e.seq DESC LIMIT ?`)
      .all(catId, ...slotIds, limit) as EntryRow[]
  ).map(toEntry);
}
