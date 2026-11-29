# Game design

## The loop

```
Name your cat
   ↓
HOME: the cat, "Začať učiť"
   ↓
TOPICS: one card per topic, "Štart"
   ↓
PATH: steps of the topic, one unlocked at a time
   ↓
STEP: you read a short text (first visit only) → the cat asks its 2 or 3 questions one by one
      → you answer by typing or speaking → the cat writes notes under each question
      → all questions answered → "Test me!"
   ↓
QUICK CHECK: the cat answers the step's questions from its notebook (graded paper)
   ├─ pass → step done, next step unlocks, streak +1
   └─ fail → RESULT SHEET: "You taught me: '...'" → Reteach → check again
   ↓
EXAM HALL after the last step → FINAL EXAM (graded paper, all exam questions) → RESULT → SHARE CARD
```

The student never answers a quiz question. The student explains; the cat answers with that explanation.

How a conversation is run (slots, message kinds, lines) is specified in `docs/DIALOGUE.md`.

## The cat

- One character for the demo: a black cat.
- Personality: deadpan, a bit skeptical, secretly proud of its student. Short sentences.
- Grammar: the cat is feminine in Slovak ("mačka": "naučila som sa", "verila som"). Never use gendered forms for the student; the juror may be a girl or a boy. Use neutral phrasing like "Toto mám od teba".
- Everything the cat says while teaching comes from the slot questions in the topic file and the line pools in `content/cat-lines.json`. Examples:
  - Probe: "Prečo?", "Daj mi príklad."
  - Guess: "Pýtaš sa ma, alebo mi to hovoríš?"
  - Ready: "Myslím, že to mám. Otestuj ma!"
  - Too long or pasted: "Príliš veľa veľkých slov naraz. Zatočila sa mi hlava. Povedz to po svojom?"
- In checks and exams (written by the answering call):
  - Unknown: "To ma nikto nenaučil."
  - Wrong: "Toto mám od teba: ... Tak som tomu verila."
  - Passed: "Hm. Nebolo to zlé."

### Expressions (file names in `web/public/cat/`)

| File | When |
|---|---|
| `idle.png` | Home, waiting |
| `listening.png` | The student is typing or the mic is on |
| `thinking.png` | Waiting for the AI, or thinking during a check |
| `gotit.png` | New notes were written |
| `curious.png` | Asking a question |
| `dizzy.png` | Message too long or pasted |
| `happy.png` | Correct answer, step passed |
| `sad.png` | Wrong answer, failed check |
| `shrug.png` | "Nobody taught me that" |
| `proud.png` | Passed final exam, diploma |

## Screens (student: 440 x 956, iPhone 16 Pro Max)

### 1. Name your cat
- The cat (`idle`) large in the center.
- A carousel of characters: Lea the cat (selectable), Drak, Vydra and Sova (locked, "Čoskoro").
- One text field, "Ako sa bude volať?", pre-filled with "Lea", placeholder "napr. Lea".
- Grade picker, three chips: "5. – 7. ročník ZŠ", "8. – 9. ročník ZŠ" (selected by default), "Stredná škola". It sets the cat's level.
- Button "Začať". The cat reacts with `gotit` when a name is typed.

### Navigation

```
/            no cat: Name screen; a cat: /home
/home              Home      "ZAČAŤ UČIŤ" → /subjects
/subjects          Predmety  a subject → /subjects/:subjectId
/subjects/:id      Témy      "ŠTART" → /path/:topicId
/path/:topicId     Path      a node → popover → /step/:id; exam node → /exam/:topicId
/step/:id    Teach     "Otestuj ma!" → check → graded paper → result sheet
/exam/:topicId     Exam hall "ŠTART" → final exam → graded paper with the grade → /diploma/:checkId
/notebook    from the notebook icon in the header of Home, Topics and Path
```
Back arrows: Topics → Home, Path → Topics, Teach → Path, Exam hall → Path, Notebook → the previous screen.

Look and colors: `design/screens/*.png` and `design/tokens.md`.

### 2. Home (`design/screens/home.png`)
- Header: round cat avatar, the cat's name, a progress bar (passed steps of the topic), streak (flame and number), notebook icon.
- The cat large on the orange stage. Tapping it makes it react with a short line (pool `pet`).
- A speech bubble with a status line from `content/cat-lines.json` (pool `home`).
- Button "ZAČAŤ UČIŤ".

### 2b. Topics (`design/screens/topics.png`)
- Header like Home, with a back arrow.
- One card per topic: the topic title, the subject, three rows of steps around the current one (passed, current, locked), button "ŠTART".
- "+ PRIDAJ" opens a static sheet "Ďalšie témy" with greyed topics marked "Čoskoro". It adds nothing (no upload).

### 2c. Path (`design/screens/path.png`)
- Header: back arrow, topic title, streak, notebook icon.
- A vertical zigzag of 3D nodes, one per step in `order`: passed (green with a check), current (green, the cat stands on it), locked (grey with a lock).
- The final exam as a larger gold node at the end.
- Tapping the current or a passed node opens a popover: step number, step name, the step's goal, button "UČIŤ" or "ZOPAKOVAŤ".

### 3. Step: Teach (the core screen)
- **Top:** the cat, reacting live (`listening` while typing or recording, `thinking` while waiting, `gotit` when notes arrive, `curious` with the next question).
- **Goal card** next to the cat: the step's `goal` (the theme of the step).
- **Progress dots** in the header, one per slot: filled = answered, outlined = open, ring = probing, crossed = skipped.
- **Read first:** on the first visit to a step, the step's `source` paragraph opens in a sheet ("Najprv si prečítaj"). The student reads it, closes it, and teaches from memory.
- **"Pripomeň mi" button:** opens the same sheet again later. The text is never visible while typing.
- **Chat:**
  - Student messages on the right.
  - The first cat bubble of a step is its first slot question.
  - Cat replies in two clearly different parts: a **notebook note** (handwriting on a paper strip with a small notebook icon, "Zapisujem si: ...") when notes were written, and a **speech bubble** with the cat's lines (an acknowledgement, then a probe or the next question).
- **Bottom:** text field with a 300-character counter, mic button, send button.
- **"Preskočiť"** chip above the input when the cat offers to skip a question.
- **"Otestuj ma!"** appears only when every question of the step is answered or skipped, and pulses once.

### 4. Quick check / final exam (graded paper)

The final exam starts in the **exam hall** (`design/screens/exam-hall.png`): the classroom background, the cat on the floor, a card "ZÁVEREČNÁ SKÚŠKA" with the topic, the number of questions and the line "{name} odpovedá len zo zošita. Pomôcť jej už nemôžeš.", and a button "ŠTART". The exam hall is locked until every step is passed.

- The cat's exam sheet: each question with the cat's chosen option in handwriting, or "To ma nikto nenaučil."
- Red-pen stamps land one by one (check or cross), about 0.4 s apart, with a stamp sound.
- Then the score, and the cat reacts (`happy`, `sad` or `proud`).
- Buttons: "Pozri chyby" (opens the result sheet) or "Ďalší krok" when passed.

### 5. Result sheet
- One row per question: green (correct), red (wrong), grey (not taught).
- Tapping a red row opens a bottom sheet:
  - the cat's `line`
  - **"Toto mám od teba: '...'"** with the original student message, large
  - button "Nauč ma to znova": the cat crosses out the old note in its notebook and the teach screen for that step opens
- Tapping a grey row: "Na toto mi nikto neodpovedal:" with the slot question, and "Nauč ma to".
- This sheet is the most important screen of the demo. Make it big and clear.

### 6. Notebook
- The cat's school notebook: one page per step. On each page, the cat's questions are headings and the notes are listed under them in handwriting. It reads like a question-and-answer sheet.
- Crossed-out notes stay visible, struck through. Skipped questions show "(preskočené)".
- Tap a note to see "Tvoje slová: '...'".
- Pages of locked steps show "???".

### 7. Diploma (`/diploma/:checkId`)
- A certificate on paper: "DIPLOM", the cat, its name, the topic, the grade large (number and word, for example "1 · výborný"), the score small, the steps (✓ passed, ! done), the date, a seal.
- "ZDIEĽAŤ" saves it as a PNG. "POZRI CHYBY" opens the result sheet. Retakes are allowed; the best grade counts.

### 7b. Subjects and topics
- **Predmety** (`/subjects`): one card per subject from `content/subjects.json` (Biológia, Internet vecí with the badge "Vysoká škola"; Fyzika and Chémia greyed "Čoskoro").
- **Témy** (`/subjects/:id`): the topic cards of the subject, then greyed coming-soon topics. A topic card shows the best grade when an exam exists.

### 7c. Forgetting
- Notes fade: ink at 100% (fresh), 55% (fading), 25% with "zabudnuté" (forgotten, 7 days without review).
- The path shows "zzz" on a step with a forgotten slot. Home shows the sad cat with a line such as "Zabúdam… {question}" and the button "POMÔŽ JEJ SPOMENÚŤ SI".
- After a finished exam, the topic does not fade.

### 8. Leaderboard (`/leaderboard`)
- Opened from the trophy icon in the header of Home, Topics and Path.
- "Rebríček triedy · 8.B". Tabs: "Tento týždeň" (steps passed in the last 7 days) and "Séria" (streak). A third tab "Škola" is disabled ("Čoskoro").
- Rows: rank, the cat's avatar, the cat's name, the value. Never exam scores, never student names.
- The student is hidden from the other students by default. A switch "Zobraziť ma v rebríčku" (off) adds them. While hidden, the screen still shows "Tvoje miesto: 4. (vidíš ho len ty)".
- The student's own row is highlighted and pinned at the bottom when it is outside the top 10.

## Teacher app (desktop, 1440 wide, `/teacher`)

A desktop web app, not the phone frame. Left sidebar: the class ("8.B · Biológia", badge "simulovaná trieda"), then Prehľad, Žiaci, Chyby triedy, Otázky, Úlohy. Full spec in `TASK8.md`.

- **Prehľad:** KPI cards, the exam histogram (the bell curve), the top misconceptions, "Na zajtra" (what to open the next lesson with), the coverage heatmap, activity per day.
- **Žiaci:** a sortable table of all students with progress, exam score, open misconceptions, self-corrections, last activity and a risk flag with its reason.
- **Žiak:** one student: the cat's notebook in the student's own words (crossed-out notes and what replaced them), a timeline of checks, reteaching and the exam.
- **Chyby triedy:** every misconception the class taught, how many students, how many fixed it themselves, every student's sentence, the question that exposed it.
- **Otázky:** every question with first-try success and the most chosen wrong option.
- **Úlohy:** assign a topic with a due date; students see it on Home.

## Not in the demo

Coins, outfits, wardrobe, evolution, other characters, predictions, battles, accounts, material upload. School-wide and friends leaderboards (only the class leaderboard is in the demo).
