/** Assignments (TASK8 part 6): a teacher gives the class a topic with a due date. Plain SQL. */
import { randomUUID } from "node:crypto";
import { getSteps, getTopic, localize } from "../content/topics";
import type { Db } from "../db";

export interface Assignment {
  id: string;
  classId: string;
  topicId: string;
  dueDate: string; // YYYY-MM-DD
  createdAt: string;
}

export interface AssignmentProgress extends Assignment {
  topicTitle: string;
  passedSteps: number;
  allSteps: number;
  share: number;
  studentsDone: number;
  students: number;
}

const COLS = "id, class_id AS classId, topic_id AS topicId, due_date AS dueDate, created_at AS createdAt";

export function createAssignment(db: Db, classId: string, topicId: string, dueDate: string): Assignment {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || Number.isNaN(Date.parse(dueDate))) throw new Error("due date must be YYYY-MM-DD");
  if (!getTopic(topicId)) throw new Error(`unknown topic "${topicId}"`);
  const id = randomUUID();
  db.prepare("INSERT INTO assignments (id, class_id, topic_id, due_date) VALUES (?, ?, ?, ?)").run(id, classId, topicId, dueDate);
  return db.prepare(`SELECT ${COLS} FROM assignments WHERE id = ?`).get(id) as Assignment;
}

export function listAssignments(db: Db, classId: string): Assignment[] {
  return db.prepare(`SELECT ${COLS} FROM assignments WHERE class_id = ? ORDER BY created_at DESC, rowid DESC`).all(classId) as Assignment[];
}

/** The newest assignment of the cat's class, or undefined (no class or none given). */
export function latestAssignmentForCat(db: Db, catId: string): (Assignment & { topicTitle: string }) | undefined {
  const a = db
    .prepare(
      `SELECT a.id, a.class_id AS classId, a.topic_id AS topicId, a.due_date AS dueDate, a.created_at AS createdAt
       FROM assignments a JOIN cats k ON k.class_id = a.class_id WHERE k.id = ? ORDER BY a.created_at DESC, a.rowid DESC LIMIT 1`,
    )
    .get(catId) as Assignment | undefined;
  const topic = a && getTopic(a.topicId);
  return a && topic ? { ...a, topicTitle: localize(topic.title) } : undefined;
}

/** How much of the class is done: passed steps of the topic over all steps, for every student in the class. */
export function assignmentProgress(db: Db, a: Assignment): AssignmentProgress {
  const topic = getTopic(a.topicId);
  const stepIds = topic ? getSteps(topic).map((s) => s.id) : [];
  const students = (db.prepare("SELECT COUNT(*) AS n FROM cats WHERE class_id = ?").get(a.classId) as { n: number }).n;
  const marks = stepIds.map(() => "?").join(", ") || "''";
  const perCat = db
    .prepare(
      `SELECT k.id, COUNT(p.concept_id) AS n FROM cats k LEFT JOIN step_progress p ON p.cat_id = k.id AND p.status = 'passed' AND p.concept_id IN (${marks})
       WHERE k.class_id = ? GROUP BY k.id`,
    )
    .all(...stepIds, a.classId) as { n: number }[];
  const passedSteps = perCat.reduce((s, r) => s + r.n, 0);
  const allSteps = students * stepIds.length;
  return {
    ...a,
    topicTitle: topic ? localize(topic.title) : a.topicId,
    passedSteps,
    allSteps,
    share: allSteps === 0 ? 0 : passedSteps / allSteps,
    studentsDone: perCat.filter((r) => stepIds.length > 0 && r.n === stepIds.length).length,
    students,
  };
}

/** "4. 12." */
export function formatDue(dueDate: string): string {
  const [, m, d] = dueDate.split("-").map(Number);
  return `${d}. ${m}.`;
}
