/**
 * Debug menu actions (TASK4). Plain DB operations, so tests can run them on an in-memory database.
 * Everything they create keeps the invariants: every note has a stored student message as its source.
 */
import { ensureOpening } from "../ai/teach";
import { levelIn, slotsFor } from "../content/levels";
import { DEMO_TOPIC_ID, findStep, getSteps, getTopic, getVisibleTopics, type Level } from "../content/topics";
import type { Db } from "../db";
import * as repo from "../db/repo";
import { loadSlots, startTopic } from "../dialogueState";
import { formatCatName } from "../game/names";
import { tidyNote } from "../game/notes";
import { nowIso } from "../clock";
import { debugAnswer, type AnswerVariant } from "./answers";

export type FillMode = "none" | "correct" | "wrong";

function hasColumn(db: Db, table: string, column: string): boolean {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === column);
}

/** Explicit order, so the notes go before the messages they point to. */
function deleteCatData(db: Db, catId: string): void {
  db.prepare("DELETE FROM check_answers WHERE check_id IN (SELECT id FROM checks WHERE cat_id = ?)").run(catId);
  db.prepare("DELETE FROM checks WHERE cat_id = ?").run(catId);
  db.prepare("DELETE FROM notebook_entries WHERE cat_id = ?").run(catId);
  db.prepare("DELETE FROM messages WHERE cat_id = ?").run(catId);
  db.prepare("DELETE FROM slot_progress WHERE cat_id = ?").run(catId);
  db.prepare("DELETE FROM step_progress WHERE cat_id = ?").run(catId);
  db.prepare("DELETE FROM cats WHERE id = ?").run(catId);
}

/** Deletes every cat and all its data. Seeded class cats (TASK8), once that column exists, are kept. */
export function resetEverything(db: Db): number {
  const where = hasColumn(db, "cats", "seeded") ? "WHERE seeded = 0" : "";
  const ids = (db.prepare(`SELECT id FROM cats ${where}`).all() as { id: string }[]).map((r) => r.id);
  db.transaction(() => ids.forEach((id) => deleteCatData(db, id)))();
  return ids.length;
}

/**
 * Deletes this cat's messages, notes, slot progress and step checks for one step; recreates the slots
 * as open at the cat's level and marks the reading sheet unseen. Other steps and other cats are untouched.
 */
export function resetStep(db: Db, catId: string, conceptId: string): void {
  const cat = repo.getCat(db, catId);
  const found = findStep(conceptId);
  if (!cat || !found) return;
  const { step } = found;
  db.transaction(() => {
    db.prepare("DELETE FROM check_answers WHERE check_id IN (SELECT id FROM checks WHERE cat_id = ? AND concept_id = ?)").run(catId, conceptId);
    db.prepare("DELETE FROM checks WHERE cat_id = ? AND concept_id = ?").run(catId, conceptId);
    db.prepare("DELETE FROM notebook_entries WHERE cat_id = ? AND concept_id = ?").run(catId, conceptId);
    db.prepare("DELETE FROM messages WHERE cat_id = ? AND concept_id = ?").run(catId, conceptId);
    db.prepare("DELETE FROM slot_progress WHERE cat_id = ? AND concept_id = ?").run(catId, conceptId);
    db.prepare("UPDATE step_progress SET source_seen = 0 WHERE cat_id = ? AND concept_id = ?").run(catId, conceptId);
    repo.ensureSlotProgress(db, catId, conceptId, slotsFor(step, levelIn(found.topic, cat.level)).map((s) => s.id));
  })();
}

export function newCat(db: Db, name: string, level: Level): repo.Cat {
  const cat = repo.createCat(db, formatCatName(name.trim() || "Lea"), [], level);
  for (const topic of getVisibleTopics()) startTopic(db, cat.id, topic);
  return cat;
}

/**
 * "Inject": writes the note without an LLM call. A student message (kind `debug`) with the answer text,
 * a note under the slot with that message as its source, and the slot becomes answered.
 */
export function injectAnswer(db: Db, catId: string, conceptId: string, slotId: string, variant: AnswerVariant): repo.NotebookEntry | undefined {
  const cat = repo.getCat(db, catId);
  const step = findStep(conceptId)?.step;
  const text = debugAnswer(slotId, variant);
  if (!cat || !step || !text || !step.slots.some((s) => s.id === slotId)) return undefined;
  ensureOpening(db, catId, conceptId, loadSlots(db, cat, step));
  return db.transaction(() => {
    const msg = repo.insertMessage(db, catId, conceptId, "student", text, { slotId, kind: "debug" });
    const [entry] = repo.insertEntries(db, catId, conceptId, msg.id, [{ text: tidyNote(text), slotId }]);
    repo.updateSlot(db, catId, conceptId, slotId, { status: "answered" });
    return entry;
  })();
}

/** Resets the step, then injects every slot at the cat's level, so the step holds exactly these notes. */
function fillStep(db: Db, cat: repo.Cat, conceptId: string, variant: AnswerVariant): void {
  const { topic, step } = findStep(conceptId)!;
  resetStep(db, cat.id, conceptId);
  for (const slot of slotsFor(step, levelIn(topic, cat.level))) injectAnswer(db, cat.id, conceptId, slot.id, variant);
}

function setStatus(db: Db, catId: string, conceptId: string, status: repo.StepStatus): void {
  db.prepare(
    `UPDATE step_progress SET status = ?,
       passed_at = CASE WHEN ? = 'passed' THEN COALESCE(passed_at, ?) ELSE NULL END
     WHERE cat_id = ? AND concept_id = ?`,
  ).run(status, status, nowIso(db), catId, conceptId);
}

/**
 * "Go to step N" (1-based): earlier steps passed (filled with notes unless `fill` is none), step N current
 * with fresh open slots, later steps locked and empty. N = steps + 1 passes every step (the final exam).
 */
export function goToStep(db: Db, catId: string, n: number, fill: FillMode, topicId: string = DEMO_TOPIC_ID): boolean {
  const cat = repo.getCat(db, catId);
  const topic = getTopic(topicId);
  if (!cat || !topic) return false;
  startTopic(db, catId, topic);
  const steps = getSteps(topic);
  const level = levelIn(topic, cat.level);
  if (!Number.isInteger(n) || n < 1 || n > steps.length + 1) return false;
  db.transaction(() => {
    steps.forEach((step, i) => {
      if (i < n - 1) {
        if (fill !== "none") fillStep(db, cat, step.id, fill);
        else repo.ensureSlotProgress(db, catId, step.id, slotsFor(step, level).map((s) => s.id));
        setStatus(db, catId, step.id, "passed");
      } else {
        resetStep(db, catId, step.id);
        setStatus(db, catId, step.id, i === n - 1 ? "current" : "locked");
      }
    });
  })();
  return true;
}

/** "Go to final exam": every step passed, filled as chosen. */
export function goToExam(db: Db, catId: string, fill: FillMode, topicId: string = DEMO_TOPIC_ID): boolean {
  const topic = getTopic(topicId);
  return topic ? goToStep(db, catId, getSteps(topic).length + 1, fill, topicId) : false;
}

/** Switches the level and rebuilds the current step's slots: open, or answered where an active note exists. */
export function setLevel(db: Db, catId: string, level: Level): void {
  if (!repo.getCat(db, catId)) return;
  db.prepare("UPDATE cats SET level = ? WHERE id = ?").run(level, catId);
  const current = repo.getProgress(db, catId).find((p) => p.status === "current");
  const found = current && findStep(current.conceptId);
  if (!found) return;
  const { step } = found;
  db.transaction(() => {
    db.prepare("DELETE FROM slot_progress WHERE cat_id = ? AND concept_id = ?").run(catId, step.id);
    repo.ensureSlotProgress(db, catId, step.id, slotsFor(step, level).map((s) => s.id));
    const withNotes = new Set(repo.listActiveStepEntries(db, catId, step.id).map((e) => e.slotId));
    for (const s of slotsFor(step, level)) if (withNotes.has(s.id)) repo.updateSlot(db, catId, step.id, s.id, { status: "answered" });
  })();
}
