import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { getEnv } from "../env";

export type Db = Database.Database;

/**
 * Local dev database: the schema is created on open. When the schema changes,
 * delete `web/data/app.db` and it is recreated. Section C (M2) adds checks tables.
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS cats (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS step_progress (
  cat_id       TEXT NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
  concept_id   TEXT NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('locked', 'current', 'passed')),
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
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  seq         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_step ON messages (cat_id, concept_id, seq);

CREATE TABLE IF NOT EXISTS notebook_entries (
  id                 TEXT PRIMARY KEY,
  cat_id             TEXT NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
  concept_id         TEXT NOT NULL,
  text               TEXT NOT NULL,
  source_message_id  TEXT NOT NULL REFERENCES messages(id),
  embedding          TEXT NOT NULL,
  active             INTEGER NOT NULL DEFAULT 1,
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  seq                INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS notebook_cat ON notebook_entries (cat_id, concept_id, seq);
`;

export function openDb(file: string): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}

// Survives Next.js dev hot reloads, so we do not open a new handle on every edit.
const g = globalThis as unknown as { __catDb?: Db };

export function getDb(): Db {
  if (!g.__catDb) g.__catDb = openDb(getEnv().databasePath);
  return g.__catDb;
}

/** Tests: start from an empty in-memory database. */
export function resetDbForTests(): Db {
  g.__catDb?.close();
  g.__catDb = openDb(":memory:");
  return g.__catDb;
}
