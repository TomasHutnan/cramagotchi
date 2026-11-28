# web

Next.js app (student UI, teacher UI, API). See `../CLAUDE.md` for the rules and `../README.md` for the pitch.

- `npm run dev`: dev server (copy `../.env.example` to `.env.local`; `LLM_MODE=mock` runs offline)
- `npm test`: Vitest, always in mock mode
- `npx tsc --noEmit`: typecheck
- `npm run check:topics`: validate `../content/topics/*.json`
