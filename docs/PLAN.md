# Project plan

## The one-line pitch

**Six teams built a tutor that hides the answer. We built a student that needs yours.**

## The problem

- Students ignore AI tutors that hold back answers. The two-year Khanmigo study (NBER, Oreopoulos and Low, 2026) found students used it on about a third of days and mostly tried to get answers out of it.
- AI-assisted students pass practice and fail the exam (Bastani et al., PNAS 2025). Teachers cannot see whether a student truly understands, only whether they passed.
- KPI's own LLM assessment assistant (Kormanik, Lukacova, Poruban, ICPEC 2025) hallucinated questions and changed scores when students argued. Grading with an LLM is fragile.

## The idea

Every student owns a creature that knows nothing. It learns **only** from the student. Then it fights gyms with that knowledge and can answer only from its notebook.

1. **Teach:** the student explains the topic in short messages. The creature restates what it understood in its notebook and asks "why?"
2. **Battle:** the creature answers a gym's questions using only its notebook. If nobody taught it something, it says so.
3. **Learn from the loss:** the student sees the exact sentence they taught that caused each wrong answer.
4. **Fix and win:** the student reteaches, the creature wins, and it evolves.

## Why it works

- **Learning by teaching** is one of the best-supported methods in education research (the protege effect; Betty's Brain at Vanderbilt and Stanford; LLM protege studies in 2025 with large gains).
- You cannot teach what you do not understand. The notebook is a live picture of what the student actually understood.
- It is a game students choose: ownership, growth, battles with friends.

## Why we win against the field

| | Other 8 teams | Us |
|---|---|---|
| Core | Tutor that hides answers (6 of 8) | Student is the teacher |
| Who uses it | University courses | Age 12 to university |
| Hallucinations | Guards against leaking answers | The creature cannot know what it was not taught, and we measured it |
| Scores | Mostly LLM-assisted | 100% from answer keys in code |
| Fun | Dashboards and chat | A creature game |
| AI literacy | None | Students feel "an AI only knows its data" (Slovak state curriculum, AI literacy) |
| Hardware | None | Stretch: the creature lives in an ESP32 device |

## Judge map

- **Owner (former teacher):** wants fun for lazy students and real teacher data (distributions). We give a game and a dashboard with score distribution and misconceptions.
- **Poruban (program comprehension, "Is the concept truly grasped?", KP Assistant):** we measure understanding through teaching, and no score comes from the LLM.
- **Binas (IoT, automated assessment, fun):** clean engineering, tests, and the hardware stretch.
- **Tkacova (AI in schools, ethics, AI literacy):** privacy by default, and the game teaches that an AI is only as good as what it learns.
- **Middle school student:** "a pet that gets smarter because of me." Every screen is clear to her.

## Team roles

- **P1 (backend and AI):** database, teach flow, battle flow, retrieval gate, evals.
- **P2 (frontend and game feel):** creature, teach screen, battle screen, loss screen, teacher dashboard.
- **A (design, pitch):** creature art and animation states, brand, deck, Devpost text, demo script, stage run.

## Milestones (in order; do not start the next before the current one runs on `main`)

### M0: Skeleton (P1 + P2)
- Create `web/` with Next.js, TypeScript, Tailwind, Vitest, `better-sqlite3`, `openai`, `tsx`.
- Env loading, `LLM_MODE=mock`, `ai/client.ts` with chat and embeddings.
- Topic loader and schema check for `content/topics/*.json`.
- Done when: `npm test` passes and a home page shows the two topics.

### M1: Teach (P1 API, P2 screen)
- Create a creature: nickname, look, class code, topic.
- Teach screen: chat on one side, live notebook on the other (stacked on mobile).
- 300-character limit, paste refusal, follow-up questions, source links.
- Done when: you can teach 5 messages and see faithful notebook entries, including wrong ones.

### M2: Battle and loss screen (P1 API, P2 screen)
- Retrieval gate, answer call, citation validation, code grading.
- Battle screen with HP bars and creature lines.
- Loss screen with "this is what you taught me" and "nobody taught me about <concept>".
- Done when: the full loop works: teach wrong, lose, see the bad sentence, reteach, win.

**This is the cut line. M0 to M2 must be perfect before anything else. They are the demo.**

### M3: Evals and numbers (P1)
- `eval:hallucination` and `eval:faithfulness`, results in `docs/EVALS.md`.
- Tune `RELEVANCE_THRESHOLD`.

### M4: Teacher dashboard and demo class (P2, P1 for SQL)
- `npm run seed:demo` creates a clearly labeled simulated class by teaching varied notebooks (some with misconceptions) and running real battles.
- Dashboard: score distribution, top misconceptions with example entries, coverage heatmap, inactive students.

### M5: Game feel (P2 + A)
- Evolution stages, mood animations, sounds, battle effects.
- Slovak UI pass.

### M6: Stretch, only if M0 to M5 are done
- Friend battles (for fun only; progress comes from gyms, to avoid the known "fight weaker opponents" exploit).
- ESP32 creature: a device polls `GET /api/device/:creatureId` for stage, mood and the last line, and shows the creature on its screen.

## Demo script (3 minutes)

1. **Hook (20 s):** "Six teams here built a tutor that hides the answer. Students ignore those. We built a student that needs yours."
2. **Teach (45 s):** a juror creates a creature on their phone and teaches it about falling objects. On purpose, they say "heavier things fall faster." The notebook writes it down faithfully.
3. **Battle (30 s):** the creature fights the gym and loses on the hammer-and-feather question.
4. **The moment (30 s):** the loss screen shows the juror's own sentence: "This is what you taught me: heavier things fall faster." They fix it in one message, battle again, and win. The creature evolves.
5. **Teacher view (30 s):** the class dashboard shows the score distribution and "12 creatures believe heavier objects fall faster."
6. **Trust (25 s):** "Our AI never grades. Answer keys do. And it cannot make up knowledge: in our test it answered without being taught X times out of 80." Close with "It works for a 12-year-old and for a CS student" and show the recursion gym.

## Pitch deck outline (A)

1. Hook line
2. The problem: tutors students ignore, AI that passes for them, LLM grading that breaks
3. The flip: the student is the teacher
4. Live demo
5. Why it works (learning by teaching evidence, one slide)
6. Trust: invariants and eval numbers
7. Teacher value: distribution and misconceptions
8. AI literacy and privacy (for schools)
9. Where it goes: any subject, any age, the ESP32 creature, class licenses
