# TASK 8: class data, teacher app (desktop) and leaderboard

Read `CLAUDE.md`, `docs/GAME.md` (sections 8 and "Teacher app"), `design/tokens.md` and `docs/PARALLEL.md`. You are the session `teacher`. You own `/teacher/*`, `/leaderboard`, the seed and the class tables.

## What the teacher app is for

A teacher opens it before class and gets answers to three questions in under a minute:
1. Where is the class? (scores, progress, who needs help)
2. What did the class get wrong, in the students' own words, and who fixed it on their own?
3. What should I open the next lesson with?

The data the app owns is unique: the students explained the topic in their own sentences, the checks found which sentences were wrong, and reteaching shows who corrected themselves. Show that, not generic charts.

**Rules:**
- Every number comes from SQL and pure functions in `game/stats.ts`. No LLM anywhere in the teacher app. Add a test that no file under `app/teacher` or `server/teacher` imports from `server/ai`.
- Desktop only: 1440 × 900, normal Chrome window (not the device view).
- Use the tokens from `design/tokens.md` and Nunito.
  - Background `sheet`; sidebar white; cards white, radius 20, 1 px border `#F0E2C4`.
  - Headings Nunito 900; numbers with tabular figures; table rows 44 px.
  - States: passed `primary-side` on `primary`, current `card-head`, locked `locked-circle`, wrong `wrong`.
- Students are shown as "Žiak 7 · Luna" (a student label plus the cat's name).

## Part 1: class model and seed (`npm run seed:demo`)

1. Schema:
   - a table `classes (id, name, subject, simulated)`;
   - columns on `cats`: `class_id` (null for normal cats), `seeded` (0 or 1), `student_label` (nullable), `leaderboard_opt_in` (default 0);
   - a table `assignments (id, class_id, topic_id, due_date, created_at)`.
   - The demo class has the fixed id `8b`: name "8.B", subject "Biológia", `simulated` 1.
2. A cat created in the app joins class `8b` when that class exists, with the label "Naživo". This makes live work appear in the teacher app.
3. `scripts/seed-demo.ts`, run with `npm run seed:demo`:
   - **No LLM calls.** Deterministic (seeded random, seed 42).
   - **Idempotent:** it deletes all rows of `seeded` cats and writes them again. Live cats keep pointing to `8b`.
   - **Write rows exactly like the app does:** messages, notebook entries with `slot_id` and `source_message_id`, `step_progress` with `passed_at`, `slot_progress`, checks and their answers with `cited_entry_ids` and `misconception_id`.
   - **Spread timestamps** over the last 14 days.
4. **24 simulated students** ("Žiak 1" to "Žiak 24"), level `older`. The cats have names students would pick ("Luna", "Čierna", "Tiger", "Mica 2", ...).
   - Each student gets a skill value: normal distribution, mean 0.68, deviation 0.15, kept between 0.25 and 0.97.
   - **Notes:** for each slot, the first note is correct with probability = skill. The texts come from `content/debug-answers.json` (`correct`, `wrong`) and from the notes in `content/evals/leak-cases.json` for that slot's check question.
   - **Wrong notes:** the step check fails on that slot's question, storing the chosen option's misconception id and citing the note. With probability 0.8 the student reteaches: the wrong note becomes inactive, a correct note is added, and a second check passes (a self-correction). Otherwise the student stays on that step.
   - **Progress:** about 70% of the students finish all steps. The others stop at different steps, so the heatmap has variety.
   - **Exam:** students who finished all steps get one final exam. A question is correct when every active note in its slots is correct; otherwise it is wrong, with the misconception id of the option that matches the wrong note, and it cites that note. Then flip each result with probability 0.1. The scores must look like a bell curve with the peak at 5 or 6 of 8. Print the histogram in the console.
   - **Streaks:** varied, 0 to 9 days. Seeded students are opted in to the leaderboard.
5. **"Žiak 25 · Mica":** exam-ready, level `older`, in class `8b`. Every step is passed, all notes are correct, and the streak is 5. She has **no exam yet**, so the exam on stage adds a live result to the histogram.
6. The script prints the class id, Mica's id, and a link that switches the browser to Mica:
   - with `DEBUG_TOOLS=1`, `GET /api/debug/use-cat/:id` sets the cat cookie and redirects to `/home`;
   - if TASK4 already added a cat switch, reuse it.

Commit (`TASK8 part 1: ...`) and integrate as in `docs/PARALLEL.md`.

## Part 2: statistics (`game/stats.ts`, pure, tested)

- `histogram(scores, max)`: bins 0..max, mean, median, standard deviation.
- `misconceptions(rows)`: per misconception:
  - the number of students affected;
  - **fixed:** a later check or exam answer to the same question was correct;
  - **open:** still wrong at the latest attempt;
  - the step, the question or questions that exposed it;
  - up to 3 example raw messages from different students.
  Sort by open, then by step order.
- `selfCorrections(rows)`: a wrong note that was crossed out by reteaching and then followed by a correct answer to the same question. Count it per student and for the class, and give it as a share of all wrong notes.
- `coverage(students, steps)`: per student and step, `passed`, `current` or `locked`, plus the number of failed checks before the pass; and the exam score.
- `atRisk(student)`: returns the reason or null. Reasons:
  - not finished and no activity for 4 or more days: "4 dni bez aktivity";
  - latest exam below 50%: "skúška 3 z 8";
  - 3 or more open misconceptions: "3 otvorené chyby".
- `forTomorrow(misconceptions, questions)`: the top 3 by open count. Each has the misconception text, the open count, one example sentence, and the text of the check question that exposed it ("Otázka na úvod hodiny").
- `questionStats(answers)`: per question, the first-try correct rate, and the most chosen wrong option with its misconception and count.
- `activity(events, days)`: passed steps per day.

Write tests for each, including ties and empty input. Commit and integrate.

## Part 3: app shell and "Prehľad" (`/teacher`)

1. **Layout:**
   - a left sidebar, 240 px: the orange app icon; the class "8.B · Biológia" with a badge "simulovaná trieda"; then the nav Prehľad, Žiaci, Chyby triedy, Otázky, Úlohy;
   - a top bar with the topic ("Fotosyntéza") and a live dot "● Naživo";
   - the page refreshes its data every 10 s (`router.refresh()`), so a check or exam on the phone appears without a reload;
   - live students carry a small badge "naživo" everywhere.
2. **Prehľad**, top to bottom:
   1. Five KPI cards: Žiaci (count, with how many are live); Priemer skúšky (mean / 8, and the median); Hotové kroky (% of all student-steps passed); Opravili sa sami (count and % of wrong notes); Potrebujú pomoc (the at-risk count, which links to Žiaci filtered).
   2. **Histogram** card: bars for 0..8 with counts, a smooth normal curve drawn over them from the mean and standard deviation (SVG), and lines for the mean and median. "Bez skúšky: n". Clicking a bar opens Žiaci filtered to that score.
   3. **"Čo trieda naučila zle"**, top 5: the misconception text, the step, the students affected, a fixed and open bar, and one example sentence in quotes. A link "Všetky" goes to Chyby triedy.
   4. **"Na zajtra"**: the three `forTomorrow` items, each with "Otázka na úvod hodiny: …".
   5. **Coverage heatmap:** students as rows (sorted by progress), steps 1–6 and the exam as columns. The cell color is the state; a small number in the cell is the failed checks before the pass; the exam cell shows the score. Clicking a row opens the student.
   6. **Activity:** passed steps per day for the last 14 days (small bars).

Commit and integrate.

## Part 4: "Žiak", "Žiaci" and "Chyby triedy"

1. **Žiak** (`/teacher/students/:catId`). This is the most important teacher page.
   - Header: label and cat name, level, progress, exam score, streak, last activity, the risk reason if any.
   - **Left: the cat's notebook as the student wrote it.** Per step, the slot questions as headings and the notes in Caveat under them. A crossed-out note is shown struck through, followed by the note that replaced it. Hovering a note shows the raw message: "Žiak napísal: '…'".
   - **Right: a timeline:** teach sessions (date and message count), checks (passed or failed, with score), reteaching ("prečiarkol: …" with the note), the exam.
   - Below: the student's misconceptions with a chip "opravené" or "otvorené".
2. **Žiaci** (`/teacher/students`): a table with student, progress (x / 6 and a bar), exam score, open misconceptions, self-corrections, last activity, streak, risk reason. Every column is sortable. Filters come from the URL (`?score=5`, `?risk=1`). A row opens the student.
3. **Chyby triedy** (`/teacher/misconceptions`): every misconception, sorted by open count, with the text, step, affected, fixed and open. A row expands to show:
   - every student's sentence (label, quote, date, a fixed or open chip);
   - the question(s) that exposed it, with the option the cats chose.

Commit and integrate.

## Part 5: leaderboard (student, phone) — needs TASK6 parts 1 and 3 on `main`

Check `git log origin/main --oneline` for `TASK6 part 3`. If it is not there, do Part 6 first.

1. A trophy icon button in the header's right slot (Home, Topics, Path) to `/leaderboard`.
2. `/leaderboard`, as in `docs/GAME.md` section 8, with TASK6's components:
   - title "Rebríček triedy · 8.B";
   - tabs "Tento týždeň" (steps passed in the last 7 days), "Séria" (streak) and "Škola" (disabled, "Čoskoro");
   - rows: rank, the round avatar, the cat's name, the value;
   - never exam scores and never student labels.
3. The opt-in switch "Zobraziť ma v rebríčku" is off by default. `POST /api/cats/:id/leaderboard` with `{ optIn }` saves it.
   - While off: the student is not in the list, and a card says "Tvoje miesto: 4. (vidíš ho len ty)".
   - While on: the student's row is highlighted, and it is pinned at the bottom when it is outside the top 10.
4. A cat that is not in a class sees "Zatiaľ nie si v triede."

Commit and integrate.

## Part 6: "Otázky" and "Úlohy"

1. **Otázky** (`/teacher/questions`): one table for the check questions and one for the exam questions. Columns: the question, the step, the first-try correct rate (a bar), the most chosen wrong option with its misconception and count.
2. **Úlohy** (`/teacher/assignments`):
   - a form with the topic (Fotosyntéza only), a due date, and the button "Zadať";
   - a list of assignments, each with how much of the class is done (passed steps / all steps).
   - When TASK6 part 3 is on `main`, Home shows the newest assignment of the cat's class as a small card above the main button: "Úloha: Fotosyntéza · do 4. 12."

Commit and integrate.

## Done check

1. In this worktree: `npm run seed:demo` twice. The console histogram is the same both times and peaks at 5 or 6.
2. `/teacher`: 25 students, the five KPIs, a histogram with the curve, the top misconceptions with sentences, "Na zajtra" with three questions, the heatmap, activity.
3. A heatmap row opens the student: the notebook shows crossed-out notes with their replacements, and hovering shows the raw sentence.
4. In a second tab, create a live cat on the phone view and teach step 1 wrong. Its check fails. Within 10 s `/teacher` shows the live student, and the misconception appears with that sentence.
5. `/leaderboard` from the trophy icon: with the switch off you are not listed; with it on you are.
6. `npm test` and `npx tsc --noEmit` pass. Push.
