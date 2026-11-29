# TASK 9: subjects, pets, code blocks, progression and diploma screens, forgetting visuals

Session `ui`. Read `CLAUDE.md`, `docs/PARALLEL.md`, `docs/GAME.md` and `design/tokens.md`. Finish TASK6 Part 4 first if it is not on `main`. The data comes from the `core` session's TASK7 (`server/progressView.ts`, `diplomaView`). Parts 1 and 2 do not need it. For Parts 3 to 6, check `git log origin/main --oneline` for the TASK7 part named in brackets. If it is not there, do a part you can do, or stop and say what you wait for. Commit and integrate after every part.

## Part 1: name screen with a pet carousel; the cat is Lea

1. Above the name field, a horizontal carousel (scroll snap, one card centered, the neighbours peeking in) with four characters:
   - **Lea, the cat** (`idle.png`), selectable and selected;
   - **Drak**, **Vydra**, **Sova**: locked.
   A locked card shows `web/public/pets/<id>.png` if the file exists. Otherwise it shows a dark circle with a large "?" and the name. It also shows the label "Čoskoro". Tapping a locked card shakes it. Dots under the carousel show the position.
2. The name field is pre-filled with "Lea" and can be changed. The placeholder is "napr. Lea". Change "Mica" to "Lea" in `sk.ts` and `docs/GAME.md`.
3. The grade picker gets a fourth chip, "Vysoká škola" (level `university`).

## Part 2: code blocks

When a slot or a question has `code`, show it as a code block:
- in the teach screen, under the cat's question bubble;
- on the graded paper and the result sheet, under the question text.

The code block: dark background `#1F1B16`, light text, a monospace font, 13 px, line numbers, horizontal scroll, radius 12. Do not wrap lines.

## Part 3: subjects and topics (needs TASK7 part 1)

1. `/subjects` ("Predmety"), with the same header as Home and a back arrow to `/home`:
   - one card per subject from `subjectsView`, with the subject name, a badge if it has one ("Vysoká škola"), the number of open topics, and a progress bar;
   - locked subjects (Fyzika, Chémia) are greyed out and marked "Čoskoro".
   Home's "ZAČAŤ UČIŤ" now goes to `/subjects`.
2. `/subjects/:subjectId` ("Témy"): today's topic card design, one per topic in `order`, then the `comingSoon` entries as greyed cards.
   - A coming-soon entry shows a lock until the topic before it has a finished exam, then "Čoskoro".
   - A topic card shows the best grade as a badge when an exam exists.
   - "ŠTART" goes to `/path/:topicId`.
3. Routes move to `/path/:topicId` and `/exam/:topicId`. The old `/topics` redirects to `/subjects`, and `/path` redirects to `/path/<currentTopicId>`. Back arrows: Témy → Predmety, Path → Témy.
4. The Home progress bar and status line use `currentTopicId`.

## Part 4: progression visuals (needs TASK7 part 2)

1. **Path:**
   - a `done` step is an orange disc (face `stage-horizon`, side `card-title`) with a "!";
   - its popover has "ZOPAKOVAŤ" and "POZRI CHYBY" (the latest check's result sheet);
   - the exam node unlocks when every step is `passed` or `done`.
2. **Result sheet after a failed step check:** the rows stay the same. The footer has the primary button "OPRAVIŤ CHYBY" (it opens the first wrong row) and the secondary button "POKRAČOVAŤ" (to the next step).
3. **Topics card:** the rows show `done` steps with an orange "!" circle.

## Part 5: final exam and diploma (needs TASK7 part 3)

1. **Exam hall:**
   - "ŠTART" calls `POST /api/cats/:id/topics/:topicId/exam` and goes to the graded paper.
   - The card says "{n} otázok · {name} odpovedá len z toho, čo si pamätá. Pomôcť jej už nemôžeš."
   - Show the best grade so far, if there is one, and the button "SKÚSIŤ ZNOVA".
2. **Graded paper of an exam:** after the stamps, show the grade large ("1 · výborný"). Buttons: primary "DIPLOM" (to `/diploma/:checkId`), secondary "POZRI CHYBY", and the text link "Na cestu".
3. **`/diploma/:checkId`:** a certificate on paper on the orange stage.
   - Title "DIPLOM", the cat (`idle.png`), the cat's name, and "úspešne zložila záverečnú skúšku z témy {topic}". For grade 5, the text is "absolvovala záverečnú skúšku z témy {topic}".
   - The grade large: the number and the word. The score small ("7 z 8").
   - The steps with ✓ for passed and ! for done, and the date (`d. M. yyyy`).
   - A stamp-like seal in `card-title`.
   - Buttons: "ZDIEĽAŤ" renders the certificate to PNG with `html-to-image` (`pixelRatio: 3`); it uses `navigator.share` with files when possible, otherwise it downloads. Also "POZRI CHYBY" and "Na cestu". For grade 5, add a link "Skús to znova".

## Part 6: forgetting visuals (needs TASK7 part 4)

1. **Notebook:**
   - ink opacity by slot freshness: `fresh` 100%, `fading` 55%, `forgotten` 25%;
   - a forgotten slot has a small grey label "zabudnuté".
2. **Path:** a step with a forgotten slot shows a small "zzz" badge on its node.
3. **Home:**
   - when `mood` is `fading` or `forgetting`, the bubble shows a line from `homeFading` or `homeForgetting`, with `{ask}` = `moodAsk`;
   - the cat uses the `sad` motion;
   - the "ZAČAŤ UČIŤ" button reads "POMÔŽ JEJ SPOMENÚŤ SI" and goes straight to the step with the forgotten slot.

## Done check (mock mode, then look in the phone view)

1. The name screen: swipe the carousel; the locked pets shake; Lea is pre-filled; "Vysoká škola" exists.
2. Home → Predmety → Internet vecí → MQTT → path → step 4: the cat's question shows the code block.
3. Fail a step check: "POKRAČOVAŤ" opens the next step, and the path shows the orange "!" disc.
4. Finish the steps, take the exam: the grade, then the diploma, then "ZDIEĽAŤ" gives a PNG.
5. Debug "+7 dní": the notebook ink fades, the path shows "zzz", and Home shows the sad cat with "POMÔŽ JEJ SPOMENÚŤ SI".
6. `npm test` and `npx tsc --noEmit` pass. Push.
