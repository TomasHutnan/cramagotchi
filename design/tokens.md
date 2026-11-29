# Design tokens

Colors are sampled from the Figma exports in `design/screens/`. The screens were drawn at 402 × 874. Build for 440 × 956 and keep the proportions.

## Font

- UI: **Nunito**, weights 700, 800, 900 (`@fontsource/nunito`). Buttons, headings and the cat's name: 900, uppercase.
- Notes in the cat's notebook: **Caveat** (unchanged), color `ink`.
- If the Figma font is not Nunito, change only this section.

## Colors

| Token | Hex | Use |
|---|---|---|
| `header` | `#F2D06C` | Top bar on Home, Topics, Path, Teach |
| `avatar-ring` | `#FCF0D8` | Ring around the round cat avatar |
| `name` | `#7B6152` | The cat's name in the header |
| `bar-track` | `#E1AE55` | Progress bar track |
| `bar-fill` | `#ACE03D` | Progress bar fill |
| `stage-top` | `#E4973B` | Orange background, top |
| `stage-horizon` | `#F5B64E` | Orange background, the light band about 55% down |
| `stage-bottom` | `#E7A743` | Orange background, bottom |
| `band` | `#FCE19A` | Pale bottom band on Home and the Name screen |
| `card-head` | `#FAD160` | Topic card head |
| `card-title` | `#CC9437` | Topic card title |
| `card-body` | `#FBE09B` | Topic card body |
| `text` | `#60605F` | Strong text on cards (current step) |
| `text-muted` | `#AEA07D` | Muted text on cards (passed and locked steps) |
| `primary` | `#B6F15B` | Primary button face, passed and current nodes |
| `primary-side` | `#79AB30` | Primary button 3D edge (shadow `0 6px 0`), node side, check icons |
| `primary-text` | `#4E7F1C` | Text on primary buttons (the Figma `#69942A` is too light to read on a projector) |
| `done-circle` | `#D9E87B` | Passed step circle on the topic card |
| `locked-circle` | `#E4D6B3` | Locked step circle on the topic card |
| `locked-face` | `#CCCCCC` | Locked node face on the path |
| `locked-side` | `#999999` | Locked node side and lock icon |
| `exam-face` | `#FAD160` | Final exam node face |
| `exam-side` | `#CC9437` | Final exam node side |
| `dashed` | `#636361` | Dashed "+ PRIDAJ" border and text |
| `paper` | `#FFFDF4` | Notebook paper (unchanged) |
| `paper-line` | `#B9D3EE` | Notebook lines (unchanged) |
| `ink` | `#233A8A` | The cat's handwriting (unchanged) |
| `sheet` | `#FFF8EC` | Chat sheet, bottom sheets, result rows |
| `outline` | `#1F1B16` | Cat bubble border, dark text |
| `wrong` | `#E5484D` | Cross stamps, "Toto mám od teba" box border, wrong rows |
| `wrong-bg` | `#FFF1F0` | "Toto mám od teba" box fill |
| `student-bubble` | `#F5B64E` | Student chat bubble (text `outline`) |

The orange background is `/bg/home.png` (cover). The CSS fallback is a vertical gradient: `stage-top` 0%, `stage-horizon` 55%, `stage-bottom` 100%.

## Shapes

- Primary button: height 64, radius 20, face `primary`, edge `0 6px 0 primary-side`, text 900 uppercase 24 px `primary-text`. Pressed: move down 4 px, edge 2 px.
- Secondary button: face `#FFFFFF`, 3 px border `bar-track`, edge `0 5px 0 bar-track`, text `name`.
- Dashed button: transparent, 3 px dashed `dashed`, radius 20, text `dashed`.
- Disabled: face `locked-circle`, edge `#CABD9A`, text `text-muted`.
- Cards and sheets: radius 28.
- Path nodes: 3D discs, face ellipse 88 × 58, side 10 px; exam node 110 wide.
- Header: height 88, avatar 56 px circle with a 3 px `avatar-ring`.

## Assets

| File | What |
|---|---|
| `web/public/bg/home.png` | Orange stage background |
| `web/public/bg/exam-hall.png` | Exam hall background; the floor shadow for the cat is at about 52% x, 64% y |
| `web/public/cat/idle.png` | The cat, front view, with its own shadow |
| `web/public/cat/path.png` | The cat, small 3/4 view, for the current path node |
| `web/src/app/icon.png`, `apple-icon.png` | App icon (orange) |

All assets are 1× exports. Replace them with 3× exports when available (same file names); no code change is needed.
