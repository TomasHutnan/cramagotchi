# Game design

## The loop

```
Name your cat
   ↓
PATH (home): steps of the topic, one unlocked at a time
   ↓
STEP: you read a short text (first visit only) → the cat asks its 2 or 3 questions one by one
      → you answer by typing or speaking → the cat writes notes under each question
      → all questions answered → "Test me!"
   ↓
QUICK CHECK: the cat answers the step's questions from its notebook (graded paper)
   ├─ pass → step done, next step unlocks, streak +1
   └─ fail → RESULT SHEET: "You taught me: '...'" → Reteach → check again
   ↓
FINAL EXAM after the last step (graded paper, all questions) → RESULT → SHARE CARD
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
| `proud.png` | Passed final exam, share card |

## Screens (student: 440 x 956, iPhone 16 Pro Max)

### 1. Name your cat
- The cat (`idle`) large in the center.
- One text field, "Ako sa bude volať?", placeholder "napr. Mica".
- Grade picker, three chips: "5. – 7. ročník ZŠ", "8. – 9. ročník ZŠ" (selected by default), "Stredná škola". It sets the cat's level.
- Button "Začať". The cat reacts with `gotit` when a name is typed.

### 2. Path (home)
- Top bar: the cat's name, streak (flame and number).
- Topic title: "Fotosyntéza".
- A vertical path of step bubbles (one per concept, in `order`): passed (filled), current (highlighted, the cat sits next to it), locked (grey with a lock).
- The final exam as a larger node at the bottom.
- Notebook button.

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

### 7. Share card
- The cat (`proud`), the exam name ("Záverečná skúška: Fotosyntéza"), the score, the list of steps covered, the streak and the date.
- Button "Zdieľať" saves the card as a PNG.

## Teacher dashboard (desktop, 1440 wide)

- Header: class name, "simulovaná trieda" label, number of students.
- Score histogram of final exams.
- "Čo trieda naučila zle": misconceptions ranked by count, each with 2 or 3 real example notes.
- Coverage grid: cats as rows, steps as columns (passed, in progress, not started).

## Not in the demo

Coins, outfits, wardrobe, evolution, other characters, predictions, battles, accounts, material upload. Leaderboards (friends, class, school; hidden by default, opt-in) are a later feature; a static screen is allowed only if everything else is finished.
