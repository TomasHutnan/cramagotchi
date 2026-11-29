# Parallel sessions

Three Claude Code sessions work at the same time, each in its own folder and branch.

| Session | Folder | Tasks, in order | Dev port | LLM |
|---|---|---|---|---|
| `core` | the main checkout | TASK7 (new version) | 3000 | live (the only session that may call the gateway) |
| `ui` | `.claude/worktrees/ui` (branch `worktree-ui`) | TASK6 Part 4, then TASK9 | 3001 | `LLM_MODE=mock` |
| `teacher` | `.claude/worktrees/teacher` (branch `worktree-teacher`) | TASK10 | 3002 | `LLM_MODE=mock` |

## Rules

1. **Setup in a worktree:** run `npm install` in `web/`. `web/.env.local` is copied in by `.worktreeinclude`. In `ui` and `teacher`, set `LLM_MODE=mock` in that copy. Start the dev server with `npm run dev -- -p <port>`. Each folder has its own `web/data/app.db`, so the data in each folder is separate.
2. **Only `core` calls the live gateway.** The shared gateway rate-limits (HTTP 429). `ui` and `teacher` never run `eval:*` or live checks.
3. **Commit messages** start with the task and part, for example `TASK6 part 2: cat art and motions`. The other sessions use them to see what is on `main`.
4. **Integrate after every part, not at the end:**
   1. `npm test` and `npx tsc --noEmit` pass.
   2. Commit.
   3. `git fetch origin`, then `git rebase origin/main`.
   4. Run the tests again.
   5. `git push origin HEAD:main`. If the push is refused, repeat from step 3.
   `core` works on `main` directly: there, step 3 is `git pull --rebase` and step 5 is `git push`.
5. **Conflicts:**
   - `package-lock.json`: take the version from `origin/main`, then run `npm install` again.
   - `sk.ts`, `cat-lines.json`, the DB schema, `globals.css`: keep the additions from both sides.
   - Anything else: keep both behaviors. If that is not possible, stop and ask.
6. **Waiting for another session:** if a part needs work from another session (TASK9 and TASK10 name the TASK7 part they need), check `git log origin/main --oneline` for the commit message. If it is not there yet, do the next part you can do, or stop and say what you wait for.
7. **Owners:** `ui` owns the look of the student screens and `components/ui/`. `teacher` owns `/teacher/*`, `/leaderboard`, the seed and the class tables. `core` owns the teach, check and exam logic. Outside your area, change only what your task names.
8. **At the end,** on `main` in the main checkout: `npm run seed:demo`, then the full demo once.
