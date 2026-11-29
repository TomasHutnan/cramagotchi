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
- Migration: `en.ts` removed; the student UI is Slovak only, all strings in `sk.ts`. Topic text still falls back to `en` via `localize`.
- Migration: step fields must be all set or all missing on a concept; a partial set is an integrity error, not a silent "hidden" topic.
- Migration: the DB schema is created on open (`CREATE TABLE IF NOT EXISTS`); schema changes in dev mean deleting `web/data/app.db`. Embeddings are stored as JSON text.
- Migration: `messages` and `notebook_entries` carry a global `seq` column for stable ordering within the same millisecond.
- Migration: the LLM mode is logged once on the server (`[llm] LLM_MODE=...`), never shown on screen.
- Migration: mock teach notes are the student's first sentence; follow-ups rotate by the number of cat replies already in the step.
- Repo: `PRIVATE-*.md` is git-ignored (pitch notes are marked "do not put in the repo").
- M1: the current cat id lives in a `catId` cookie (set by `POST /api/cats`), so server pages redirect `/` to `/path` on reload.
- M1: teach refusal order is locked, pasted, empty, too long; refusals return 422 (403 for a locked step) with the cat's line and store nothing.
- M1: the 300-character limit is checked in `teach()` (not only in the zod body), so a too-long message gets the dizzy reply.
- M1: the chat is rebuilt from messages plus notebook entries joined on `source_message_id`; no extra link column for cat replies.
- M1: passed steps stay tappable on the path (reteach is allowed); locked steps are not links.
- M1: after a pasted or too-long refusal the field is cleared, so the student restarts in their own words.
- M1: Caveat comes from `@fontsource/caveat` (served locally, latin-ext), so the app needs no network for fonts.
- M1: React effects use block bodies; Chrome's `scrollIntoView` now returns a Promise, which crashed React when returned as an effect cleanup.
- Fixes: the teach screen is header (shrink-0) / chat (only scroll container) / footer (shrink-0); with messages the header is a 64 px cat plus a one-line goal that expands on tap.
- Fixes: cat names are saved with the first letter capitalized (`formatCatName`), the rest as typed.
- Fixes: mock follow-ups rotate by all cat replies in the step, not by the 6-message history window (they got stuck after 3 turns).
- Fixes: `devIndicators: false` in `next.config.ts`.
- Live: retries are our own (SDK `maxRetries: 0`): one retry on network errors and 5xx inside a call, plus one retry on empty or invalid output; 4xx are never retried.
- Live: if the gateway rejects `response_format` (400), the client drops it for the rest of the process.
- Live: requests send a generic `User-Agent: teach-the-cat/0.1`; `LLM_USER_AGENT` overrides it when a proxy blocks it.
- Live: `chatJson` takes a `kind` (for the log line) and a required `temperature` (teach 0.3, answering 0 in M2).
- Live: embeddings are normalized, stored as Float32 blobs and cached in `embedding_cache` by sha256 of (mode, model, text).
- Live: `PRAGMA user_version` holds the schema version; a mismatch drops and recreates the dev tables (no migrations, dev data only).
- Live: the client's live path is tested offline against a fake OpenAI-compatible server on 127.0.0.1 (no network, no key).
