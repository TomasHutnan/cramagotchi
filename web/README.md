# web

The Cramagotchi app: the student UI, the teacher UI (`/teacher`) and the API. See `../README.md`.

- `npm run dev`: dev server (copy `../.env.example` to `.env.local`; `LLM_MODE=mock` runs offline)
- `npm run seed:demo`: demo classes for the teacher app
- `npm test`, `npx tsc --noEmit`: tests and typecheck
- `npm run eval:classifier`, `npm run eval:leak`: evals against the live model, results in `../docs/EVALS.md`
