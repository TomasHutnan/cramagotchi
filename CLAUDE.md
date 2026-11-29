# CLAUDE.md: instructions for Claude Code

Read this file fully before you write code. Then read `docs/DIALOGUE.md` (how teaching works), `docs/GAME.md` (gameplay and screens), `docs/PLAN.md` (milestones) and `docs/PARALLEL.md` (three sessions work at the same time; follow its commit and merge rules).

## What we are building

A learning game where **the student is the teacher**.

The student owns a cat that knows nothing. The cat learns **only** from what the student teaches it. The topic is a path of steps. In each step the cat asks a few short questions (slots), the student explains by typing or speaking, and the cat writes notes in its notebook. Then the cat takes a quick check using **only** its notebook. When it gets something wrong, the student sees the exact sentence they taught that caused it, reteaches, and passes. At the end of the path the cat takes the final exam.

The student never answers quiz questions. The student explains, and the questions test whether those explanations hold up.

## This is a demo build

- It runs on localhost in Chrome, in the device view of an **iPhone 16 Pro Max (440 x 956 CSS px)**. Design every student screen for that size only.
- The demo is scripted. Only the demo path has to work: one cat (Lea), two topics (photosynthesis for school, MQTT for university IoT), their steps, the final exam with a grade and a diploma, a class leaderboard, and the teacher app (desktop) with a seeded class.
- No accounts, no login, no settings. A student is a cat with a name and a grade level.
- Do not build anything outside the screens in `docs/GAME.md`.

## Non-negotiable rules (product invariants)

Every feature must keep these true. Each one has tests.

1. **The cat knows only its notebook.** Each question uses only the active notes filed under its slots. If there are none, the cat answers "Nobody taught me that" and **the LLM is not called at all**.
2. **The LLM never produces a score.** Questions are multiple choice with fixed answer keys. Plain code compares the chosen option to the key. Pass or fail, totals, streaks and class statistics are computed in code.
3. **The cat never corrects the student.** A wrong claim is stored as a wrong note. The quick check exposes it, not the cat.
4. **Every note links to its source.** Each note stores the id of the student message it came from. The result sheet shows that raw message ("Toto mám od teba: ...").
5. **The cat's questions come from the content.** The cat asks the authored slot questions, probes and lines from `content/cat-lines.json`. The LLM never writes the cat's questions and never decides the flow. Code runs the conversation (see `docs/DIALOGUE.md`).
6. **Short teaching only.** Max 300 characters per message, voice stops after 20 seconds, a paste is refused with the cat's dizzy line.
7. **The cat is not a tutor.** It never explains, never hints at correct answers, never reveals answer keys, and never shows the step's source text inside the chat.

If a request breaks one of these rules, stop and say so instead of building it.

## Stack

- `web/`: Next.js (App Router, TypeScript, strict mode), Tailwind CSS. Student UI, teacher UI and API routes in one app.
- Database: SQLite through `better-sqlite3`, file `web/data/app.db`. Schema and queries in `web/src/server/db/`. Plain SQL with a small typed repository layer, no ORM.
- LLM: the `openai` npm package against the OpenAI-compatible gateway from `web/.env.local`. Chat model `deepseek-v4.1-flash`. Embeddings are no longer used by the app.
- `LLM_MODE=mock` runs everything offline with deterministic fake responses. Tests always use mock mode.
- Voice: the browser Web Speech API (`webkitSpeechRecognition`, `lang = "sk-SK"`, interim results on). The transcript goes into the text field; the student checks it and presses send. Hide the mic if the API is missing.
- Tests: Vitest. Evals and seeds: TypeScript scripts run with `tsx`.

All LLM access goes through `web/src/server/ai/client.ts`. No other file imports `openai`.

## Content

- `content/subjects.json`: the subjects (Biológia, Internet vecí, plus greyed ones) and coming-soon topics.
- `content/topics/iot-mqtt.json` (until TASK7 part 1: `content/pending/`): university IoT (MQTT), same model, with an optional `code` field on slots and questions.
- `content/topics/photosynthesis.json`: steps (concepts) with `order`, `goal`, `source`, `slots`, optional per-level wording; misconceptions; the quick checks (`checks`: one question per slot, so each slot's notes are tested on their own); the exam (`gym`, key kept for historical reasons) with questions mapped to `slots` and optional `levels`. Full model in `docs/DIALOGUE.md`.
- `content/cat-lines.json`: everything the cat says that is not a slot question.
- `content/evals/classifier-cases.json`: labeled test messages for the classifier eval.
- Levels: `younger`, `older` (default), `advanced`, `university`. The cat's level decides wording, slots, reading text and exam questions. If a topic does not have the cat's level, it uses its highest level.
- Text fields are `{ "en": ..., "sk": ... }`; the UI uses `sk` and falls back to `en`.

## Core flows

### Teach (`POST /api/cats/:id/steps/:conceptId/teach`)
1. Validate: not empty, max 300 characters, paste flag refused, the step is `current` or `passed`.
2. Store the raw student message.
3. Classify it (one LLM call, `docs/DIALOGUE.md`), apply the deterministic overrides, post-process notes with `notes.ts`.
4. Store notes under their slots, handle retractions, update `slot_progress`.
5. Build the reply from the state machine and the line pools. Return it.

`POST /api/cats/:id/steps/:conceptId/skip` skips the current slot.

### Answering (quick check and final exam)
For each question at the cat's level: take the active notes filed under the question's slots; if none, `unknown` without an LLM call; otherwise one LLM call that sees only the question, its options and those notes; validate citations in code; grade in code. A step is `passed` when all its questions are correct, and `done` when it was checked with errors. Any finished check unlocks the next step. Details in `docs/DIALOGUE.md` ("Progression").

### Final exam and diploma
Available when every step is `passed` or `done`. It uses everything the cat still remembers, wrong notes included. The grade (1 to 5) is computed in code from the score; retakes are allowed and the best grade counts. The first finished exam unlocks the next topic of the subject. The diploma shows the grade and can be shared as a PNG.

### Forgetting
A slot whose newest note is 7 or more days old is forgotten: it counts as empty in checks and the exam, and the cat asks it again. A topic with a finished exam does not forget. Details in `docs/DIALOGUE.md` ("Forgetting").

### Result sheet
Wrong answers show "Toto mám od teba: '...'" with the raw messages and a reteach button that crosses out the cited notes and reopens their slots. Unknown answers show "Na toto mi nikto neodpovedal:" with the slot question. Never show the correct answer.

### Streak
Days in a row with at least one passed step, computed in code. The demo seed sets a starting streak.

### Teacher app (`/teacher`, desktop, 1440 wide)
Overview (KPIs, exam histogram, what the class taught wrong, "for tomorrow", coverage heatmap), students, student detail with the cat's notebook, the class's misconceptions, questions, assignments. All numbers from SQL plus `game/stats.ts`. No LLM on these pages. Seeded by `npm run seed:demo` with a class labeled as simulated; cats created in the app join that class, so live work shows up. Full spec in `TASK8.md` and `docs/GAME.md`.

### Leaderboard (`/leaderboard`, student)
Class ranking by steps passed this week or by streak. Never exam scores. The student is hidden from others until they opt in.

## UI

- Student UI in **Slovak**. All strings in `src/lib/i18n/sk.ts`.
- The cat is feminine in Slovak ("naučila som sa"). The student is never addressed with gendered verb forms.
- Cat art: `web/public/cat/<expression>.png` with the names from `docs/GAME.md`; a placeholder until the art exists.
- Screen designs arrive as PNG exports in `design/screens/` and tokens in `design/tokens.md`. Match them when they exist; otherwise follow `docs/GAME.md`.
- Notes use a handwriting font with Slovak diacritics (for example Caveat). Chat bubbles use the normal UI font.
- No dev banners, badges or mode labels on screens (`devIndicators: false`).

## Testing (required)

- Content schema: ids unique, answers valid, misconceptions exist, slots referenced by questions exist in the same concept, at every level every slot has exactly one check question of that level, and at every level every slot is covered by at least one exam question of that level.
- Dialogue state machine (`game/dialogue.ts`, pure): every kind, probes, skip, retraction reopening a slot, readiness, the "?" override.
- Notes post-processing (`game/notes.ts`).
- Teach API: length and paste refusals, raw message stored unchanged, notes store `source_message_id` and `slot_id`.
- Gate: a question whose slots have no active notes never calls the LLM (spy on the client).
- Citation validation and grading: correct, wrong, unknown, misconception mapping, step pass or fail.
- Streak and stats: pure functions.

Evals (live gateway, results in `docs/EVALS.md`): `npm run eval:classifier` and `npm run eval:leak` (see `docs/DIALOGUE.md`).

## Demo safety

`LLM_CACHE=off|record|replay`. In `record`, every LLM response is saved to `web/data/llm-cache.json`, keyed by a hash of the request. In `replay`, cached responses are used and a miss falls back to a live call. Rehearse in `record`, run on stage in `replay`.

## Commands

Run from `web/`. One line per command. The team uses Windows PowerShell: chain with `;`, not `&&`.

- Install: `npm install`
- Dev: `npm run dev`
- Tests: `npm test`
- Typecheck: `npx tsc --noEmit`
- Model check: `npm run llm:check`
- Demo data: `npm run seed:demo`
- Evals: `npm run eval:classifier` and `npm run eval:leak`

## Git rules

- `main` must always build and run. Run `npm test` and `npx tsc --noEmit` before every commit.
- Small commits, push at least every hour. Merge branches to `main` within the hour.
- Never commit `.env` files, keys or the SQLite file.

## Out of scope

- A chatbot that explains the topic or gives hints.
- Flashcards and card decks, quiz or test generators, grading of student code. (The cat forgetting its notes is in scope; see "Forgetting".)
- Uploading or importing teaching material. Logins and accounts.
- Coins, outfits, shops, evolution stages, predictions, battles.

## Working style

- Work task by task (`TASK*.md`) and milestone by milestone (`docs/PLAN.md`). Commit after each.
- Before a task, write a short checklist in the chat, then build it.
- When something is unclear, pick the simplest option that keeps the invariants and add one line to `docs/DECISIONS.md`.
- Working and tested beats clever. A small feature that runs on stage beats a big one that does not.
