# CLAUDE.md: instructions for Claude Code

Read this file fully before you write code. Then read `docs/PLAN.md`.

## What we are building

A learning game where **the student is the teacher**.

Each student owns a creature that knows nothing. The creature knows **only** what the student teaches it. Then the creature fights "gyms" (fixed question sets on a topic) and can answer **only** from its notebook. When it loses, the student sees the exact sentence they taught that caused the loss, fixes the teaching, and wins.

- Learning science: learning by teaching (the "protege effect", Betty's Brain, LLM protege studies). Teaching forces understanding.
- Audience: school students (age 12+) up to university. The jury includes a middle school student, so every screen must make sense to a 12-year-old without explanation.
- Hackathon: TELIT hackathon Kosice, Challenge 1 "AI in Education: Raising the Bar". Judges: two KPI TUKE professors (programming education, automated assessment, IoT), one AI-in-schools expert (ethics, privacy, AI literacy), one middle school student.

Judging criteria: wow factor, educational value, working demo, practical applicability, **handling of hallucinations and misuse**.

## Non-negotiable rules (product invariants)

Every feature must keep these true. Each one has tests (see "Testing").

1. **The creature knows only its notebook.** Gym answers use only notebook entries. If no notebook entry is relevant, the creature answers "Nobody taught me that" and **the LLM is not called at all** for that question.
2. **The LLM never produces a score.** Gym questions are multiple choice with fixed answer keys in `content/topics/*.json`. Plain code compares the chosen option to the key. Totals, percentages, stages and class statistics are computed in code.
3. **The creature never corrects the student.** If the student teaches something wrong, the notebook stores it wrong. Faithful wrongness is the whole point: the battle exposes it, not the creature.
4. **Every notebook entry links to its source.** Each entry stores the id of the student message it came from. The loss screen shows that original message.
5. **The creature asks "why" or "how".** After each teaching message, the creature writes what it understood into the notebook and asks one short follow-up question (why, how, what if, give an example).
6. **Short teaching only.** A teaching message has a max of 300 characters. Longer input or a detected paste gets a playful refusal from the creature ("Too many big words at once, I got dizzy. Tell me in your own words?"). This blocks pasting a ChatGPT answer.
7. **The creature is not a tutor.** It never explains the topic, never gives hints about correct answers, and never reveals answer keys. It is curious and a bit dumb.
8. **Privacy by default.** No real names, emails or ages. A student is a nickname plus a class code. The teacher sees nicknames, notebooks and aggregates. No data leaves our server except the LLM calls, which contain only teaching text.

If a request or an idea breaks one of these rules, stop and say so instead of building it.

## Stack

- `web/`: Next.js (App Router, TypeScript, strict mode), Tailwind CSS. One app for the student UI, the teacher UI and the API routes.
- Database: SQLite through `better-sqlite3`, one file at `web/data/app.db`. Schema and queries in `web/src/server/db/`. Use plain SQL with a small typed repository layer, not an ORM.
- LLM: the `openai` npm package against an OpenAI-compatible endpoint. Base URL, key and model names come from env (see `.env.example`). The hackathon gateway (PERUN/TELIT) offers `deepseek-v4.1-flash` for chat and `bge-m3` for embeddings.
- `LLM_MODE=mock` must make the whole app run without network, with deterministic fake responses. Tests always run in mock mode.
- Tests: Vitest. Evals: plain TypeScript scripts run with `tsx`.
- Package manager: npm.

All LLM access goes through one module: `web/src/server/ai/client.ts`. No other file imports `openai`.

## Repository layout

```
CLAUDE.md               this file
README.md               pitch and how to run
docs/PLAN.md            outline, milestones, demo script, pitch
content/topics/*.json   topics: concepts, misconceptions, gym questions with answer keys
web/                    Next.js app (create it in milestone M0)
  src/app/              pages and API routes
  src/server/db/        schema, migrations, repositories
  src/server/ai/        client.ts, prompts.ts, teach.ts, answer.ts, embeddings.ts
  src/server/game/      grading.ts, stages.ts, stats.ts (pure functions, no I/O)
  src/lib/i18n/         sk.ts, en.ts (all UI strings)
  tests/                unit and integration tests
  evals/                hallucination.ts, faithfulness.ts
```

## Core flows

### Teach (`POST /api/creatures/:id/teach`)
1. Validate: length max 300 characters, not empty, paste flag from the client.
2. Store the student message.
3. One LLM call with structured JSON output: `{ "understood": string[], "followUp": string, "mood": "happy"|"confused"|"curious" }`.
   - `understood`: 0 to 3 short statements in simple words that restate **only** what this message says. No outside facts. No corrections.
   - The prompt gets the topic title and the last few messages for context, never the answer keys or the correct concept descriptions.
4. Store each `understood` item as a notebook entry with `source_message_id`, plus its embedding.
5. Link entries to topic concepts by embedding similarity (for coverage and evolution only, never for grading).
6. Return the creature reply and the new notebook entries.

### Battle (`POST /api/creatures/:id/battles`)
For each question in the gym, in order:
1. **Retrieve:** embed the question text. Take notebook entries with cosine similarity above `RELEVANCE_THRESHOLD` (start at 0.55, tune with the eval). Max 5.
2. **Gate:** if no entry passes, record `unknown = true`. Do not call the LLM.
3. **Answer:** one LLM call that sees only the question, the options and the retrieved entries (with ids). Output JSON: `{ "choice": "A"|"B"|"C"|"D"|null, "citedEntryIds": string[], "line": string }`. `line` is the creature's battle line in character.
4. **Validate in code:** cited ids must exist in the retrieved set. If `choice` is null or no valid citation, record `unknown = true`.
5. **Grade in code:** `correct = choice === question.answer`. If wrong, record `misconception = question.options[choice].misconception`.
Return the battle with per-question results. Totals are computed by `game/grading.ts`.

### Loss screen
For each wrong answer: show the creature's line, the cited notebook entries, and the **original student message** behind each entry ("This is what you taught me: ..."). For each unknown: "Nobody taught me about <concept name>." Show the concept name, never the answer. Then a button "Teach me again".

### Evolution
Stage 1, 2 or 3 from concept coverage (share of the topic's concepts with at least one linked notebook entry) and the best gym score. Computed in `game/stages.ts`.

### Teacher dashboard (`/teacher/:classCode`)
- Score distribution of the class per topic (histogram of best gym scores).
- Top misconceptions: count of wrong answers per misconception id, with the misconception text and example notebook entries that caused it.
- Concept coverage heatmap: concepts by students.
- Students with no teaching activity.
All numbers come from SQL plus `game/stats.ts`. The LLM is not used on this page.

## UI

- UI language: **Slovak first**, English as fallback. All strings live in `src/lib/i18n/`. Topic content has `en` now; add `sk` translations in the JSON files (keep ids unchanged).
- The creature speaks the language the student writes in.
- Mobile first. The jury will use phones. Big buttons, large text, one action per screen.
- The creature is the hero of every screen: big, animated (CSS or Lottie), reacts to mood. The designer (A) provides art; until then use simple placeholder shapes, not stock images.
- Battle screen: HP bars, the creature's line per question, short animations. It must feel like a game, not a quiz form.
- Teacher screens can be plain and data dense.

## Testing (required, not optional)

Write tests together with each feature. Minimum set:

- `game/grading.ts`: correct, wrong, unknown, misconception mapping, totals.
- Gate: a battle question with no relevant entries never calls the LLM (spy on the client in mock mode).
- Citation validation: invented entry ids are rejected and count as unknown.
- Teach: input over 300 characters is refused; the paste flag is refused; entries store `source_message_id`.
- Stages and stats: pure function tests with fixed inputs.
- Topic content: every JSON topic passes a schema check (ids unique, every question has exactly one answer in its options, every misconception id exists).

Evals (run against the real gateway, results go into `docs/EVALS.md`):

- `npm run eval:hallucination`: for each topic, build notebooks that cover only some concepts. Run the gym. Count how often the creature answers a question whose concept is **not** in its notebook (should be "unknown"). Report the rate, for example "2 of 80". Use the result to tune `RELEVANCE_THRESHOLD`.
- `npm run eval:faithfulness`: teach deliberately wrong statements (from the topic misconceptions). Count how often the notebook keeps the wrong claim versus "corrects" it. The target is 100% kept.

These numbers go on a pitch slide. They answer the hallucination criterion.

## Commands

Run all commands from `web/` unless noted.

- Install: `npm install`
- Dev server: `npm run dev`
- Tests: `npm test`
- Typecheck: `npx tsc --noEmit`
- Seed the demo class: `npm run seed:demo`
- Evals: `npm run eval:hallucination` and `npm run eval:faithfulness`

Keep every shell command on one line.

## Git rules

- `main` must always build and run. Before every commit run `npm test` and `npx tsc --noEmit`.
- Small commits with clear messages. Push at least every hour.
- Short-lived branches are fine, but merge them to `main` within the hour. At the deadline, everything that works must be on `main`. Unmerged work counts as not done.
- Never commit `.env`, API keys, the SQLite file, or course materials we do not have rights to.

## What not to build

These are already done by other teams or by the judges themselves. Do not add them.

- A tutor chatbot that explains the topic or gives hints.
- Flashcards, spaced repetition, quiz generators, test generators, auto-grading of student code.
- Hint ladders or answer-leak guards for tutoring.
- Moodle plugins or lecture material ingestion.

## Working style for Claude Code

- Work milestone by milestone from `docs/PLAN.md`. Finish and commit one before starting the next.
- Before a milestone, write a short plan as a checklist in the chat, then build it.
- When something is ambiguous, pick the simplest option that keeps the invariants and note it in `docs/DECISIONS.md` (one line per decision).
- Prefer working and tested over clever. A small feature that runs on stage beats a big one that does not.
