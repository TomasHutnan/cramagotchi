# Decisions

One line per decision. Newest last.

- M0: Next.js 16 scaffold with `cacheComponents` turned off; every page reads SQLite or topic files per request, so pages use `dynamic = "force-dynamic"` instead of the static-shell model.
- M0: Mock embeddings are a hashed bag of word stems (256 dims, unit length), so the retrieval gate behaves sensibly offline and in tests.
- M0: `llm.chatJson` takes a per-call `mock` function; each flow (teach, answer) owns its deterministic fake instead of one global mock table.
- M0: In live mode, chat uses `response_format: json_object`, validates with zod and retries once on invalid JSON, then throws.
- M0: `LLM_MODE` defaults to `mock` when unset, so a fresh clone runs without keys.
- M0: Topic validation uses zod for shape plus `checkTopicIntegrity` for cross-references; the correct option must not carry a misconception, and the file name must equal the topic id.
- M0: Topics are read from `../content/topics` (override with `CONTENT_DIR`); commands run from `web/`.
- M0: tsx scripts load `.env.local` via `scripts/load-env.ts` (Node's `process.loadEnvFile`), keeping fs-on-dynamic-path out of the Next bundle.
