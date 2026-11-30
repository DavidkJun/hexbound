# Evidence: T1 (#58), the tests on main and the new enemies

**Date:** 2026-11-30. **Under test:** `main` 70b1733 (stage 1 core #39 → #44, level 1 content #42, maps 2 and 3 #48, level 2 and 3 enemies #51, reward effects #47), merged into `test/stage-1` (PR #41).

## Tests

| Run | Result | File |
|---|---|---|
| Acceptance suite, including the stage 1 tests now in `tests/auto/` | **415 pass, 9 todo** (rules for systems not built yet: lava, ice, villages, lives…), 0 fail | [01-auto.log](01-auto.log), [auto-junit.xml](auto-junit.xml) |
| E2E on a local build | **25 / 25** | [02-e2e.log](02-e2e.log), [screenshots/](screenshots/) |

What changed in the tests, all because `main` changed and none because of a defect:

- **BUG-014** (`TC-MAP-12d`) and **BUG-016** (`TC-DES-02g`) are fixed in `main` (#44, #43). Their `it.fails` tests turned red as expected and are now regression tests. #17 and #19 are closed.
- **`TC-MAP-01a/b`:** a renamed copy of the example map is a real level file, so the loader now also asks for `levels.json` (the BUG-014 fix). The test only looks at the file under test; `TC-MAP-12d` covers `levels.json`.
- **`TC-DATA-02`:** `applyFreeze` has no amount since #37 (DD 4.7) → new `02f`; `gainStrength` joins the amount effects; new `02g`: reward effects (#47) on a card are rejected with `"gainKey" works only in blessings and event outcomes`.
- **`TC-SEED`:** since #40 the deal happens in `startRun` and `reduce` takes the content first. The checks are the same.
- **`FIGHT-83`:** the tutorial enemy may be dealt again as a normal enemy (DD 4.3 → Which enemy; `bog-rat` is both in the real data), so the test checks that the fight isn't the tutorial, not which enemy it is.
- **Stage 1 tests** moved from `tests/stage-1/` into `tests/auto/`: the core is in `main`.
- **E2E:** the build draws map 1 from `levels.json` since #43, so the terrain checks read that map instead of `_example.json`. The "waits for #38" marks are gone: #38 is merged.

## Fight length (FIGHT-90, #49)

Tool: [`tests/tools/fight-length.ts`](../../tools/fight-length.ts), real data and the real combat core, two scripted players (careful: blocks the next hit first; all-out: never blocks), 200 seeds per row, 60 / 60 health at the start of each fight. Decks: starter (level 1 normals), starter + 3 commons (level 1 elite and boss), starter + 4 commons + 1 rare (level 2), starter + 6 commons + 2 rares (level 3).

| Enemy | Health | Turns careful · all-out (median) | Player dies careful / all-out | Target |
|---|---|---|---|---|
| Level 1 normals | 24–34 | 3–4 · 2–3 | 0% | 2–4 ✓ |
| bog-troll (elite) | 50 | 6 · 5 | 0% | — |
| **goblin-chief at 70** (#49) | 70 | **9 · 6** | **0.5% / 0%** | 6–10 ✓ |
| Level 2 normals | 32–42 | 5 · 3–4 | 0% | 2–4: careful over |
| avalanche-golem (elite) | 70 | 10 · 7 | 0% | — |
| frost-giant | 100 | **17 · 10** | 0% / **13.5%** | 6–10: over |
| Level 3 normals | 36–50 | 4–6 · 3–4 | 0% | 2–4: careful over |
| obsidian-sentinel (elite) | 85 | 10 · 6 | **53.5% / 57%** | — |
| ember-dragon | 130 | **13 · 8** | **72.5% / 97%** | 6–10, but deadly |

Full table: [03-fight-length.log](03-fight-length.log). Options with other numbers, tried in memory only: [04-fight-length-options.log](04-fight-length-options.log).

**Limits:** no blessings, events, village rest or card removal exist yet, and the decks are random picks, not a build. Players arrive at a boss below full health, so the real death rate is higher than here. These are the numbers for the PM's decision in #49, not a verdict.
