# TASK 7: final exam and share card (M3)

Read `CLAUDE.md`, `docs/GAME.md` (screens 4, 5 and 7), `docs/PLAN.md` (M3) and `docs/PARALLEL.md`. Do this after TASK5. The session `ui` does TASK6 (the look and the exam hall screen) at the same time, and that screen calls the API from Part 1. The session `teacher` does TASK8 (the demo seed, the teacher app, the leaderboard). In this task, change pages only where it says so. Pull `main` before each part. Run `npm test` and `npx tsc --noEmit`, commit and push after each part.

## Part 1: final exam

1. `POST /api/cats/:id/exam` returns `{ checkId }`.
   - It is allowed only when every step is passed; otherwise it answers 403 `{ error: "locked" }`.
   - It runs `questionsFor(topic, cat.level)` (the exam questions, `gym`) through the same engine as the step check, one after another: the slot gate, one answer call, citation check, grading in code.
   - It stores a check with kind `exam`, `conceptId` null, the score and total, and `passed` = score is at least 75% of total. Add one line about the 75% to `docs/DECISIONS.md`.
   - Retakes are allowed. Each run is a new check, and the latest one counts.
2. The graded paper and the result sheet work for exam checks:
   - title "Záverečná skúška: Fotosyntéza";
   - after the stamps: "ZDIEĽAŤ" (to `/share/:checkId`), "POZRI CHYBY" when any answer is wrong or unknown, and a text link "Na cestu".
   - Use the shared `Button` from TASK6 if it is on `main`; otherwise use plain buttons, and TASK6 restyles them.
3. Reteach from an exam result uses the existing route. It crosses out the cited notes and reopens the empty slots in the question's own step. The step stays `passed`; do not lock it again. The teach screen opens for that step.
4. Tests:
   - the exam is locked until all steps are passed;
   - an exam question whose slots have no active notes is `unknown` and never calls the LLM (spy);
   - score and `passed` are computed in code;
   - the stored kind is `exam`;
   - reteach from an exam row reopens the right slot and keeps the step `passed`.

## Part 2: share card

1. `/share/:checkId` (exam checks only; other ids give 404): a 9:16 card on the orange stage. On it:
   - the cat (`proud`; `idle.png` until that art exists);
   - "{name} zložila záverečnú skúšku" when passed, otherwise "{name} písala záverečnú skúšku";
   - the exam name, and the score large ("7 / 8");
   - the six step names, each with a check if passed;
   - the streak, and the date as `d. M. yyyy`.
   No nicknames and no titles.
2. Primary button "ZDIEĽAŤ": render the card element to PNG with `html-to-image` (`toPng`, `pixelRatio: 3`). If `navigator.canShare({ files })` is true, use `navigator.share`; otherwise download `<name>-fotosynteza.png`.
3. A text link "Späť" goes to the graded paper.

## Done check

1. Debug menu: New cat (older), then Jump to the final exam with earlier steps filled "correct". `/exam` → "ŠTART" → a graded paper with 8 questions → the result sheet → "ZDIEĽAŤ" downloads a PNG.
2. Jump again with earlier steps filled "wrong": the exam has wrong rows, and "Nauč ma to znova" on one of them opens that step with the slot open again; the step stays passed on the path.
3. `npm test` and `npx tsc --noEmit` pass. Push.
