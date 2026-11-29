# TASK: migrate M0 to the new design, then build M1 (and later M2)

Read this whole file before you change anything. Then read `CLAUDE.md`, `docs/GAME.md` and `docs/PLAN.md`. Those three files were rewritten and are now the source of truth. Where they disagree with the code you wrote earlier, the documents win.

Do **section A and section B only**, then stop and report. Section C (M2) is for the next session.

---

## Context: what you built before, and what changed

You built M0 against an older design. That design is gone. The table lists every change.

| Old design (in the current code) | New design |
|---|---|
| A generic "creature" with a look and a nickname, class code | One black cat. The student only types the cat's name. No class code, no look picker, no accounts. |
| Home screen lists two topics (falling objects, recursion) | Home screen is the **path** of one topic: `content/topics/photosynthesis.json` |
| `falling-objects.json` | Deleted. Remove every reference and fix tests that used it. |
| `recursion.json` shown in the UI | Stays in `content/topics/` but is **hidden**: it has no path fields. |
| Gyms, arenas, battles, HP bars, "pošli ho do boja" | A path of **steps**. Each step ends with a **quick check**. The path ends with a **final exam**. The JSON key is still `gym`; the UI never says gym, arena or battle. |
| Battle endpoint | One answering engine shared by quick check and final exam (section C). |
| Evolution stages | Removed. A streak replaces them. |
| `/api/creatures/...` routes | `/api/cats/:id/...` routes (see below) |
| Concepts had only `id`, `name`, `description` | Concepts now also have `order`, `goal` and `source` (step fields). |
| A dev badge "Offline režim: falošné odpovede AI" on the page | No badges or mode labels on screens. Log the mode on the server instead. |
| Text-only input | Text input plus a mic button (Web Speech API, `sk-SK`). |

**Keep and adapt** the working infrastructure: `ai/client.ts`, mock mode, env loading, the database setup, the topic loader, existing tests. Do not rewrite what already works; change what conflicts.

---

## Section A: audit and migration

1. **Audit first.** List the files under `web/src/` and the tests. For each one, write one line in the chat: keep, change or delete, and why. Do this before you edit anything.
2. **Topic content:**
   - Update the topic types and the schema check for the new optional step fields `order`, `goal`, `source` (each text field is `{ en, sk }`).
   - A topic is a **path topic** when every concept has all three step fields. Only path topics reach the student UI.
   - Schema test additions: `order` values are unique and run 1..n; every step concept has at least one question.
3. **Rename** creature to cat everywhere (types, routes, tables, UI strings).
4. **Remove** battle, gym, arena, evolution and nickname or class-code code paths and strings.
5. **Database:** this is a local dev database, so you may delete `web/data/app.db` and recreate the schema. Suggested tables (adapt names to the existing code style):
   - `cats(id, name, created_at)`
   - `step_progress(cat_id, concept_id, status, source_seen, passed_at)` where `status` is `locked`, `current` or `passed`
   - `messages(id, cat_id, concept_id, role, text, created_at)` where `role` is `student` or `cat`
   - `notebook_entries(id, cat_id, concept_id, text, source_message_id, embedding, active, created_at)`
   - Section C adds `checks` and `check_answers`; do not create them yet.
6. **Mock mode** must stay fully offline and deterministic:
   - Mock embeddings: a hashed bag-of-words vector (for example 256 dimensions, normalized), so texts that share words get a higher cosine similarity. Tests for the retrieval gate depend on this.
   - Mock teach reply: `understood` = the student's message, shortened to one sentence; `followUp` rotates through a fixed list of Slovak follow-ups; `mood` = `gotIt`.
7. Run `npm test` and `npx tsc --noEmit`. Commit: `git add -A; git commit -m "Migrate M0 to path design and photosynthesis topic"`.

---

## Section B: M1, path and teaching

Build screens 1, 2, 3 and 6 from `docs/GAME.md`, and the teach API. Student screens are 440 x 956 (iPhone 16 Pro Max in Chrome device view). On a wider window, center a 440 px column.

### Screens

**1. Name your cat**
- Large cat placeholder (`idle`), one text field "Ako sa bude volať?" with placeholder "napr. Mica", button "Začať".
- Creates the cat, sets step 1 to `current` and the rest to `locked`, opens the path.
- Store the current cat id in a cookie or `localStorage`, so a reload returns to the path.

**2. Path (home)**
- Top bar: cat name, streak (flame and number; 0 is fine in M1).
- Title "Fotosyntéza".
- Vertical path of 6 step bubbles in `order`: passed (filled), current (highlighted, the cat next to it), locked (grey, lock icon). Each bubble shows the concept `name` in Slovak.
- Final exam node at the bottom, locked.
- Notebook button.
- Tapping the current step opens screen 3. Locked steps do nothing.

**3. Teach (the core screen)**
- Top: the cat placeholder showing the current expression (`listening` while typing or recording, `thinking` while waiting, `gotit` when notes arrive, `curious` with the follow-up, `dizzy` on a refused message).
- Under the cat: the goal card with the step's `goal`.
- **First visit to a step:** the `source` paragraph opens in a bottom sheet titled "Najprv si prečítaj", with a button "Rozumiem". Closing it sets `source_seen`. Later visits: only through the "Pripomeň mi" button. The source text is never visible while the input is focused.
- Chat:
  - Student messages on the right.
  - Each cat reply has two visually different parts: **notebook notes** (handwriting font such as Caveat, on a paper strip, with a small notebook icon and the prefix "Zapisujem si:") and a **speech bubble** with the follow-up.
- Bottom bar: text field with a counter (max 300), mic button, send button.
  - Typing over 300 characters is blocked in the field.
  - A paste (the `paste` event, or one input event that adds more than 40 characters and is not from the mic) sets a paste flag. The server refuses it, and the cat answers with the `dizzy` line from `docs/GAME.md`.
  - Mic: `webkitSpeechRecognition`, `lang = "sk-SK"`, interim results shown live in the field, auto-stop after 20 seconds, the student presses send. Hide the mic if the API is missing. Voice text is not a paste.
- When the current step has at least one active notebook entry, show the button "Otestuj ma!" above the input. In M1 it navigates to a placeholder page; section C wires it up.

**6. Notebook**
- One page per step, in `order`. Notes in the handwriting font.
- Tapping a note shows "Tvoje slová: '...'" with the original student message.
- Pages of locked steps show "???".

### Teach API

`POST /api/cats/:id/steps/:conceptId/teach` with body `{ text, pasted }`:
1. Validate: not empty, at most 300 characters, `pasted` must be false, the step must be `current` or `passed`. On a refusal, return the cat's dizzy reply and store nothing.
2. Store the student message.
3. One LLM call (prompt below) with JSON output `{ "understood": string[], "followUp": string, "mood": "gotIt"|"curious"|"confused" }`. Validate the JSON; on invalid output, retry once, then return a safe fallback reply with no notes.
4. Store each `understood` item as a notebook entry with `source_message_id`, `concept_id` and its embedding.
5. Store the cat's reply as a message. Return the reply and the new entries.

### Teach prompt (draft; keep the rules, tune the wording)

System:
```
You are a small black cat. You know NOTHING about any school subject. Everything you know comes from your student.
Write in Slovak. You are deadpan, curious and short. Use feminine grammar for yourself ("naučila som sa").
Never use gendered verb forms for the student.

Your job for each student message:
1. "understood": write 0 to 3 short notes, in simple Slovak, of what THIS message claims. Keep the student's claims
   exactly, even if they are wrong. Never correct the student. Never add facts that the student did not say.
   If the message has no claim about the topic (a greeting, a joke, nonsense), return an empty list.
2. "followUp": ask ONE short question about what the student just said: why, how, what if, or ask for an example.
   Never hint at a correct answer. Never suggest the student is wrong. Never explain anything yourself.
3. "mood": "gotIt" if you wrote notes, "curious" if you only ask, "confused" if the message made no sense.
Reply with JSON only: {"understood": [...], "followUp": "...", "mood": "..."}
```
User content: the step `goal` (your question to the student), the last 6 messages of this step, then the new student message. Never include the `source` text, the concept `description`, the questions or the answer keys.

### Tests for M1
- Topic schema: path topic detection, `order` 1..n, every step has at least one question, recursion is not a path topic.
- Teach: over 300 characters refused; `pasted: true` refused; nothing stored on refusal; entries store `source_message_id` and `concept_id`.
- Teach on a `locked` step is refused.
- Mock embeddings: two texts with shared words score higher than two unrelated texts.

### M1 is done when this manual run works (with `LLM_MODE=mock`, then once with the live gateway)
1. Name the cat "Mica". The path shows 6 steps, step 1 current, the rest locked.
2. Open step 1. The "Najprv si prečítaj" sheet opens. Close it.
3. Type: "Rastlina berie jedlo z hliny cez korene." A handwritten note appears that keeps the wrong claim, then a follow-up bubble.
4. "Otestuj ma!" appears.
5. Pasting text is refused with the dizzy line. A 301st character cannot be typed.
6. The mic fills the text field in Chrome.
7. The notebook shows the note on page 1; tapping it shows "Tvoje slová: 'Rastlina berie jedlo z hliny cez korene.'". Pages 2 to 6 show "???".
8. Reload: the app returns to the path with the same cat.

Then run tests and typecheck, and commit: `git add -A; git commit -m "M1: path, teach screen, notebook"`. Stop and report what works and what does not.

---

## Section C: M2, quick check and result sheet (next session, not now)

Build the answering engine from `CLAUDE.md` ("Answering"), screens 4 and 5 from `docs/GAME.md`, and the step unlock.

- Tables: `checks(id, cat_id, kind, concept_id, score, total, passed, created_at)` with `kind` = `step` or `exam`, and `check_answers(check_id, question_id, choice, unknown, correct, misconception_id, cited_entry_ids, line)`.
- `POST /api/cats/:id/steps/:conceptId/check` runs the questions whose `concept` is that step. All correct = passed: the step becomes `passed`, the next step `current`, the streak updates.
- Graded paper screen: the cat's answers in handwriting, stamps land about 0.4 s apart with a sound, then the score and the cat's reaction.
- Result sheet: red rows open "Toto mám od teba: '...'" with the original student messages behind the cited entries and a button "Nauč ma to znova". That button marks the cited entries inactive (they stay in the notebook, crossed out) and opens that step's teach screen. Inactive entries are never retrieved, so old wrong notes cannot conflict with the correction. Grey rows: "To ma nikto nenaučil: <concept name>". Never show the correct answer.

Answer prompt (draft):

System:
```
You are a small black cat taking a test. You may use ONLY the notebook notes given below. You know nothing else.
Believe your notes, even if one of them seems strange to you.
Pick the option that your notes support. If your notes do not let you choose, set "choice" to null.
List the ids of the notes you used in "citedEntryIds".
"line": one short deadpan sentence in Slovak, feminine grammar for yourself, that refers to your note,
for example "Mám zapísané, že rastlina berie jedlo z hliny."
Reply with JSON only: {"choice": "A"|"B"|"C"|"D"|null, "citedEntryIds": [...], "line": "..."}
```
User content: the question, its four options, and the retrieved notes with ids. Nothing else.

Tests: grading (correct, wrong, unknown, misconception mapping, step pass or fail), the gate never calls the LLM when no entry passes the threshold (spy on the client), invented citation ids count as unknown.

M2 is done when: teach the wrong sentence from M1, press "Otestuj ma!", the check fails on the oak question, the result sheet shows "Toto mám od teba: 'Rastlina berie jedlo z hliny cez korene.'", reteach with "Nie, cukor si vyrobí sama, hmota je hlavne z oxidu uhličitého zo vzduchu a z vody.", the check passes, and step 2 becomes current.
