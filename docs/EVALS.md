# Evals

Results of the evals against the live gateway. Each section is rewritten by its script.

<!-- classifier:start -->
## Classifier eval

`npm run eval:classifier`, 2026-11-29. Mode `live`, model `deepseek-v4.1-flash`, level `older`, 40 cases from `content/evals/classifier-cases.json`. Scored after the deterministic overrides (what the app stores). Note text is matched without case and diacritics.

| Measure | Result |
|---|---|
| **Kind accuracy (overall)** | **38 / 40 (95%)** |
| kind `claim` | 22 / 22 (100%) |
| kind `guess` | 3 / 4 (75%) |
| kind `dontKnow` | 2 / 2 (100%) |
| kind `confused` | 3 / 3 (100%) |
| kind `offTopic` | 3 / 3 (100%) |
| kind `extra` | 1 / 1 (100%) |
| kind `incomplete` | 2 / 2 (100%) |
| kind `retraction` | 2 / 3 (67%) |
| Note slots match | 24 / 25 (96%) |
| Notes contain an expected word | 25 / 25 (100%) |
| Notes keep out a forbidden word (wrong claims not corrected) | 1 / 1 (100%) |
| Retracted the right note | 2 / 3 (67%) |

Misses:

- "nooo rastlina papa oxid uhlicity, nie zeminu" (c1, slot c1a): expected `claim` in c1a, c1b, got `claim`: [c1a] Rastlina neje zeminu, ale oxid uhličitý.
- "ja neviem, mozno nie" (c1, slot c1a): expected `guess`, got `dontKnow`: no notes
- "rastlina hlinu neje" (c1, slot c1b): expected `retraction` in c1a, got `claim`: [c1a] Rastlina neje hlinu.
<!-- classifier:end -->

### Classifier observations (not scored by the eval)

- First live run (draft prompt from `docs/DIALOGUE.md`): 40 / 40. After adding the probe rule (answers to "Prečo?", "Ako?", "Daj mi príklad" are filed under the current question), 38 / 40; the two kind misses above repeated in a second run. The probe rule fixed a live done-check failure: "nasava ju korenmi" after "Ako to funguje?" on c1b was filed under c1a and the probe repeated.
- Case "jasne ze nie, si macka" became "… lebo mačka je mäsožravec": the model added a word the student did not say. The eval's word checks do not catch this.
- Live done-check: "lebo z nej rastie" became "Rastlina je hlina, lebo z nej rastie." ("is soil" instead of "eats soil"): Slovak "je" is both "eats" and "is", and the language fix changed the meaning.
- A second run in a row hit HTTP 429 (rate limit) from case 20 on; that run was discarded. 4xx errors are not retried, so a 429 during teaching gives the "incomplete" fallback.
