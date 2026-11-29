# TASK 3: rebuild the teach flow as a slot-based dialogue

Read this file, then `docs/DIALOGUE.md` fully (it is the specification), then the updated `CLAUDE.md` and `docs/GAME.md`. Commit after each numbered part. Stop and report after part 9.

## Why this change

Live tests showed the free-form teach prompt drifting into other steps, repeating questions, and storing the student's guesses ("korene?") as facts. Patching the prompt made it longer and less predictable. The new design moves control into code:

- **Content** defines the cat's questions (slots, in the topic JSON).
- **Code** runs the conversation (a state machine) and picks the cat's lines (from `content/cat-lines.json`).
- **The LLM** only labels each student message and writes clean notes.

## What this replaces

- The free-form teach prompt and its `followUp` and `mood` output.
- Any `ready`, `retracts` or 5-message fallback added in the last session. Readiness and retractions now follow `docs/DIALOGUE.md`.
- Embedding calls in teach and in answering. The slot gate replaces retrieval. Keep the embeddings function in `client.ts`, but nothing calls it.
- The concept-level "Otestuj ma!" rule (at least one note). It now appears only when the step is ready.

## What stays

- `client.ts` hardening, `llm:check`, `LLM_CACHE`, the paste and length rules, `notes.ts` post-processing, the raw message storage, the teach screen layout, the path screen, the notebook screen (it gets a new layout in part 8).

## Parts

1. **Content loader and schema.**
   - Types for `levels`, `defaultLevel`, `slots`, `askByLevel`, `goalByLevel`, `sourceByLevel`, question `slots` and `levels`.
   - `web/src/server/content/levels.ts` with the resolution helpers from `docs/DIALOGUE.md`.
   - Schema tests: slot ids unique per topic; question slots exist in the question's concept; at every level, every slot is covered by at least one question of that level; every concept has at least one slot at every level.
   - Load `content/cat-lines.json` with a typed loader.

2. **Database.** Add `cats.level`, the `slot_progress` table, `notebook_entries.slot_id`, `messages.slot_id` and `messages.kind`. Recreating the local dev database is fine. When a step becomes `current`, create its `slot_progress` rows for the cat's level, all `open`.

3. **Line selection.** A pure function that picks a line from a pool with `hash(catId + conceptId + messageCount) % pool.length`. Unit-test that it is deterministic.

4. **State machine** `web/src/server/game/dialogue.ts`, pure, no I/O. Input: the slots with status and counters, the classified message (after overrides), the current notes. Output: the new slot states, which notes to store or retract, the reply lines, expression and client actions. Implement every row of the "Message kinds" table plus "Claims" and "Retractions" in `docs/DIALOGUE.md`. Write a test for every kind, for probes (claim → probing → answered), the probe being skipped by "dontKnow", skip, retraction reopening a slot, and readiness.

5. **Classifier** `web/src/server/ai/classify.ts`. The prompt and few-shot examples from `docs/DIALOGUE.md`. Temperature 0, JSON output, the robust parsing from `client.ts`. Then the deterministic overrides (the "?" rule, empty claim becomes incomplete). A mock classifier with the same output for `LLM_MODE=mock`. Do **not** put the eval cases from `content/evals/classifier-cases.json` into the prompt.

6. **API.**
   - `POST /api/cats/:id/steps/:conceptId/teach` runs: validation, store raw message, classify, overrides, `notes.ts`, state machine, store, reply in the shape from `docs/DIALOGUE.md`.
   - `POST /api/cats/:id/steps/:conceptId/skip` for the skip chip.
   - `GET` for the teach screen returns the slots with status and the first bubble (the current slot question at the cat's level).

7. **Teach screen and naming screen.**
   - Naming screen: the grade picker from `docs/GAME.md` (default "8. – 9. ročník ZŠ").
   - Teach screen: progress dots, the first bubble is the current slot question, the reply lines in one bubble, "Preskočiť" chip on `offerSkip`, "Pripomeň mi" pulse on `pulseRemind`, "Otestuj ma!" only when ready (pulse once). Expressions from the reply.
   - The goal card and reading sheet use the level wording.

8. **Notebook by slot.** Per step page: slot questions as headings (level wording), notes under them, inactive notes crossed out, "(preskočené)" for skipped slots, "???" for locked steps.

9. **Classifier eval** `npm run eval:classifier`: run every case in `content/evals/classifier-cases.json` against the live model. For each case, build the input from the case (step, current slot, previous cat line, existing notes). Report overall and per-kind accuracy, note slot accuracy, and the note checks (case-insensitive, diacritics removed). Write the table into `docs/EVALS.md`. If kind accuracy is under 85%, improve the prompt wording or examples (not with eval cases) and run again; note what changed in `docs/DECISIONS.md`.

## Done when (live model, level "8. – 9. ročník ZŠ", new cat "Mica")

1. Step 1 opens with the reading sheet. After closing it, the first bubble is "Je rastlina hlinu?" and there are 3 outlined dots.
2. "ano, je hlinu cez korene" → a note that keeps the wrong claim, then a probe ("Prečo?" or similar); the first dot shows probing.
3. "lebo z nej rastie" → a note under the same question, the first dot is filled, the next bubble is "Tak odkiaľ berie jedlo?".
4. "korene?" → the guess line, no note.
5. "neviem" → the dontKnow line, and "Pripomeň mi" pulses. A second "neviem" → the skip chip appears.
6. "z hliny" → a note; then the "how" probe; "nasava ju korenmi" → a note; then "Z čoho je väčšina hmoty rastliny?".
7. "nie, to som povedal zle, hlinu neje" → the matching note is crossed out, and its question reopens if it has no other active note.
8. When all three questions are answered: the ready line, and "Otestuj ma!" appears and pulses.
9. The notebook shows the three questions as headings with the notes under them, crossed-out notes struck through.
10. `npm run eval:classifier` result is in `docs/EVALS.md`.

Run tests and typecheck, commit, push, and report.

## After this task

Continue with `TASK.md` section C (M2), with one change: step 1 "Retrieve" there is replaced by the slot gate from `docs/DIALOGUE.md` ("Answering with slots"). The result sheet uses the wording from `docs/DIALOGUE.md`. If part of M2 was already built, swap its retrieval for the slot gate.
