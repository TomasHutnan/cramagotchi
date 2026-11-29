# Teach dialogue design

This replaces the free-form teach prompt. Read it fully before changing the teach flow.

## Why

One free-form LLM call was doing four jobs at once: running the conversation, writing the cat's questions, turning messages into notes, and deciding when a step is done. With no state, it drifted into other steps, repeated questions, and stored the student's guesses as facts.

The new split:
- **Content** defines what the cat asks (authored slot questions, never answers).
- **Code** runs the conversation (a small state machine per step) and picks the cat's lines.
- **The LLM** does one narrow job per message: it labels the message and turns claims into clean notes.

## Content model

In `content/topics/photosynthesis.json`:

- `levels`: `["younger", "older", "advanced"]`, `defaultLevel`: `"older"`.
- Each concept (step) has `slots`: the questions the cat asks, in order. A slot has:
  - `id`, for example `c1a`
  - `ask`: the question (`{ en, sk }`), the default wording for `older`
  - `askSimple`: a simpler wording, used when the student did not understand
  - `askByLevel` (optional): `{ younger: {en, sk}, advanced: {en, sk} }` overrides
  - `probe`: `"why"`, `"how"`, `"example"` or `null`. After the first claim for this slot, the cat asks one probe from the line pool.
  - `levels` (optional): the levels this slot exists for. Missing means all levels.
- `goalByLevel` and `sourceByLevel` (optional) override `goal` and `source` per level.
- Each exam question (`gym.questions`) has `slots` (the slots it depends on) and optional `levels`. Exam questions mix slots and test transfer.
- `checks.questions`: the quick check of each step. One question per slot, with `slots: [thatSlot]` and the same `levels` as the slot. The cat answers it from the notes under that one slot only, so a wrong note in any slot is caught by its own question, even when other slots are taught correctly.
- Slots contain questions only. They never contain answers or hints.

Content rules (schema test):
- at every level, every slot of that level has exactly one check question of that level, and that question names only this slot;
- at every level, every slot of that level is used by at least one exam question of that level;
- question ids are unique across `checks` and `gym`.

Resolution helpers (pure functions, `web/src/server/content/levels.ts`):
- `slotsFor(concept, level)`: slots that exist at this level, in order.
- `askFor(slot, level)`, `askSimpleFor(slot, level)`, `goalFor(concept, level)`, `sourceFor(concept, level)`: fall back to the default wording.
- `questionsFor(topic, level)`: exam questions. `stepQuestionsFor(concept, level)`: the step's check questions, in slot order.
- `findQuestion(topic, id)`: looks in `checks` and `gym` (old stored checks keep working).

## Levels

- The naming screen has a grade picker: "5. – 7. ročník ZŠ" = `younger`, "8. – 9. ročník ZŠ" = `older` (default), "Stredná škola" = `advanced`. It is stored on the cat (`cats.level`).
- The level decides: slot wording, which slots exist, the reading text, the exam questions, and the reading level of the notes.
- In a real product, the level comes from the school account or the teacher's class. No login in the demo.

## State

Table `slot_progress(cat_id, concept_id, slot_id, status, dont_know_count, confused_count)`.
- `status`: `open`, `probing`, `answered`, `skipped`.
- The **current slot** is the first slot (in order, at the cat's level) with status `open` or `probing`.
- The step is **ready** when no slot is `open` or `probing`.

`notebook_entries` gets a `slot_id` column. `messages` gets `slot_id` and `kind` columns.

## Message kinds

The classifier returns one `kind` per student message.

| kind | Meaning | Notes stored | State change | Cat reply (line pool in `content/cat-lines.json`) | Client action | Expression |
|---|---|---|---|---|---|---|
| `claim` | States something that answers a slot of this step | yes, each under its slot | see "Claims" below | `ack`, then a probe or the next slot's `ask`, or `ready` | | `gotit`, then `curious` |
| `extra` | States something, but it answers no slot of this step | no | none | `extra` + current `ask` | | `curious` |
| `guess` | An answer phrased as a question or a hedge ("korene?", "asi nie?") | no | none | `guess` | | `curious` |
| `dontKnow` | Says they do not know | no | `dont_know_count + 1` | 1st time: `dontKnow`. 2nd time: `dontKnowAgain`. While probing: `probeSkipped` + next `ask` (the probe is optional, slot becomes `answered`) | 1st: pulse "Pripomeň mi". 2nd: show "Preskočiť" | `thinking` |
| `confused` | Did not understand the cat's question | no | `confused_count + 1` | `confused` + `askSimple`. From the 2nd time also offer skip | 2nd: show "Preskočiť" | `thinking` |
| `incomplete` | An unfinished answer ("lebo..", "hmm"). Decided by code, see below | no | none | `incomplete` | | `curious` |
| `lost` | Code only: the classifier failed, or gave nothing usable for a finished message | no | none | `lost` | `refill` (put the student's text back in the input) | `thinking` |
| `repeat` | Code only: a claim whose notes the step already has | no | none | `repeat` + current `ask` (or `ready`) | | `gotit` |
| `retraction` | Takes back or directly contradicts one of this step's notes | yes, the new claim | retracted notes become inactive; see below | `retraction`, then continue as for `claim` | | `gotit` |
| `offTopic` | Not about the topic (greetings, jokes) | no | none | `offTopic` + current `ask` | | `idle` |

"Preskočiť" calls `POST /api/cats/:id/steps/:conceptId/skip`: the current slot becomes `skipped`, the cat says `skipped` + the next `ask` (or `ready`).

### Claims
For each note `{ slot, text }`:
1. Drop the note if `slot` is not a slot of this step at the cat's level.
2. Store it (post-processed by `notes.ts`) with `slot_id` and `source_message_id`.
3. Update the slot:
   - current slot, status `open`, has a `probe`, the message gave notes for exactly one slot, and the message has at most 8 words → `probing` (the cat asks the probe next). A long or multi-slot answer already explains itself, so it is not probed.
   - current slot, status `probing` → `answered`
   - any other case → `answered`
Then the reply: one `ack` line, then the probe line if the current slot is now `probing`, otherwise the next current slot's `ask`, otherwise the `ready` line.

### Retractions
1. Keep only retract ids that are active notes of this cat in this step. Mark them inactive.
2. Store the new notes as for claims.
3. A slot whose notes are now all inactive, and that got no new note, goes back to `open`.

## Code rules after the classifier (deterministic overrides)

- A message ending with "?" can never be a `claim` or `retraction`: turn it into `guess` and drop the notes. (`confused`, `offTopic`, `dontKnow` stay as they are.)
- `looksUnfinished(text)`: at most 3 words, or the text ends with "..", "…", "," or "-", or its last word is a connector (lebo, pretože, a, ale, že, keď, aby, alebo, takže, ktorý, ktorá, ktoré, potom, napríklad).
- The model says `incomplete`: keep it only if `looksUnfinished`; otherwise `lost`.
- A `claim` whose raw notes are empty: `incomplete` if `looksUnfinished`, otherwise `lost`.
- A `claim` whose raw notes were all dropped: `repeat` if at least one was a duplicate of an active note; otherwise `extra` if all had a slot id that is not in this step; otherwise `incomplete`.
- A failed classifier call (after retries): `lost`. Never `incomplete`: a long, correct message must never get "A? Dokonči to."
- Every text put into the classifier prompt (the student message, the questions, the notes, the cat's last line) is written with `JSON.stringify`, and straight double quotes in the student message are replaced with `'` in the model's copy only. The stored raw message stays unchanged.
- Notes are stored only for `claim` and `retraction`.
- Paste and length checks happen before the classifier (unchanged).

## Line selection

Lines come from `content/cat-lines.json`. The index is deterministic: `hash(catName + conceptId + messageCount) % pool.length` (the name trimmed and lower case, not the cat id, so a new cat with the same name replays the same lines). That keeps the stage demo repeatable with `LLM_CACHE=replay`. Replace `{ask}` placeholders if any.

The reply sent to the client:
```
{ kind, notes: [{ id, slotId, text }], retracted: [ids], lines: [string], expression, actions: ["pulseRemind" | "offerSkip" | "ready" | "refill"], slots: [{ id, status }] }
```
`lines` are shown as one speech bubble (joined with a space). Notes are shown as the handwritten strip above it.

## The classifier call (`web/src/server/ai/classify.ts`)

One LLM call per student message. Temperature 0. JSON output:
```
{ "kind": "claim|extra|guess|dontKnow|confused|incomplete|retraction|offTopic",
  "notes": [{ "slot": "c1a", "text": "Rastlina neje hlinu." }],
  "retracts": ["note-id"] }
```

Input to the call:
- the cat's level
- this step's slots at that level: id and question (level wording), and which one is current
- the cat's previous line (the last bubble)
- this step's active notes: id, slot, text
- the student message

Never include: the `source` text, concept descriptions, exam questions, answer keys.

### Prompt (draft; keep the rules, tune the wording)

```
You label one message from a student who is teaching a cat about a school topic.
You never answer, explain or correct anything. You only label and write notes.

Kinds:
- claim: the message states something that answers one or more of the step questions listed below.
- extra: the message states something about the topic, but it answers none of the listed questions.
- guess: the answer is phrased as a question or is a hedge ("korene?", "asi nie?", "možno").
- dontKnow: the student says they do not know.
- confused: the student did not understand the cat's question.
- incomplete: an unfinished answer ("lebo..", "hmm").
- retraction: the student takes back or directly contradicts one of the existing notes. List those note ids in "retracts", and write the new claim as notes.
- offTopic: not about the topic at all.

Notes (only for claim and retraction):
- One claim per note, a complete sentence in standard Slovak with correct diacritics, at most 120 characters.
- File each note under the slot id of the question it answers. Use the conversation to resolve "it", "that", "lebo".
- Keep the meaning exactly. A wrong claim stays wrong. Never add a fact the student did not say. Fix only the language.
- Reading level: younger = very simple words; older = normal school language; advanced = may keep technical terms the student used.

Reply with JSON only.
```

Few-shot examples for the prompt (these are different from the eval cases on purpose):
```
current slot c1a "Je rastlina hlinu?"  message "nn, hlinu nepapa"
-> {"kind":"claim","notes":[{"slot":"c1a","text":"Rastlina neje hlinu."}],"retracts":[]}

current slot c1b "Tak odkiaľ berie jedlo?"  message "ze vzduchu asi?"
-> {"kind":"guess","notes":[],"retracts":[]}

current slot c1b  message "nechapem otazku"
-> {"kind":"confused","notes":[],"retracts":[]}

existing note n7 (c1b) "Rastlina berie jedlo z pôdy."  message "zabudni na tu podu, je to zo vzduchu"
-> {"kind":"retraction","notes":[{"slot":"c1b","text":"Rastlina berie jedlo zo vzduchu."}],"retracts":["n7"]}

step 1, message "a rastliny aj dychaju"
-> {"kind":"extra","notes":[],"retracts":[]}

message "lebo"  -> {"kind":"incomplete","notes":[],"retracts":[]}
message "nevim" -> {"kind":"dontKnow","notes":[],"retracts":[]}
message "kedy mas narodeniny" -> {"kind":"offTopic","notes":[],"retracts":[]}
```

Mock mode: a rule-based classifier with the same output (filler and "?" rules, the first matching slot by keyword, the message cleaned by `notes.ts`). It only has to be good enough for tests and offline demos.

## Answering with slots (quick check and final exam)

The quick check uses the step's check questions; the final exam uses the exam questions. For each question at the cat's level:
1. **Notes:** the active notes whose `slot_id` is in `question.slots` (and exists at the cat's level). Most recent first, max 6.
2. **Gate:** no notes → `unknown = true`. The LLM is not called.
3. **Answer:** one LLM call that sees only the question, its options and those notes with ids (prompt in `TASK.md` section C). Temperature 0.
4. **Validate and grade in code:** unchanged from `CLAUDE.md`.

Embeddings are no longer needed for answering or teaching. Remove embedding calls from both paths. Keep the embeddings function in `client.ts`.

## Result sheet

- Wrong answer: the cat's line, the cited notes, and the raw student message behind each: "Toto mám od teba: '...'". Button "Nauč ma to znova": the cited notes become inactive, their slots go back to `open` if they have no active notes left, and the teach screen opens.
- Unknown: "Na toto mi nikto neodpovedal:" and the question of the first slot of `question.slots` that is `open` or `skipped`, in the level wording. Button "Nauč ma to": that slot goes back to `open` (if skipped), and the teach screen opens.
- Never show the correct answer.

## Teach screen additions

- A row of small dots in the header, one per slot: filled = answered, outlined = open, ring = probing, crossed = skipped.
- "Otestuj ma!" is shown only when the step is ready, and it pulses once when it appears.
- "Preskočiť" chip above the input when the server sends `offerSkip`.
- "Pripomeň mi" pulses for 3 seconds when the server sends `pulseRemind`.
- The first bubble of a step is the current slot's `ask` (the goal card stays in the header as the theme).

## Notebook

One page per step. On each page, the slots (at the cat's level, in order) are headings in the cat's question wording. The notes are listed under their slot in handwriting. Inactive notes are crossed out. Skipped slots show "(preskočené)". Locked steps show "???". It reads as a question-and-answer sheet written by the student.

## Evals

- `npm run eval:classifier`: runs `content/evals/classifier-cases.json` against the live model. Reports kind accuracy (per kind and overall), note slot accuracy, and the notes checks (`notesContainAny`, `notesMustNotContain`, matched without diacritics and case). Writes the result to `docs/EVALS.md`.
- `npm run eval:leak`: for each question and each option with a misconception, the notebook holds one note stating that misconception under the question's first slot. The cat should pick that option or nothing. A leak is when it picks the correct answer anyway (world knowledge leaking past the notebook). Report "X of N" in `docs/EVALS.md`.
- Hallucination on untaught questions is now impossible by construction (the slot gate runs before any LLM call). The test that proves it is a unit test, not an eval.

## Progression

- Step statuses: `locked`, `current`, `passed` (the latest check is all correct), `done` (checked, the latest check has errors).
- Any finished check unlocks the next step. A `done` step can be retaught and checked again; a passing check makes it `passed`.
- The final exam is available when every step is `passed` or `done`. It uses what the cat remembers, wrong notes included. The grade comes from `gradeFor` in code: 90% → 1 výborný, 75% → 2 chválitebný, 50% → 3 dobrý, 30% → 4 dostatočný, otherwise 5 nedostatočný. Retakes are allowed; the best grade counts.
- In a subject, the next topic unlocks after the first finished exam of the topic before it.

## Forgetting

- Time comes from `server/clock.ts` (real time plus a debug offset).
- Freshness of a slot, from its newest active note: 0 to 3 days `fresh`, 4 to 6 `fading`, 7 or more `forgotten`.
- A forgotten slot counts as empty in checks and the exam (`unknown`, no LLM call). When the step's teach screen loads, forgotten slots reopen and the cat asks them again. A new note makes the slot fresh.
- A topic with a finished exam does not forget.
- Home shows the cat's mood from the worst freshness of the current topic (pools `homeFading`, `homeForgetting`).

