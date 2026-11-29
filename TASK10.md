# TASK 10: teacher app and seed for the new progression and grades

Session `teacher`. Read `CLAUDE.md`, `docs/PARALLEL.md`, and the section "Progression" in `docs/DIALOGUE.md`. The `core` session's TASK7 brings the step status `done`, `gradeFor` in `game/grade.ts`, and the IoT topic. Part 1 does not need TASK7. For the other parts, check `git log origin/main --oneline` for the TASK7 part named in brackets. Commit and integrate after every part.

## Part 1: rename

1. The exam-ready demo cat is now named **Lea**. Keep her fixed id. She is no longer in class 8.B (`class_id` null), so the live cat named Lea from the stage demo is the only Lea in the teacher app. She is only for jurors who try the exam and the diploma. Update the seed, the console output and the switch link text.
2. Remove "Micka" from the list of cat names. Leave no other cat named Mica or Micka.

## Part 2: seed with the new progression (needs TASK7 part 2)

1. A seeded student who fails a step check no longer stops. With probability 0.8 they reteach and pass. Otherwise the step stays `done` and they move on.
2. The students who stop early do so because they stopped studying: no activity in the last 4 to 9 days. Keep about 17 of 24 reaching the exam.
3. Every exam stores its grade with `gradeFor`. Keep the score bell curve with its peak at 5 or 6 of 8.
4. The teacher app covers the class 8.B and photosynthesis only. Seed no IoT data.

## Part 3: teacher app updates (needs TASK7 parts 2 and 3)

1. **Coverage heatmap:** a new cell state `done` (orange with "!"), and the legend updated.
2. **Prehľad:**
   - next to the score histogram, a second small chart "Známky": the count of students per grade 1 to 5, using each student's best grade;
   - the KPI "Priemer skúšky" also shows the average grade (for example "priemerná známka 2,4", with a decimal comma).
3. **Žiaci:**
   - a column "Známka" (the best grade);
   - a column "Kroky s chybou" (the count of `done` steps).
4. **Žiak:**
   - the header shows the best grade and the number of exam attempts;
   - the timeline shows each exam attempt with its grade.
5. **"Na zajtra":** misconceptions from steps that stayed `done` count as open. This is already true if "open" means "still wrong at the latest attempt"; check it.

## Part 4: forgetting in the teacher app (needs TASK7 part 4)

1. A KPI card "Zabúdajú": the number of students who have at least one forgotten slot in a topic without a finished exam.
2. A column with the same information in Žiaci.
3. The seed gives about 5 students notes older than 7 days on a step, so the KPI is not zero.

## Done check

1. `npm run seed:demo` twice gives the same output, and Lea's switch link works.
2. `/teacher`: the "Známky" chart, the average grade, orange `done` cells in the heatmap, and the "Zabúdajú" KPI.
3. `npm test` and `npx tsc --noEmit` pass. Push.
