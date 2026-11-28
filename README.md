# telit-1-ae

**Six teams built a tutor that hides the answer. We built a student that needs yours.**

Team ae, TELIT hackathon Kosice 2026, Challenge 1 "AI in Education: Raising the Bar".

## What it is

Every student owns a creature that knows nothing. It learns only from what the student teaches it. Then it fights gyms (fixed question sets) and can answer only from its notebook. When it loses, the student sees the exact sentence they taught that caused the loss, fixes it, and wins.

- **Learning by teaching:** you cannot teach what you do not understand.
- **No made-up knowledge:** the creature answers only from its notebook, and we measure how often it slips.
- **No AI grading:** every score comes from answer keys in code.
- **For teachers:** class score distribution and the misconceptions students actually taught.
- **For everyone from age 12 to university**, in any subject with explainable concepts.

## Run it

```
cd web
cp ../.env.example .env.local
npm install
npm run dev
```

Set `LLM_MODE=mock` in `.env.local` to run without a model.

## Docs

- `docs/PLAN.md`: outline, milestones, demo script
- `CLAUDE.md`: rules and architecture for AI-assisted development
- `content/topics/`: topics, misconceptions and gym questions with answer keys
