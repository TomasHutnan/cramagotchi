import path from "node:path";

export type LlmMode = "mock" | "live";

export interface Env {
  llmMode: LlmMode;
  llmBaseUrl: string;
  llmApiKey: string;
  chatModel: string;
  embedModel: string;
  relevanceThreshold: number;
  databasePath: string;
  contentDir: string;
}

export function getEnv(): Env {
  const e = process.env;
  const mode = (e.LLM_MODE ?? "mock").toLowerCase();
  if (mode !== "mock" && mode !== "live") {
    throw new Error(`LLM_MODE must be "mock" or "live", got "${e.LLM_MODE}"`);
  }
  const threshold = Number(e.RELEVANCE_THRESHOLD ?? "0.55");
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new Error(`RELEVANCE_THRESHOLD must be a number between 0 and 1, got "${e.RELEVANCE_THRESHOLD}"`);
  }
  return {
    llmMode: mode,
    llmBaseUrl: e.LLM_BASE_URL ?? "",
    llmApiKey: e.LLM_API_KEY ?? "",
    chatModel: e.LLM_CHAT_MODEL ?? "deepseek-v4.1-flash",
    embedModel: e.LLM_EMBED_MODEL ?? "bge-m3",
    relevanceThreshold: threshold,
    databasePath: e.DATABASE_PATH ?? "./data/app.db",
    contentDir: e.CONTENT_DIR ?? path.resolve(process.cwd(), "..", "content", "topics"),
  };
}
