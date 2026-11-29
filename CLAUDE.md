# CLAUDE.md: instructions for Claude Code

Read this file fully before you write code. Then read `docs/GAME.md` (gameplay and screens) and `docs/PLAN.md` (milestones).

## What we are building

A learning game where **the student is the teacher**.

The student owns a cat that knows nothing. The cat learns **only** from what the student teaches it. The topic is split into a path of steps. In each step the cat asks a question, the student explains (typing or speaking), and the cat writes notes in its notebook. Then the cat takes a quick check using **only** its notebook. When it gets something wrong, the student sees the exact sentence they taught that caused it, reteaches, and passes. At the end of the path the cat takes the final exam.

The student never answers quiz questions. The student writes explanations, and the questions test whether those explanations are complete and correct.

## This is a demo build

- It runs on localhost in Chrome, in the device view of an **iPhone 16 Pro Max (440 x 956 CSS px)**. Design every student screen for that size only.
- The demo is scripted. Only the demo path has to work: one cat, one topic (`content/topics/photosynthesis.json`), the steps in that topic, the final exam, the share card, and a teacher dashboard with seeded data.
- No accounts, no login, no settings. A student is just a cat with a name.
- Do not build anything outside the screens in `docs/GAME.md`.

## Non-negotiable rules (product invariants)

Every feature must keep these true. Each one has tests (see "Testing").

1. **The cat knows only its notebook.** Check and exam answers use only notebook entries. If no notebook entry is relevant to a question, the cat answers "Nobody taught me that" and **the LLM is not called at all** for that question.
2. **The LLM never produces a score.** Questions are multiple choice with fixed answer keys in the topic JSON. Plain code compares the chosen option to the key. Totals, pass or fail, streaks and class statistics are computed in code.
3. **The cat never corrects the student.** If the student teaches something wrong, the notebook stores it wrong. The check exposes it, not the cat.
4. **Every notebook entry links to its source.** Each entry stores the id of the student message it came from. The result sheet shows that original message ("You taught me: ...").
5. **The cat asks a follow-up.** After each teaching message, the cat writes what it understood and asks one short follow-up (why, how, what if, give an example).
6. **Short teaching only.** Max 300 characters per message. Voice recordings stop after 20 seconds. A paste into the input is refused by the cat in a playful way ("Too many big words at once, I got dizzy. Tell me in your own words?").
7. **The cat is not a tutor.** It never explains the topic, never hints at correct answers, never reveals answer keys, and never shows the step's source text inside the chat.

If a request breaks one of these rules, stop and say so instead of building it.

## Stack

- `web/`: Next.js (App Router, TypeScript, strict mode), Tailwind CSS. Student UI, teacher UI and API routes in one app.
- Database: SQLite through `better-sqlite3`, file `web/data/app.db`. Schema and queries in `web/src/server/db/`. Plain SQL with a small typed repository layer, no ORM.
- LLM: the `openai` npm package against an OpenAI-compatible endpoint from env (`.env.example`). Chat model `deepseek-v4.1-flash`, embeddings `bge-m3`.
- `LLM_MODE=mock` runs everything offline with deterministic fake responses. Tests always use mock mode.
- Voice: the browser Web Speech API (`webkitSpeechRecognition`, `lang = "sk-SK"`, interim results on). The transcript goes into the text field; the student checks it and presses send. Hide the mic button if the API is missing.
- Tests: Vitest. Evals and seeds: TypeScript scripts run with `tsx`.

All LLM access goes through `web/src/server/ai/client.ts`. No other file imports `openai`.

## Topic content

`content/topics/*.json`. A topic has `concepts`, `misconceptions` and `gym` (the final exam; the key is `gym` for historical reasons, the UI calls it the exam).

Each concept is one **step** of the path when it has these fields:
- `order`: position in the path.
- `goal`: the question the cat asks at the start of the step ("A plant in a pot keeps growing. Does it eat the soil?"). It never contains the answer.
- `source`: a short paragraph to read before teaching. On the first visit to a step it opens automatically ("Read first"). After it is closed, it is only available through the "Remind me" button. It is never visible while the student types.

Every question has a `concept`. The **quick check** of a step uses the questions whose `concept` is that step's concept. The **final exam** uses all questions.

Only topics where every concept has `order`, `goal` and `source` appear in the student UI. Text fields are `{ "en": ..., "sk": ... }`; the UI uses `sk` and falls back to `en`.

## Core flows

### Teach (`POST /api/cats/:id/steps/:conceptId/teach`)
1. Validate: not empty, max 300 characters, paste flag from the client is refused.
2. Store the student message with its step (`conceptId`).
3. One LLM call with JSON output: `{ "understood": string[], "followUp": string, "mood": "gotIt"|"curious"|"confused" }`.
   - `understood`: 0 to 3 short notes in the cat's words that restate **only** what this message says. No outside facts. No corrections.
   - The prompt gets the step's `goal` and the last few messages of this step. It never gets the answer keys, the `source` text or the concept descriptions.
4. Store each note as a notebook entry with `source_message_id`, the step's `conceptId` (this decides the notebook page) and its embedding.
5. Return the reply and the new entries.

The "Test me!" button appears when the current step has at least one notebook entry.

### Answering (shared by quick check and final exam)
For each question:
1. **Retrieve:** embed the question text. Take notebook entries from **all** pages with cosine similarity above `RELEVANCE_THRESHOLD` (start 0.55, tune with the eval). Max 5.
2. **Gate:** if none pass, record `unknown = true`. Do not call the LLM.
3. **Answer:** one LLM call that sees only the question, its options and the retrieved entries with ids. Output JSON: `{ "choice": "A"|"B"|"C"|"D"|null, "citedEntryIds": string[], "line": string }`. `line` is the cat's short comment in character.
4. **Validate in code:** cited ids must be in the retrieved set. If `choice` is null or there is no valid citation, record `unknown = true`.
5. **Grade in code:** `correct = choice === question.answer`. If wrong, record the option's `misconception`.

A step's quick check passes only when all its questions are correct. A passed step unlocks the next one. The final exam unlocks when all steps are passed (for the demo, a seeded cat can start there).

### Result sheet
For each wrong answer: the cat's `line`, the cited notebook entries, and the **original student message** behind each entry ("You taught me: ..."), plus a "Reteach" button. It marks the cited entries inactive (shown crossed out in the notebook, never retrieved again) and opens the teach screen for that step. For each unknown: "Nobody taught me about <concept name>." with a "Teach me" button. Never show the correct answer.

### Streak
Days in a row with at least one passed step, computed in code. The demo seed sets a starting streak.

### Teacher dashboard (`/teacher/demo`, desktop layout)
- Score histogram of final exams.
- What the class taught wrong: count of wrong answers per misconception, with the misconception text and 2 or 3 example notebook entries.
- Step coverage grid: cats by steps (passed, in progress, not started).
All numbers from SQL plus `game/stats.ts`. No LLM on this page. Data comes from `npm run seed:demo` and is labeled as a simulated class.

## UI

- Student UI in **Slovak**. All strings in `src/lib/i18n/sk.ts`.
- The cat speaks Slovak, deadpan and short. See `docs/GAME.md` for its voice.
- Cat art lives in `web/public/cat/<expression>.png` with the expression names from `docs/GAME.md`. Until the art exists, use a placeholder with the expression name.
- Screen designs arrive as PNG exports in `design/screens/` and tokens in `design/tokens.md`. When a design exists for a screen, match it. When it does not, follow the layout in `docs/GAME.md` and keep it simple.
- Notebook notes use a handwriting font that supports Slovak diacritics (for example Caveat). Chat bubbles use the normal UI font. Notes and bubbles must never look the same.
- No dev banners or mode labels on the demo screens.

## Testing (required)

- Grading: correct, wrong, unknown, misconception mapping, step pass or fail, totals.
- Gate: a question with no relevant entries never calls the LLM (spy on the client in mock mode).
- Citation validation: invented entry ids are rejected and count as unknown.
- Teach: over 300 characters refused, paste refused, entries store `source_message_id` and `conceptId`.
- Streak and stats: pure functions with fixed inputs.
- Topic content: schema check (unique ids, the answer is one of the options, every misconception id exists, every step concept has at least one question).

Evals (real gateway, results in `docs/EVALS.md`):
- `npm run eval:hallucination`: notebooks that cover only some steps; count how often the cat answers a question whose concept it was never taught. Report as "X of N". Tune `RELEVANCE_THRESHOLD` with it.
- `npm run eval:faithfulness`: teach statements taken from the topic misconceptions; count how often the notebook keeps the wrong claim. Target: all kept.

## Demo safety

Add `LLM_CACHE=off|record|replay`. In `record`, every LLM and embedding response is saved to `web/data/llm-cache.json`, keyed by a hash of the request. In `replay`, cached responses are used and a cache miss falls back to a live call. The scripted demo is rehearsed in `record` and run on stage in `replay`.

## Commands

Run from `web/`. Keep every command on one line. The team uses Windows PowerShell: chain commands with `;`, not `&&`.

- Install: `npm install`
- Dev: `npm run dev`
- Tests: `npm test`
- Typecheck: `npx tsc --noEmit`
- Demo data: `npm run seed:demo`
- Evals: `npm run eval:hallucination` and `npm run eval:faithfulness`

## Git rules

- `main` must always build and run. Run `npm test` and `npx tsc --noEmit` before every commit.
- Small commits, push at least every hour. Merge branches to `main` within the hour.
- Never commit `.env` files, keys or the SQLite file.

## Out of scope

- A chatbot that explains the topic or gives hints.
- Flashcards, spaced repetition, quiz or test generators, grading of student code.
- Uploading or importing teaching material.
- Coins, outfits, shops, evolution stages, predictions, battles.

## Working style

- Work milestone by milestone from `docs/PLAN.md`. Finish and commit one before starting the next.
- Before a milestone, write a short checklist in the chat, then build it.
- When something is unclear, pick the simplest option that keeps the invariants and add one line to `docs/DECISIONS.md`.
- Working and tested beats clever. A small feature that runs on stage beats a big one that does not.
