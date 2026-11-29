# web

Next.js app (student UI, teacher UI, API). See `../CLAUDE.md` for the rules and `../README.md` for the pitch.

- `npm run dev`: dev server (copy `../.env.example` to `.env.local`; `LLM_MODE=mock` runs offline)
- `npm test`: Vitest, always in mock mode
- `npx tsc --noEmit`: typecheck
- `npm run check:topics`: validate `../content/topics/*.json`

## Stage demo

The gateway is shared and rate limited, so the stage run replays recorded AI replies (`LLM_CACHE`, in `src/server/ai/client.ts`).

1. In `.env.local` set `LLM_MODE=live` and `LLM_CACHE=record`, then restart `npm run dev`.
2. Debug menu (type `debug`): "Reset everything", then "New cat" with the stage name (for example "Mica") and level.
3. Play the demo script exactly: the same cat name, the same messages in the same order (the debug menu's "Demo script" buttons send them for you). Every live reply is saved to `data/llm-cache.json`.
4. Set `LLM_CACHE=replay` and restart. On stage: reset, create the cat with the same name, play the same messages. The server log shows `cached` on each AI call; a miss falls back to a live call and is saved.

The cat's lines are seeded by its name (not its id), so a new cat with the same name says the same lines and sends the same prompts, which is what makes replay hit. Change one word or the cat's name and that call goes live.
