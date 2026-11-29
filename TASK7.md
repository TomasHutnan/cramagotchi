# TASK 7: more topics, new progression, final exam with a grade, forgetting

Session `core`. Read `CLAUDE.md`, `docs/PARALLEL.md`, and the sections "Progression", "Final exam" and "Forgetting" in `docs/DIALOGUE.md`. This file replaces the earlier TASK7. The `ui` session (TASK9) builds the screens for all of this from the view helpers you write here, and the `teacher` session (TASK10) uses your grade function. Commit and integrate after every part.

## Part 1: more topics in the content

1. **New content in this change:**
   - `content/pending/iot-mqtt.json`: university level, 5 steps, 12 slots, 12 check questions, 8 exam questions. It waits outside `content/topics/` because today's loader would reject it and break `main`. Move it into `content/topics/` in the same commit that makes the loader accept it;
   - `content/subjects.json`;
   - IoT answers in `content/debug-answers.json`.
2. **Loader and schema:**
   - Every `content/topics/*.json` without `hidden: true` is visible. A topic has `subject` and `order` (its place in the subject); photosynthesis gets `order: 1`.
   - Load `subjects.json` with a schema.
   - Concept, slot and question ids must be unique across all topics (test).
3. **Levels:**
   - Add `university` to the levels ("Vysoká škola").
   - If the cat's level is not in a topic's `levels`, use the highest level the topic has (order: younger, older, advanced, university). A university cat gets `advanced` photosynthesis; every cat gets `university` IoT.
4. **An optional `code` field** (a string) on slots and on questions. It is part of the question. Show it to the answer model with the question; the classifier gets the slot's code with the slot question.
5. **Every API and helper that assumed one topic** finds the topic from the concept id, or takes a `topicId`.
6. **`server/progressView.ts`** (read-only, for the `ui` session):
   - `subjectsView(db, catId)`: subjects in order, each with its topics. A topic has its status (`locked`, `open`, `examDone`), the best grade, and the step progress. Then the `comingSoon` entries.
   - `topicProgress(db, catId, topicId)`:
     - per step: `status` (`locked`, `current`, `passed`, `done`), `freshness` (`fresh`, `fading`, `forgotten`; the worst of its slots), and `failedChecks`;
     - the exam state: `locked` or `available`, `attempts`, `bestGrade`, `bestCheckId`;
     - `mood`: `ok`, `fading` or `forgetting`, with `moodAsk` = the question of the most forgotten slot.
   - `currentTopicId(db, catId)`: the topic with the newest activity, else the first open topic.
7. Tests for the loader, the level fallback and the id uniqueness.

## Part 2: progression (a failed check no longer blocks)

- Step statuses:
  - `locked`;
  - `current`;
  - `passed`: the latest check of the step is all correct;
  - `done`: the step has a finished check, but the latest one is not all correct.
- Any finished check, passed or failed, unlocks the next step.
- A `done` step can be retaught and checked again at any time; when a check passes, it becomes `passed`.
- The final exam of a topic is available when every step is `passed` or `done`.
- In a subject, the next topic unlocks after the first finished exam of the topic before it (any grade). Photosynthesis and IoT are the first topics of their subjects, so both are open.
- Tests: unlock after a failed check, `done` to `passed`, exam availability, topic unlock.

## Part 3: final exam with a grade

1. `POST /api/cats/:id/topics/:topicId/exam` returns `{ checkId }`.
   - It answers 403 unless the exam is available.
   - It runs the topic's exam questions at the cat's level through the same engine: the slot gate, one answer call, citation check, grading in code. It uses whatever the cat knows, including wrong notes. Forgotten slots count as empty (Part 4).
2. `gradeFor(score, total)` in `game/grade.ts` (pure, tested):
   - 90% or more: 1 "výborný"
   - 75% or more: 2 "chválitebný"
   - 50% or more: 3 "dobrý"
   - 30% or more: 4 "dostatočný"
   - otherwise: 5 "nedostatočný"
   Store the grade on the check. Retakes are allowed at any time; every attempt is kept, and the best grade counts.
3. `diplomaView(db, checkId)` gives the cat name, the topic, the grade and its word, the score, the date, and the steps with their status. It is for the `ui` session's diploma screen.
4. Reteach from an exam row works as for a step check. The step keeps its status until its own check runs again.
5. Tests: the 403, the gate (no notes means `unknown` and no LLM call), the grade boundaries, the best grade, the next topic unlocking.

## Part 4: forgetting

1. **`server/clock.ts`:** `now()` = real time + a debug offset in days, stored in a `settings` table. Freshness, streaks and "last activity" use `now()`. Add buttons to the debug menu: "Čas +1 deň", "+3 dni", "+7 dní", "Čas: reset".
2. **Freshness of a slot,** from its newest active note: 3 days or less is `fresh`, 4 to 6 days is `fading`, 7 days or more is `forgotten`.
3. **A `forgotten` slot counts as empty** in step checks and the exam: `unknown`, and no LLM call. A `fading` slot still works.
4. **When the teach screen loads a step** (its GET route), forgotten slots reopen (`open`), so the cat asks them again. A new note makes the slot `fresh`.
5. **A topic with a finished exam does not forget:** its slots are always `fresh`.
6. **Add pools to `content/cat-lines.json`:**
   - `homeFading`: "Niečo mi začína unikať. Zopakujeme si to?" / "Hm. Už si to nepamätám tak dobre."
   - `homeForgetting`: "Zabúdam… {ask}" / "Pomôž mi. Už neviem: {ask}"
   Write the `en` texts too.
7. Tests: the freshness boundaries, a forgotten slot never calls the LLM, the reopening, no forgetting after the exam.

## Part 5: rename

The demo cat is now **Lea**. In your files, change the debug menu default name and the debug route default from "Mica" to "Lea".

## Done check (live mode, you are the only live session)

1. `npm test` and `npx tsc --noEmit` pass.
2. **IoT live smoke:** a new cat at level `university`. Through the real teach API, send the `correct` IoT answers from `debug-answers.json` for all 12 slots. Every note lands under its slot, and every IoT step check passes. Then reset and send the `wrong` answers: every matching check question is wrong, with the expected misconception. Write the result into `docs/EVALS.md`.
3. **Photosynthesis:** fail step 1 on purpose, and step 2 unlocks. Finish all steps with some failed ones. The exam gives a grade, and retaking it keeps the best grade.
4. **Forgetting:** debug "+7 dní" makes step 1's slots forgotten, the step check gives `unknown` without LLM calls, and the teach screen asks those questions again.
5. Push.
