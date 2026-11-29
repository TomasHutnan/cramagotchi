# TASK 5: fixes from the first full live run of step 1

Read `CLAUDE.md` and `docs/DIALOGUE.md` first. `docs/DIALOGUE.md` is updated in this change: read the sections "Content model", "Message kinds", "Claims" and "Code rules after the classifier" again.

Do TASK4 (debug menu) first if it is not done. Parts 1 to 3 do not need it. The done check at the end uses it.

## What happened in the run

Level `older`, live mode, step 1:

1. The student typed a long, correct answer that answers the first two questions:
   `nie, rastline hlinu ne je. pre rastliny je "jedlo" glukoza, ktoru samy tvoria pomocou fotosyntezy, kde premienaju slnecne luce a oxid uhlicity z ovzdusia a vody na svoje jedlo`
   The cat replied "A? Dokonči to." and wrote no notes. There are two possible causes. Both must be fixed:
   - The classifier call failed, and `teach.ts` turns a failed call into `incomplete`. `docs/EVALS.md` already records HTTP 429 from the shared gateway, and 4xx errors are not retried.
   - The model read the message as unfinished. `buildClassifyUser` puts the message inside straight double quotes, and this message also contains straight double quotes (`"jedlo"`), so the message seems to stop after `je`.
2. The step 1 quick check had one question (q1) for three slots. The cat sees the notes of all three slots in one question, so a wrong note in one slot can be outvoted by correct notes in the others, and the step passes with a wrong note in the notebook. The core promise ("the check exposes every wrong note") does not hold.
3. The probe rule (probe only a short answer for one slot) is not in `game/dialogue.ts` yet.
4. Every screen shows the expression name under the cat ("CURIOUS", "HAPPY").
5. A skipped slot that the check marks unknown stays `skipped`. "Nauč ma to" opens the teach screen, but the cat has no question to ask, so the student has nothing to do.

## Already in this change (content and docs, no code)

- `content/topics/photosynthesis.json`: a new top-level `checks` object with `questions`, one check question per slot (k1a to k6b, 15 questions; younger 11, older 14, advanced 15). Each names exactly one slot and has the slot's levels. The exam (`gym`) is not changed.
- `content/cat-lines.json`: new pools `lost` and `repeat`; probe line "Hm. A prečo?" is now "A prečo?" (the ack pool also has "Hm.", so "Hm. Hm." was possible); confused line "Inak:" is now "Opýtam sa inak:".
- `content/evals/classifier-cases.json`: two new cases. Case 41 is the exact message from the run. Case 42 is "voda" for c1c (a wrong answer that must stay wrong).
- `docs/DIALOGUE.md`: the rules below.

The app keeps running before the code changes: the zod schemas drop unknown keys.

## Part 1: classifier and client robustness (do this first)

1. **Find the cause.** Run `npm run eval:classifier` live. Look at case 41 and at the server log lines `[llm] chat kind=classify ... error=` and `[teach] classifier failed`. Write the cause in one line in `docs/DECISIONS.md`.
2. **Prompt quoting** (`buildClassifyUser`): write every text in the prompt (the student message, each question, each note, the cat's last line) with `JSON.stringify`. In the model's copy of the student message only, replace straight double quotes with `'`. The stored raw message stays unchanged. Add the same `JSON.stringify` to `buildAnswerUser` for the notes and options.
3. **Client** (`ai/client.ts`):
   - HTTP 429 is retryable. Wait for `Retry-After` if it is 5 s or less, otherwise wait 1 s, then 3 s. At most 2 retries for 429. Keep the 25 s timeout per attempt.
   - When the reply is bad output (not JSON, wrong shape, empty), the second attempt adds one line at the end of the user message: `Your previous reply was not valid JSON in the required shape. Reply again with JSON only.` With temperature 0, the same request usually gives the same bad reply.
   - `CHAT_MAX_TOKENS` = 2048.
4. **New code-only kinds `lost` and `repeat`.** They are not in the model's enum (`MESSAGE_KINDS` stays the model's list; add a wider `ReplyKind` type for the reply and the `messages.kind` column). Rules, from `docs/DIALOGUE.md`:
   - `looksUnfinished(text)` in `game/notes.ts` (pure): at most 3 words, or the text ends with "..", "…", "," or "-", or the last word is one of: lebo, pretože, a, ale, že, keď, aby, alebo, takže, ktorý, ktorá, ktoré, potom, napríklad.
   - The model says `incomplete` and `looksUnfinished` is false: `lost`.
   - A `claim` with empty raw notes: `incomplete` if `looksUnfinished`, otherwise `lost`.
   - A `claim` whose raw notes were all dropped by the overrides: `repeat` if at least one was a duplicate of an active note; otherwise `extra` if every note had a slot id not in this step; otherwise `incomplete`. `applyOverrides` must report why each note was dropped.
   - `teach.ts`: a failed classifier call gives `lost`, never `incomplete`.
   - `lost` reply: one line from the `lost` pool, expression `thinking`, no state change, client action `refill`. On `refill`, the teach screen puts the student's text back in the input field, so one tap sends it again.
   - `repeat` reply: one line from the `repeat` pool, then the current question (or the ready line), expression `gotit`, no state change.
5. **Probe rule** (`applyNotes` in `game/dialogue.ts`): the current open slot with a probe goes to `probing` only if the message gave notes for exactly one slot and the message has at most 8 words. Otherwise it goes to `answered`. The message word count goes into the dialogue input.
6. **Tests:** `looksUnfinished`; every new override branch; `buildClassifyUser` with a message that contains `"` (the output has no unescaped quote inside the message string); `respond()` for `lost` and `repeat`; the probe rule (a 3-word one-slot answer is probed; the case 41 message with notes for c1a and c1b is not probed); the client retries 429 and then succeeds (use the same fake transport as `client-live.test.ts`); the second bad-output attempt has the extra line.
7. Run `npm run eval:classifier` again and update `docs/EVALS.md`. Kind accuracy must stay at 90% or more, and case 41 must give a claim with notes under c1a and c1b.

Commit.

## Part 2: one check question per slot

1. **Schema** (`content/topics.ts`): `checks: { questions: Question[] }`, the same question shape as the exam. Required for topics whose steps have slots; optional for the hidden recursion topic.
2. **Integrity** (`checkTopicIntegrity`, `checkSlots`):
   - question ids are unique across `checks` and `gym`;
   - answers and misconception ids are valid in `checks` too;
   - each check question names exactly one slot, and that slot belongs to the question's concept;
   - at every level, every slot of that level has exactly one check question of that level;
   - the existing exam rule stays (every slot is used by at least one exam question of its level).
3. **Helpers** (`content/levels.ts`): `stepQuestionsFor(topic, concept, level)` returns the step's check questions at that level, in slot order. `questionsFor` stays the exam list. Add `findQuestion(topic, id)` that looks in `checks` and then `gym`, and use it everywhere a question is looked up by id (`checkView.ts`, the reteach route, and any other place `gym.questions.find` is used). Old stored checks that point to q1 must still render.
4. The answering engine, the slot gate and grading do not change. Because a check question names one slot, the cat sees only that slot's notes.
5. **Tests:** the content rules above (including one failing fixture per rule); at level older, the c1 check is k1a, k1b, k1c; at younger it is k1a, k1b; spy on `llm.chatJson` and check that the k1c prompt contains the c1c note and none of the c1a or c1b notes; a check where the spy returns a wrong option for k1a only gives 2 of 3 and a failed step, and the result row of k1a cites the c1a note and its raw message.
6. Note: mock answers are bag-of-words and can pick the correct option for a wrong note. Judge check behavior in live mode.
7. Add one line to `docs/DECISIONS.md`.

Commit.

## Part 3: demo cache (`LLM_CACHE`)

If TASK4 already built `LLM_CACHE`, only check it against this list and do item 4.

1. `LLM_CACHE=off|record|replay` in `web/.env.local`, default `off`. Add it to `.env.example`.
2. All of it lives in `ai/client.ts`, inside `chatJson`. The key is a SHA-256 of `{ kind, model, system, user, temperature }`. The file is `web/data/llm-cache.json` (`web/data/` is gitignored). Write the file atomically (write a temp file, then rename).
3. `record`: every successful live reply is saved. `replay`: a hit returns the cached reply (validated by the schema; an invalid entry counts as a miss); a miss makes a live call and saves it. Failures are never cached. Log `cached` or `live` on each line, and show it in the debug menu's "Last AI calls".
4. **Line seed:** the cat's lines are picked with `hash(catId + conceptId + messageCount)`. A new cat has a new id, so the cat's lines differ, the classifier prompt differs (it contains the cat's last line), and replay misses. Use the cat's name (trimmed, lowercased) instead of the id in the seed.
5. Add a short "Stage demo" section to `web/README.md`: set `LLM_CACHE=record`, reset, name the cat, play the demo script exactly, then set `LLM_CACHE=replay` and restart.

Commit.

## Part 4: unknown rows on the result sheet

1. An unknown row shows "Na toto mi nikto neodpovedal:" and the question of its slot in the cat's level wording (for an exam question with several slots: the first slot that is `open` or `skipped`). Add the string to `sk.ts`.
2. "Nauč ma to" calls the reteach route (like "Nauč ma to znova"), not a plain link.
3. `reopenEmptySlots` also reopens `skipped` slots that have no active note. Test it.

Commit.

## Part 5: no expression caption

Remove the `figcaption` with the expression name from `components/Cat.tsx`. Keep `data-expression`. Show the current expression in the debug menu's State section instead.

Commit.

## Part 6 (only when parts 1 to 5 are committed): "Vďaka tebe"

A correct row on the graded paper and on the result sheet shows one small line under the cat's answer: "Vďaka tebe: '<raw student message>'", from the most recent cited note. `checkView.ts` already stores the cited ids for correct answers. Never show an answer key. Add the string to `sk.ts`.

Commit.

## Done check (live mode, level older)

1. `npm test` and `npx tsc --noEmit` pass.
2. `npm run eval:classifier`: case 41 is a claim with notes under c1a and c1b. Kind accuracy is 90% or more. `docs/EVALS.md` is updated.
3. Debug menu: Reset everything, New cat (older). Type the case 41 message by hand, with the quotes. Expected: two notes (c1a and c1b), no probe, two filled dots, and the next bubble is "Z čoho je väčšina hmoty rastliny?".
4. Answer "voda". The cat says it is ready. "Otestuj ma!" gives a graded paper with three questions.
5. Reset this step. Teach the first question wrong ("áno, rastlina je hlinu cez korene"), then answer everything else correctly. The check is 2 of 3 and fails: the willow question is wrong and the result sheet shows "Toto mám od teba: 'áno, rastlina je hlinu cez korene'". "Nauč ma to znova" makes the cat ask "Je rastlina hlinu?" again. Teach it correctly. The check is 3 of 3 and step 2 unlocks.
6. Step 2: skip the second question, then "Otestuj ma!". The unknown row shows "Na toto mi nikto neodpovedal:" and that question. "Nauč ma to" makes the cat ask it again.
7. Set a wrong `LLM_BASE_URL`, restart, send a message. The cat says a `lost` line and the text is back in the input. Never "A? Dokonči to.". Restore the URL.
8. `LLM_CACHE=record`: play steps 3 to 5 with the cat name "Mica". Reset, set `LLM_CACHE=replay`, restart, create a new cat named "Mica", and play the same messages. Every AI call in the log is `cached`, and the cat says the same lines.
9. No screen shows an expression name under the cat.

Push to `main` after each part.
