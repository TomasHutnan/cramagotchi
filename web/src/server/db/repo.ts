/** Typed repository over plain SQL. Every function takes the db handle, so tests can pass an in-memory one. */
import { randomUUID } from "node:crypto";
import type { Db } from "./index";
import { blobToVector, vectorToBlob } from "./vectors";

export type StepStatus = "locked" | "current" | "passed";
export type MessageRole = "student" | "cat";

export interface Cat {
  id: string;
  name: string;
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
  createdAt: string;
}

export interface NotebookEntry {
  id: string;
  catId: string;
  conceptId: string;
  text: string;
  sourceMessageId: string;
  active: boolean;
  createdAt: string;
}

export interface NotebookEntryWithSource extends NotebookEntry {
  sourceText: string;
}

// ---- cats and progress ----

/** Creates the cat; the first step in `stepIds` becomes current, the rest locked. */
export function createCat(db: Db, name: string, stepIds: string[]): Cat {
  const id = randomUUID();
  const insertProgress = db.prepare("INSERT INTO step_progress (cat_id, concept_id, status) VALUES (?, ?, ?)");
  db.transaction(() => {
    db.prepare("INSERT INTO cats (id, name) VALUES (?, ?)").run(id, name);
    stepIds.forEach((conceptId, i) => insertProgress.run(id, conceptId, i === 0 ? "current" : "locked"));
  })();
  return getCat(db, id)!;
}

export function getCat(db: Db, id: string): Cat | undefined {
  const row = db.prepare("SELECT id, name, created_at AS createdAt FROM cats WHERE id = ?").get(id) as Cat | undefined;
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

export function getStepProgress(db: Db, catId: string, conceptId: string): StepProgress | undefined {
  return getProgress(db, catId).find((p) => p.conceptId === conceptId);
}

export function markSourceSeen(db: Db, catId: string, conceptId: string): void {
  db.prepare("UPDATE step_progress SET source_seen = 1 WHERE cat_id = ? AND concept_id = ?").run(catId, conceptId);
}

// ---- messages ----

export function insertMessage(db: Db, catId: string, conceptId: string, role: MessageRole, text: string): Message {
  const id = randomUUID();
  db.prepare(
    "INSERT INTO messages (id, cat_id, concept_id, role, text, seq) VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM messages))",
  ).run(id, catId, conceptId, role, text);
  return getMessage(db, id)!;
}

const MESSAGE_COLS = "id, cat_id AS catId, concept_id AS conceptId, role, text, created_at AS createdAt";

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
  embedding: number[];
}

export function insertEntries(db: Db, catId: string, conceptId: string, sourceMessageId: string, entries: NewEntry[]): NotebookEntry[] {
  const stmt = db.prepare(
    "INSERT INTO notebook_entries (id, cat_id, concept_id, text, source_message_id, embedding, seq) VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM notebook_entries))",
  );
  const ids = db.transaction(() =>
    entries.map((e) => {
      const id = randomUUID();
      stmt.run(id, catId, conceptId, e.text, sourceMessageId, vectorToBlob(e.embedding));
      return id;
    }),
  )();
  return ids.map((id) => getEntry(db, id)!);
}

interface EntryRow {
  id: string;
  catId: string;
  conceptId: string;
  text: string;
  sourceMessageId: string;
  active: number;
  createdAt: string;
  sourceText: string;
}

const ENTRY_SELECT = `
  SELECT e.id, e.cat_id AS catId, e.concept_id AS conceptId, e.text, e.source_message_id AS sourceMessageId,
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
  const row = db.prepare("SELECT embedding FROM notebook_entries WHERE id = ?").get(id) as { embedding: Buffer } | undefined;
  return row && blobToVector(row.embedding);
}

/** Active entries from all pages with their embeddings: the only notes the cat may answer from. */
export function listActiveEntriesWithEmbeddings(db: Db, catId: string): (NotebookEntryWithSource & { embedding: number[] })[] {
  const rows = db
    .prepare(`${ENTRY_SELECT.replace("e.active,", "e.active, e.embedding,")} WHERE e.cat_id = ? AND e.active = 1 ORDER BY e.seq`)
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
  db.transaction(() => {
    db.prepare(
      "UPDATE step_progress SET status = 'passed', passed_at = COALESCE(passed_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE cat_id = ? AND concept_id = ?",
    ).run(catId, conceptId);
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
  score: number;
  total: number;
  passed: boolean;
  createdAt: string;
  answers: StoredAnswer[];
}

export function insertCheck(
  db: Db,
  c: { catId: string; kind: CheckKind; conceptId: string | null; score: number; total: number; passed: boolean; answers: StoredAnswer[] },
): string {
  const id = randomUUID();
  const ins = db.prepare(
    "INSERT INTO check_answers (check_id, position, question_id, choice, unknown, correct, misconception_id, cited_entry_ids, line) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  db.transaction(() => {
    db.prepare("INSERT INTO checks (id, cat_id, kind, concept_id, score, total, passed) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
      id, c.catId, c.kind, c.conceptId, c.score, c.total, c.passed ? 1 : 0,
    );
    c.answers.forEach((a, i) =>
      ins.run(id, i, a.questionId, a.choice, a.unknown ? 1 : 0, a.correct ? 1 : 0, a.misconceptionId, JSON.stringify(a.citedEntryIds), a.line),
    );
  })();
  return id;
}

export function getCheck(db: Db, id: string): StoredCheck | undefined {
  const row = db
    .prepare("SELECT id, cat_id AS catId, kind, concept_id AS conceptId, score, total, passed, created_at AS createdAt FROM checks WHERE id = ?")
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
