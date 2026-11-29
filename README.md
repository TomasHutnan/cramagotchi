# telit-1-ae

**Most AI tutors hide the answer. We built a student that needs yours.**

Team ae, TELIT hackathon Kosice 2026, Challenge 1 "AI in Education: Raising the Bar".

## What it is

You teach a cat that knows nothing. It learns only from what you tell it, step by step along a path. Then it takes a check using only its notebook. When it gets something wrong, you see the exact sentence you taught that caused it, fix it, and it passes.

- **Learning by teaching:** you cannot explain what you do not understand.
- **No made-up knowledge:** the cat answers only from its notebook, and we measure how often it slips.
- **No AI grading:** every score comes from answer keys in code.
- **For teachers:** what the class taught wrong, with real examples.

## Run it

```
cd web
copy ..\.env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000 in Chrome, device view iPhone 16 Pro Max. Set `LLM_MODE=mock` in `.env.local` to run without a model.

## Docs

- `docs/GAME.md`: gameplay loop and screens
- `docs/PLAN.md`: milestones
- `CLAUDE.md`: rules and architecture for AI-assisted development
- `content/topics/`: topics, path steps and exam questions with answer keys
