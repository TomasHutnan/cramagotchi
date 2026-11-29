# Plan

## Problem

- AI tutors that hold back answers are mostly ignored by students (Oreopoulos and Low, NBER 2026, a two-year study of Khanmigo).
- Students who use AI without guidance do better in practice and worse on the exam (Bastani et al., PNAS 2025).
- Passing is easy to measure. Understanding is not.

## Idea

The student teaches a cat that knows nothing. The cat can only use what it was taught. Its checks and exam show whether the student's explanations hold up, and point to the exact sentence that did not.

## Why it works

- Learning by teaching (the protege effect) is one of the best-supported methods in education research, from Betty's Brain (Vanderbilt and Stanford) to recent studies with LLM-based teachable agents.
- Read, close, explain from memory: that is retrieval practice, one of the strongest study methods.
- It works for new material (read the short text first) and for revision (skip it and teach from memory).

## Milestones

Do not start the next milestone before the current one runs on `main`.

### M1: Path and teaching
- Name your cat, path screen, teach screen with notes and follow-ups.
- 300-character limit, paste refusal, voice input.
- Done when: you can teach step 1 and see faithful notes, including wrong ones.

### M2: Quick check and result sheet
- Retrieval gate, answering, citation validation, grading in code.
- Graded paper with stamps, result sheet with "Toto mám od teba: '...'", reteach, pass, next step unlocks.
- Done when: teach wrong, fail, see the sentence, reteach, pass.

**Cut line: M1 and M2 are the demo. They must be solid before anything else.**

### M3: Final exam and share card
- Final exam with all questions on the same engine.
- `npm run seed:demo` also creates a cat that has finished all steps, so the demo can jump to the exam.
- Share card saved as PNG.

### M4: Evals
- `eval:hallucination` and `eval:faithfulness`, results in `docs/EVALS.md`. Tune `RELEVANCE_THRESHOLD`.

### M5: Teacher dashboard
- Seeded simulated class, histogram, misconceptions with example notes, coverage grid.

### M6: Polish
- Figma designs, cat art, stamp sound, streak, `LLM_CACHE` record and replay for the stage run.
