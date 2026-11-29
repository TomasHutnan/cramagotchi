# TASK 2: fixes after M1, connect the live model, clean notebook notes

Read this whole file first. `CLAUDE.md` and `docs/GAME.md` still apply. Do sections 1 to 4 in order, commit after each, then stop and report. After that, the next task is section C of `TASK.md` (M2).

---

## 1. Fixes from the M1 review

These come from screenshots of the running app (440 x 956).

1. **The path screen (home) is missing.** Build screen 2 from `docs/GAME.md` and `TASK.md` section B: top bar with the cat's name and streak, title "Fotosyntéza", a vertical path of 6 step bubbles (passed, current with the cat next to it, locked), a locked final exam node at the bottom, and a notebook button. After naming the cat, the app lands here. The back arrow on the teach screen and on the notebook goes here. A reload with an existing cat opens this screen.
2. **The goal card overlaps the chat when scrolling.** The teach screen must be a column: header (cat and goal card), then the chat as its own scroll container (`flex-1`, `overflow-y-auto`), then the footer ("Otestuj ma!" and the input bar). Nothing may be positioned over the chat. When the chat has messages, shrink the header: cat about 64 px, goal card as one line that expands on tap.
3. **The Next.js dev indicator** (the round "N" badge bottom left) covers the input. Turn it off in `next.config` (`devIndicators: false`).
4. **Cat name:** save it with the first letter capitalized ("mica" becomes "Mica").
5. The small expression label under the placeholder cat ("CURIOUS") may stay until the art arrives.

Commit: `git add -A; git commit -m "Path screen, teach layout fixes"`

---

## 2. Connect the live model

### Environment
The real values go into `web/.env.local` only. That file is gitignored. Never write the key into any other file, test, log line or commit.

```
LLM_MODE=live
LLM_BASE_URL=<gateway URL from the organizers>
LLM_API_KEY=<key>
LLM_CHAT_MODEL=deepseek-v4.1-flash
LLM_EMBED_MODEL=bge-m3
```

### Connection check: `npm run llm:check`
A `tsx` script that:
1. Prints the base URL and the model names (never the key).
2. Lists models with `GET /models`, if the gateway supports it.
3. Makes one chat call that must return the JSON `{"ok": true}` and prints the latency.
4. Makes one embedding call and prints the vector length (bge-m3 gives 1024).
5. Explains common failures in plain words:
   - 401: wrong key
   - 403 with an HTML body: a proxy or Cloudflare block; retry with an explicit `User-Agent` header
   - 404: wrong model name or wrong base URL path (check whether it needs `/v1`)
   - an empty message content: the model used its token budget on reasoning; raise `max_tokens`
   - invalid JSON: print the raw text

### Client hardening (`web/src/server/ai/client.ts`)
- Timeouts: 25 s for chat, 10 s for embeddings. One retry on network errors and 5xx.
- `temperature`: 0.3 for teach, 0 for answering.
- `max_tokens`: at least 1024, so a reasoning model does not return empty content.
- Ask for JSON with `response_format: { type: "json_object" }`. If the gateway rejects that parameter, send without it.
- Parse robustly: strip code fences, take the first `{...}` block, validate the shape in code. On invalid output: one retry, then a safe fallback (no notes, a neutral cat line).
- Embeddings: normalize vectors, store them as `Float32Array` blobs. Cache embeddings by text hash in the database, so question texts and repeated notes are embedded once.
- Log each call as one line on the server: kind, model, latency, ok or error. Never log the key or full prompts.

Commit: `git add -A; git commit -m "Live model connection and llm:check"`

---

## 3. Clean notebook notes

### What stays raw
The student message is stored exactly as typed, only trimmed. "Tvoje slová" and "Toto mám od teba" show it raw. The student's own words are the point of that moment.

### What gets cleaned: the notes
Notes are what the cat writes into its notebook. Rules:
- Standard Slovak with correct diacritics and spelling. Slang becomes plain words ("papa" becomes "živí sa").
- No filler: drop "nooo", "lebo", "no", "akože", emojis.
- One claim per note, a complete sentence, at most about 120 characters.
- Resolve pronouns from the conversation ("lebo ho berú listy" after a question about carbon dioxide becomes "Listy berú oxid uhličitý.").
- **Keep the meaning exactly.** A wrong claim stays wrong. Never add a fact the student did not say. Never fix the content, only the language.
- A message without a claim (a filler, "neviem", a greeting, a joke) produces **no note**.

### Prompt
Add these rules to the teach system prompt from `TASK.md`, plus these examples (keep them in the prompt as few-shot examples):

```
Student: "nooo rastlina papa oxid uhlicity, nie zeminu"
understood: ["Rastlina sa živí oxidom uhličitým, nie zeminou."]

Student: "rastlina je hlinu cez korene"
understood: ["Rastlina sa živí hlinou, ktorú berie koreňmi."]

(after the cat asked "Odkiaľ berie oxid uhličitý?")
Student: "lebo ho berú listy zo vzduchu"
understood: ["Listy berú oxid uhličitý zo vzduchu."]

Student: "rastlina si vyrobi cukor sama a potrebuje na to svetlo a vodu"
understood: ["Rastlina si cukor vyrába sama.", "Na výrobu cukru potrebuje svetlo a vodu."]
(Nothing about carbon dioxide is added, because the student did not say it.)

Student: "lebo.."
understood: [], mood: "curious", followUp: "Lebo čo?"

Student: "neviem"
understood: [], mood: "confused", followUp: "Ani ja nie. Pozri si Pripomeň mi a potom mi to povedz."

Student: "ahoj mica"
understood: [], mood: "curious", followUp: "Ahoj. Tak odkiaľ berie rastlina jedlo?"
```

When the student says they do not know ("neviem", "netuším", "nevieme"), the cat points to the "Pripomeň mi" button, and the client makes that button pulse for a few seconds. This is not tutoring: the cat only points to the reading, it explains nothing.

### Post-processing in code (`web/src/server/game/notes.ts`, pure functions)
- Trim, capitalize the first letter, end with a period if there is no end punctuation.
- Drop notes under 8 characters.
- Max 3 notes per message, max 140 characters each.
- Skip a note if the same step already has an active note with the same text (case-insensitive, ignoring punctuation).

### Mock mode must behave the same way
- Filler detection (a short list: neviem, netuším, lebo, no, ok, hm, ahoj, jasné, and messages under 3 words without a verb-like word) returns no notes.
- Otherwise: one note, the message with filler words removed, run through the post-processing.

### Tests
- `notes.ts`: capitalization, period, length limits, deduplication.
- Mock teach: "neviem" and "lebo.." produce no notes; a normal sentence produces one cleaned note.
- The teach API stores the raw message unchanged.

Commit: `git add -A; git commit -m "Clean notebook notes"`

---

## 4. Live run (done when)

With `LLM_MODE=live` and a fresh cat:
1. `npm run llm:check` passes.
2. "nooo rastlina papa oxid uhlicity, nie zeminu" gives the note "Rastlina sa živí oxidom uhličitým, nie zeminou." or very close.
3. "lebo.." and "neviem" give no notes; "neviem" makes the cat point to "Pripomeň mi", and the button pulses.
4. "rastlina je hlinu cez korene" gives a note that **keeps the wrong claim**.
5. The notebook shows the cleaned notes; tapping one shows the raw message under "Tvoje slová".
6. The path screen works, the chat does not overlap, and no "N" badge is visible.

Write any prompt changes you made into `docs/DECISIONS.md`. Commit, push, stop and report. The next task is `TASK.md` section C (M2).
