<p align="center">
  <img src="docs/img/logo-wordmark-transparent-large.png" alt="Cramagotchi" width="560">
</p>

<p align="center">
  <b>Most AI tutors hand you the answer. Cramagotchi needs yours.</b><br>
  A cat that knows nothing, learns only from what you teach it, and takes the exam for you.
</p>

<p align="center">
  <img src="docs/img/highlight-screens.png" alt="Cramagotchi screens: home, topics, learning path, final exam" width="900">
</p>

---

## Flip the classroom: the student becomes the teacher

You can't explain what you don't understand. Cramagotchi turns that into a game.

1. **Teach.** The cat asks short, curious questions. You explain in your own words by typing or speaking, up to 300 characters. Pasting is refused.
2. **It writes notes.** Each note stays linked to the sentence you wrote. If you teach something wrong, the cat writes it down wrong. It never corrects you.
3. **It takes the test.** The cat answers quick checks and the final exam **only from its notebook**. If you didn't teach it something, it says *"Nobody taught me that."*
4. **You see your own mistake.** A wrong answer shows the exact sentence you taught: *"Toto mám od teba: …"*. Reteach it, and the cat passes.

At the end you get a grade from 1 to 5 and a diploma to share. Your streak and your class's leaderboard keep you coming back. If you stop for a week, the cat starts to forget.

## The AI is honest, and we measured it

- **No made-up knowledge.** If none of the cat's notes cover a question, it answers "unknown" and the language model is never called. Every citation is checked in code.
- **The AI never grades.** Every question has a fixed answer key, and plain code does the scoring, totals and grades.
- **Wrong stays wrong.** We teach the cat common misconceptions on purpose and check that its notes keep them. Evals run against the live model; results are in [`docs/EVALS.md`](docs/EVALS.md).
- **Not a cheat machine.** The cat never explains the topic, never gives hints and never reveals answers. Short messages and the paste block mean the student has to do the thinking.
- **Privacy by design.** Students use a nickname and a class. The model only ever sees teaching text.

## Built for a real course on Monday morning

Cramagotchi comes with a **teacher app** that uses no AI. Every number on it is SQL and plain statistics:

- class overview with exam histogram, grade distribution, a coverage heatmap and who is at risk or forgetting
- **what the class taught wrong**, with the students' real sentences behind each misconception
- **projector mode**: turns a common class mistake into a ready-made opening for the next lesson
- **send back for repair**: one click crosses out the wrong notes and reopens the step for those students
- item difficulty per question, a verdict on whether the material is too easy or too hard, and difficulty levels you can switch per class
- assignments with due dates, and **grade export to CSV** for the school system

Topics are plain JSON files: steps, the cat's questions, misconceptions and keyed exam questions. The same model works from primary school to university: the demo includes **photosynthesis** (8th grade) and **MQTT** (university Internet of Things, with code). Each topic can be written at several levels: younger, older, advanced and university.

## It works, try it now

```
cd web
copy ..\.env.example .env.local
npm install
npm run seed:demo
npm run dev
```

- Student app: http://localhost:3000 (Chrome device view, iPhone 16 Pro Max)
- Teacher app: http://localhost:3000/teacher
- Runs fully offline with `LLM_MODE=mock` in `.env.local`. Any OpenAI-compatible endpoint works for live mode.
- `npm test` runs 346 tests, including checks that the cat never answers without notes and that every score is computed in code.

**Stack:** Next.js, TypeScript, SQLite, Tailwind, Vitest, and the Web Speech API for voice.

<p align="center"><sub>Team ae · TELIT Hackathon Košice 2026</sub></p>
