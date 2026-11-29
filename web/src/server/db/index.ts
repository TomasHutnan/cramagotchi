import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { getEnv } from "../env";

export type Db = Database.Database;

/**
 * Local dev database: the schema is created on open. When SCHEMA_VERSION changes, the old tables are
 * dropped and recreated (dev data only, no migrations). Section C (M2) adds checks tables.
 */
export const SCHEMA_VERSION = 11;
const TABLES = [
  "send_backs", "class_topic_level", "settings", "assignments", "slot_progress", "check_answers", "checks", "embedding_cache", "notebook_entries", "messages", "step_progress", "cats", "classes",
];

const SCHEMA = `
-- A school class (TASK8). The demo class "8b" is written by the seed and labeled as simulated.
CREATE TABLE IF NOT EXISTS classes (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  subject    TEXT NOT NULL,
  simulated  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cats (
  id                  TEXT PRIMARY KEY,
  name                TEXT NOT NULL,
  level               TEXT NOT NULL DEFAULT 'older' CHECK (level IN ('younger', 'older', 'advanced', 'university')),
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  class_id            TEXT REFERENCES classes(id) ON DELETE SET NULL,
  seeded              INTEGER NOT NULL DEFAULT 0,
  student_label       TEXT,
  leaderboard_opt_in  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS assignments (
  id          TEXT PRIMARY KEY,
  class_id    TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  topic_id    TEXT NOT NULL,
  due_date    TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS step_progress (
  cat_id       TEXT NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
  concept_id   TEXT NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('locked', 'current', 'passed', 'done')),
  source_seen  INTEGER NOT NULL DEFAULT 0,
  passed_at    TEXT,
  PRIMARY KEY (cat_id, concept_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id          TEXT PRIMARY KEY,
  cat_id      TEXT NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
  concept_id  TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('student', 'cat')),
  text        TEXT NOT NULL,
  slot_id     TEXT,
  kind        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  seq         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_step ON messages (cat_id, concept_id, seq);

CREATE TABLE IF NOT EXISTS notebook_entries (
  id                 TEXT PRIMARY KEY,
  cat_id             TEXT NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
  concept_id         TEXT NOT NULL,
  slot_id            TEXT,
  text               TEXT NOT NULL,
  source_message_id  TEXT NOT NULL REFERENCES messages(id),
  embedding          BLOB,
  active             INTEGER NOT NULL DEFAULT 1,
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  seq                INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS notebook_cat ON notebook_entries (cat_id, concept_id, seq);

-- Embeddings by hash of (mode, model, text): question texts and repeated notes are embedded once.
CREATE TABLE IF NOT EXISTS embedding_cache (
  key     TEXT PRIMARY KEY,
  vector  BLOB NOT NULL
);

-- One row per slot of a step at the cat's level, created when the step becomes current.
CREATE TABLE IF NOT EXISTS slot_progress (
  cat_id           TEXT NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
  concept_id       TEXT NOT NULL,
  slot_id          TEXT NOT NULL,
  position         INTEGER NOT NULL,
  status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'probing', 'answered', 'skipped')),
  dont_know_count  INTEGER NOT NULL DEFAULT 0,
  confused_count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (cat_id, concept_id, slot_id)
);

-- A quick check of one step ('step') or the final exam ('exam'). Totals are computed in code.
CREATE TABLE IF NOT EXISTS checks (
  id          TEXT PRIMARY KEY,
  cat_id      TEXT NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('step', 'exam')),
  concept_id  TEXT,
  topic_id    TEXT NOT NULL DEFAULT 'photosynthesis',
  score       INTEGER NOT NULL,
  grade       INTEGER CHECK (grade BETWEEN 1 AND 5),
  level       TEXT,
  total       INTEGER NOT NULL,
  passed      INTEGER NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- The teacher's material level for a class and topic (TASK11 part 2).
CREATE TABLE IF NOT EXISTS class_topic_level (
  class_id  TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  topic_id  TEXT NOT NULL,
  level     TEXT NOT NULL,
  PRIMARY KEY (class_id, topic_id)
);

-- "Pošli späť na opravu" (TASK11 part 4): one row per student sent back.
CREATE TABLE IF NOT EXISTS send_backs (
  class_id          TEXT NOT NULL,
  misconception_id  TEXT NOT NULL,
  cat_id            TEXT NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
  concept_id        TEXT NOT NULL,
  created_at        TEXT NOT NULL
);

-- App settings, for example the debug clock offset (TASK7 part 4).
CREATE TABLE IF NOT EXISTS settings (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS check_answers (
  check_id          TEXT NOT NULL REFERENCES checks(id) ON DELETE CASCADE,
  position          INTEGER NOT NULL,
  question_id       TEXT NOT NULL,
  choice            TEXT,
  unknown           INTEGER NOT NULL,
  correct           INTEGER NOT NULL,
  misconception_id  TEXT,
  cited_entry_ids   TEXT NOT NULL,
  line              TEXT NOT NULL,
  PRIMARY KEY (check_id, question_id)
);
`;

export function openDb(file: string): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  if (db.pragma("user_version", { simple: true }) !== SCHEMA_VERSION) {
    db.pragma("foreign_keys = OFF");
    for (const t of TABLES) db.exec(`DROP TABLE IF EXISTS ${t}`);
    db.pragma("foreign_keys = ON");
    db.pragma(`user_version = ${SCHEMA_VERSION}`);
  }
  db.exec(SCHEMA);
  return db;
}

// Survives Next.js dev hot reloads, so we do not open a new handle on every edit.
// A schema change during a dev session reopens the handle, so a hot reload never runs on old tables.
const g = globalThis as unknown as { __catDb?: Db; __catDbVersion?: number };

export function getDb(): Db {
  if (!g.__catDb || g.__catDbVersion !== SCHEMA_VERSION) {
    g.__catDb?.close();
    g.__catDb = openDb(getEnv().databasePath);
    g.__catDbVersion = SCHEMA_VERSION;
  }
  return g.__catDb;
}

/** Tests: start from an empty in-memory database. */
export function resetDbForTests(): Db {
  g.__catDb?.close();
  g.__catDb = openDb(":memory:");
  g.__catDbVersion = SCHEMA_VERSION; // so getDb() in route handlers uses this handle
  return g.__catDb;
}
