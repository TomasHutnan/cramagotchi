# TASK 4: debug menu

A hidden panel for the team to reset, jump around, fill steps and inspect what the AI did, without clicking through the app. It is also used during the stage demo to jump to prepared states, so it must be reliable and invisible until opened.

Read `CLAUDE.md` first. The invariants still hold for everything the debug menu creates (for example, every note it creates has a source message).

## Enabling

- Server: all debug routes live under `/api/debug/*` and return 404 unless `DEBUG_TOOLS=1` is set in `web/.env.local`.
- Client: the panel is only rendered when `NEXT_PUBLIC_DEBUG_TOOLS=1`.
- Add both to `.env.example` (value `1`) with a comment.

## Opening and closing

Any of these opens the panel (it must not interfere with normal typing):
- typing the letters `debug` anywhere while no text field is focused
- tapping the cat 5 times within 2 seconds
- the URL parameter `?debug=1`

`Esc` or the close button closes it. Do not use browser shortcuts such as Ctrl+Shift+D (Chrome uses it) or Alt+Shift (Windows uses it to switch keyboard layout).

## Look

A dark overlay panel over the 440 px column, clearly different from the app's style, scrollable, with collapsible sections. Every action shows a short result line ("Done: step 3 is current"). After an action, the current screen refreshes its data.

## Sections and actions

### 1. State (read-only, at the top)
Cat id, name, level, `LLM_MODE`, `LLM_CACHE`, current step, each step's status, the current step's slots with status and counters, and the number of active and inactive notes.

### 2. Reset
- **Reset everything:** delete all cats, messages, notes, progress and checks; go to the naming screen.
- **Reset this step:** delete this cat's messages, notes, slot progress and checks for the current step; recreate the slots as `open`; mark the reading sheet as unseen.
- **New cat:** name field (default "Mica") and level chips; creates the cat and opens the path, skipping the naming screen.

### 3. Jump
- **Go to step N** (buttons 1 to 6): steps before N become `passed`, step N becomes `current` with fresh `open` slots, steps after N become `locked`.
- **Fill earlier steps:** a toggle used with "Go to step N": none, correct, or wrong. It injects notes for all slots of the earlier steps (see "Inject" below), so the final exam and later checks have something to work with.
- **Go to final exam:** all steps `passed`, using the "Fill earlier steps" setting, then open the exam.
- **Level:** switch the cat's level (younger, older, advanced) and rebuild the current step's slots.

### 4. Current step
For each slot of the current step (at the cat's level), a row with the slot question and four buttons:
- **Send ✓ / Send ✗:** sends the correct or wrong answer from `content/debug-answers.json` through the real teach API (classifier included). Use it to test the real flow.
- **Inject ✓ / Inject ✗:** writes the note directly, without an LLM call: it creates a student message (kind `debug`) with the answer text, a note under that slot with that message as its source, and marks the slot `answered`. Fast and deterministic.

Plus:
- **Run quick check now:** runs the step's check even if the step is not ready.
- **Demo script:** one button per entry in `demoScript` in `content/debug-answers.json`; sends that text through the real teach API for its step.

### 5. Switches
Stored server-side in memory (reset on server restart) and shown in the State section:
- **Allow paste:** turns off the paste refusal (the 300-character limit stays).
- **Skip reading sheet:** the "Najprv si prečítaj" sheet does not open automatically.
- **LLM mode override:** live or mock, without restarting the server. `client.ts` checks the override before the env value.
- **Cache mode override:** off, record or replay.
- **Show answer keys:** on the graded paper and result sheet, marks the correct option in small grey text. Debug only, never on by default.

### 6. Last AI calls
The last 10 LLM calls for this cat, newest first: kind (classify or answer), latency, cached or live, the parsed JSON output, and which deterministic overrides were applied (for example, "? rule: claim to guess"). Keep them in a server-side ring buffer. Never show the API key.

## Also fix

- A refused message (paste or over the length limit) should not stack: show the dizzy line as a temporary bubble that replaces the previous refusal bubble and disappears with the next real message.

## Tests

- Debug routes return 404 when `DEBUG_TOOLS` is not set.
- "Go to step N" leaves exactly one `current` step and the right `passed` and `locked` steps.
- "Inject" creates a note whose `source_message_id` points to an existing message.
- "Reset this step" removes only this step's data for this cat.

## Done when

1. Typing `debug` on the path screen opens the panel; Esc closes it.
2. "Reset everything", then "New cat" (older) opens the path with step 1 current.
3. "Go to step 3" with "Fill earlier steps: correct" shows steps 1 and 2 passed, and the notebook has their notes.
4. In step 3, "Send ✗" for the first slot produces a wrong note through the classifier, and the "Last AI calls" section shows the classify output.
5. "Inject ✓" fills a slot instantly and its dot fills.
6. "Go to final exam" with "Fill earlier steps: wrong" opens the exam, and the cat fails it with "Toto mám od teba" rows.
7. "Allow paste" lets a pasted message through.

Run tests and typecheck, commit: `git add -A; git commit -m "Debug menu"`, push, stop and report.
