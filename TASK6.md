# TASK 6: UI pass and navigation

Read `CLAUDE.md`, `docs/GAME.md` (the "Navigation" section and screens 2, 2b, 2c are new) and `design/tokens.md`. The designs are in `design/screens/`. They were drawn at 402 × 874: build for 440 × 956 and keep the proportions. Not pixel-perfect.

**Rule for gaps:** where a PNG exists, the PNG decides the look and this file decides the behavior. Where no PNG exists, this file decides both.

## Working next to TASK5 and TASK7

Another Claude Code session (`core`) runs TASK5 and TASK7 at the same time, and a third (`teacher`) runs TASK8. Read `docs/PARALLEL.md`. To avoid conflicts:
- This task owns the look: pages, components, `Cat.tsx`, `globals.css`, `layout.tsx`, icons, the new routes `/home`, `/topics`, `/exam` (screen only).
- Do not change server logic. New read-only view helpers are fine (for example `server/homeView.ts`).
- Part 4 restyles screens that TASK5 also touches (`TeachScreen`, the result sheet). Do Part 4 only after TASK5 is on `main`.
- Pull `main` before each part. Run `npm test` and `npx tsc --noEmit`, commit and push after each part.

## Part 1: foundation

1. Font: Nunito 700, 800, 900 with `@fontsource/nunito` for all UI text. Caveat stays for notes.
2. Tokens: every color in `design/tokens.md` as a CSS variable and a Tailwind theme color in `globals.css`. Replace the old orange `accent` buttons.
3. Shared components in `components/ui/`:
   - `Button`: `primary` (3D green), `secondary`, `dashed`, plus a disabled state, all as in "Shapes". Pressed: move down 4 px.
   - `Header`: avatar, name and progress bar on the left; a right slot (streak, notebook icon; TASK8 adds a trophy icon there); an optional back arrow before the avatar.
   - `Sheet`: bottom sheet, `sheet` color, handle, radius 28, dimmed backdrop, closes on backdrop tap.
   - `Stage`: the orange background (`/bg/home.png`, cover, with the CSS gradient as fallback).
4. App icon: `web/src/app/icon.png` and `apple-icon.png` are in this change. Delete `web/src/app/favicon.ico`.

## Part 2: the cat

1. `Cat.tsx` shows `/cat/<expression>.png`. A list `CAT_ART` in the file names the files that exist. Now that is `idle` only, plus `path.png`, which is only used on the path node. Every other expression uses `idle.png` with a CSS motion, so the states still look different:
   - `listening`: scale 1.03, 4 px up
   - `thinking`: slow sway, rotate ±3°
   - `gotit`: one hop, 10 px, 300 ms
   - `curious`: tilt, rotate −8°
   - `dizzy`: the existing wobble
   - `happy` and `proud`: two hops
   - `sad`: sink 6 px and brightness 0.9
   - `shrug`: tilt, rotate 6°
   When the designer adds a PNG, adding its name to `CAT_ART` is the only change.
2. Remove the expression caption under the cat (this also completes TASK5 Part 5). Keep `data-expression`.
3. Use `next/image`; `priority` on the large cat.
4. Add two pools to `content/cat-lines.json` and to the loader schema (optional pools):
   - `pet`: "Hm?" / "Neruš, premýšľam." / "Mňau. Teda... áno?" / "Učiť sa budeme, alebo ma budeš hladkať?"
   - `home` (an object, not a list): `new`: "Ja neviem vôbec nič. Naučíš ma?"; `inProgress`: "{topic}: mám {passed} z {total} krokov. Pokračujeme?"; `ready`: "Myslím, že som pripravená na skúšku."; `done`: "Skúšku mám za sebou: {score} z {total}."
   Give each its `en` text too.

## Part 3: navigation and the new screens

The map is in `docs/GAME.md`, section "Navigation". `/` shows the Name screen when there is no cat and redirects to `/home` when there is one (today it goes to `/path`). Every redirect that went to `/path` as "home" now goes to `/home`.

### Name screen (`/`)
Same look as Home without the header: the orange stage with the large cat, then the `band` area with the label "Ako sa bude volať?", the name field (placeholder "napr. Mica"), the three grade chips (unchanged), and the primary button "ZAČAŤ", disabled until a name is typed. After the cat is created, go to `/home`.

### Home (`/home`, `design/screens/home.png`)
- Header:
  - the avatar (`idle.png` cropped to the head in a 56 px circle) and the cat's name in uppercase;
  - the progress bar = passed steps / (steps + 1), where the exam counts as the last part;
  - on the right: the streak (flame and number, hidden at 0) and the notebook icon button (to `/notebook`).
- The stage with the large cat (about 300 px tall), standing on the floor.
- Above the cat, a speech bubble with the `home` line that fits the state:
  - no step passed: `new`;
  - some steps passed: `inProgress`;
  - all steps passed and no exam: `ready`;
  - an exam exists: `done`, with the latest exam score.
- Tapping the cat plays the `gotit` motion and shows a `pet` line in the bubble for 2 s. Pick lines in turn, not at random.
- The `band` area with the primary button "ZAČAŤ UČIŤ" (graduation cap icon) to `/topics`.

### Topics (`/topics`, `design/screens/topics.png`)
- The same header as Home, with a back arrow to `/home`.
- One card per visible topic (photosynthesis; recursion stays hidden):
  - Card head: the topic title in uppercase ("FOTOSYNTÉZA") and the subject on the right ("Biológia"; map `subject` to a Slovak label in `sk.ts`).
  - Card body: three rows on a vertical rail, using the step names from content.
    - Normal: the last passed step (check circle, muted), the current step (green number circle, strong text), the next locked step (beige number circle, muted).
    - At the start: the current step and the next two locked steps.
    - When all steps are passed: the last passed step, then "Záverečná skúška" as the current row (school icon).
  - Primary button "ŠTART": to `/path`, or to `/exam` when all steps are passed.
- Dashed button "+ PRIDAJ": opens a sheet "Ďalšie témy" with four greyed rows marked "Čoskoro": "Bunka", "Dýchanie rastlín", "Potravové reťazce", "Kolobeh vody". Nothing else happens.

### Path (`/path`, `design/screens/path.png`)
- Background: the orange stage, fixed while the path scrolls.
- Header (sticky, `header` color): back arrow to `/topics`, the topic title, the streak, the notebook icon.
- Nodes, zigzag as now, without labels:
  - passed: 3D green disc with a check;
  - current: green disc with a soft glow, and `path.png` (about 110 px tall) standing on it;
  - locked: grey disc with a lock;
  - final exam: a larger gold disc with a school icon.
- Tap the current or a passed node: a popover card (`sheet` color, pointer to the node) shows "KROK 4" (small), the step name (bold), the step's goal, and the primary button "UČIŤ" (current) or "ZOPAKOVAŤ" (passed), which goes to `/step/:id`. A tap outside closes it.
- Tap a locked node, or the exam node before every step is passed: the node shakes for 300 ms.
- Exam node when unlocked: to `/exam`.
- On load, scroll so that the current node is in the middle.

### Exam hall (`/exam`, `design/screens/exam-hall.png`)
- Background `/bg/exam-hall.png`, full screen (cover). `idle.png` stands on the floor shadow, which is at about 52% x and 64% y.
- Top: a back arrow to `/path`, and a `sheet` card with:
  - "ZÁVEREČNÁ SKÚŠKA";
  - the topic title;
  - "{n} otázok · {name} odpovedá len zo zošita. Pomôcť jej už nemôžeš." ({n} = the exam questions at the cat's level).
- Bottom: the primary button "ŠTART". It calls `POST /api/cats/:id/exam`, which returns `{ checkId }`, then goes to `/check/:checkId`.
  - The API comes from TASK7. If it answers 404, show "Skúška ešte nie je pripravená."
  - If not all steps are passed, show the disabled button "NAJPRV DOKONČI VŠETKY KROKY"; a tap goes to `/path`.
- Optional, only if it is easy: the topic name in chalk on the board (light grey, rotated −2°, 80% opacity).

## Part 4: restyle the existing screens (after TASK5 is on `main`)

1. **Teach:**
   - Header in the `header` color: back arrow, the title, the progress dots, and "Pripomeň mi" as a small secondary button.
   - Under the header, the orange stage with the cat (about 150 px, shrinking to 64 px after the first message, as now). The goal card is a speech bubble from the cat.
   - The chat sits on a `sheet` panel with a 28 px rounded top that overlaps the stage.
   - Cat bubble: white, 2 px `outline` border, radius 20. Student bubble: `student-bubble` with `outline` text. Note strips: unchanged.
   - Input bar: a white field with a 3 px `bar-track` border and the counter; the mic as a round 56 px secondary button; send as a round primary button.
   - "Otestuj ma!": full-width primary button. "Preskočiť": a small dashed chip.
2. **Reading sheet:** the `Sheet` component. Title "Najprv si prečítaj" on the first visit and "Pripomienka" when "Pripomeň mi" opens it. Primary button "ROZUMIEM".
3. **Check runner:** the orange stage, the cat `thinking`, and the text "{name} píše test…".
4. **Graded paper:**
   - the orange stage, with the ruled paper as a card with a shadow;
   - cross stamps in `wrong`, check stamps in `primary-side`, the score in Nunito 900;
   - passed: primary "ĎALŠÍ KROK"; failed: primary "POZRI CHYBY"; and a text link "Na cestu" (to `/path`).
5. **Result sheet:**
   - rows as `sheet` cards with a border: `wrong` (wrong), `primary-side` (correct), `#CABD9A` (unknown);
   - the detail sheet shows "Toto mám od teba:" in a box with a 4 px `wrong` border on `wrong-bg`, and the student's sentence in Nunito 900, 28 px;
   - primary button "NAUČ MA TO ZNOVA".
6. **Notebook:** the `sheet` background, one page per step with step-number tabs at the top. Keep the paper style. The back arrow goes to the previous screen, or to `/home` if there is none.

## Done check

1. A new browser profile: `/` (name a cat) → `/home` → `/topics` → `/path` → the node popover → teach → "Otestuj ma!" → graded paper → result sheet → back to `/path`.
2. The notebook icon works from Home, Topics and Path, and its back arrow returns.
3. With a locked exam: `/exam` shows the disabled button, and the exam node shakes.
4. No screen shows the old orange accent buttons or an expression caption. Every button uses `components/ui/Button`.
5. `npm test` and `npx tsc --noEmit` pass. Push.
