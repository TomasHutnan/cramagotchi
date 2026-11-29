import { createHash } from "node:crypto";
import { getEnv } from "../env";
import type { Db } from "../db";
import { blobToVector, vectorToBlob } from "../db/vectors";
import { llm } from "./client";

/** Mode and model are part of the key, so mock vectors never mix with live ones. */
export function embeddingKey(text: string): string {
  const env = getEnv();
  const model = env.llmMode === "mock" ? "mock" : env.embedModel;
  return createHash("sha256").update(`${env.llmMode}|${model}|${text}`).digest("hex");
}

/** Embeds texts through the database cache: each distinct text is sent to the model once. */
export async function embedTexts(db: Db, texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const keys = texts.map(embeddingKey);
  const get = db.prepare("SELECT vector FROM embedding_cache WHERE key = ?");
  const found = new Map<string, number[]>();
  for (const key of new Set(keys)) {
    const row = get.get(key) as { vector: Buffer } | undefined;
    if (row) found.set(key, blobToVector(row.vector));
  }

  const missing: { key: string; text: string }[] = [];
  keys.forEach((key, i) => {
    if (!found.has(key) && !missing.some((m) => m.key === key)) missing.push({ key, text: texts[i] });
  });
  if (missing.length > 0) {
    const vectors = await llm.embed(missing.map((m) => m.text));
    const put = db.prepare("INSERT OR REPLACE INTO embedding_cache (key, vector) VALUES (?, ?)");
    db.transaction(() => missing.forEach((m, i) => put.run(m.key, vectorToBlob(vectors[i]))))();
    missing.forEach((m, i) => found.set(m.key, vectors[i]));
  }
  return keys.map((k) => found.get(k)!);
}
