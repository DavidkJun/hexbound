# Evidence: the map and fight screens, hand test through the screens (#27, #28, T2 #59)

**Date:** 2026-12-16. **Under test:** build `a322fe5` (`main` after #78; `src/`, `data/` and `design/` are the same as on `main`), built with `vite build` and served locally. **Browser:** Google Chrome, 1280 × 720 (one case at 960 × 540).

## What was run

| Run | Result | File |
|---|---|---|
| The 27 map screen cases and 31 fight cases through the screens: [`tests/e2e/screens.spec.ts`](../../e2e/screens.spec.ts), 54 tests, each named after its case | **47 pass, 7 fail.** The 7 fails are 7 of the bugs below; no test fails for any other reason | [e2e-screens.log](e2e-screens.log), [e2e-junit.xml](e2e-junit.xml), [e2e-report/](e2e-report/index.html), [screenshots/](screenshots/) |
| Combat unit tests, for the cases that are rules below the screen (TC-FIGHT-14, 24, 30) | 37 / 37 | [combat-unit.log](combat-unit.log) |
| Fight length simulator on the current data (TC-FIGHT-27) | level 1 normal fights: median 3–4 turns (careful), 2–3 (all-out) | [fight-length.log](fight-length.log) |

```
npx vite build --outDir <dir> && npx vite preview --outDir <dir> --port 4175
E2E_CHANNEL=chrome E2E_BASE_URL=http://localhost:4175/ E2E_OUT=tests/results/finish-t2 \
  npx --prefix tests playwright test --config tests/e2e/playwright.config.ts screens
```

**How the tests play.** A `?seed=N&debug` link opens the Level intro; the build logs the game state after every action. The tests read that state to know where things are (which card is where, what the enemy will do next) and act only by clicking the screen. In fights they pick cards with the game's own core: every order of this turn's playable cards is tried, and the best one is clicked. The seeds were chosen in memory with the same core, so each case comes up: seed 1 for most cases, 3 (Mire leech opens with Numbing bite), 14 (level 1 and 2 won the direct way, to reach the ice and the lava), 20 (Glimpse from the first reward) and 30 (Flash Freeze from the first reward).

## Counts

| Table | PASS | FAIL | OUTDATED | NOT RUN | Total |
|---|---|---|---|---|---|
| [TC-MAPSCR](../../test-cases/TC-MAPSCR-map-screen.md) | 22 | 2 | 3 (all 3 pass under the new rule) | 0 | 27 |
| [TC-FIGHT](../../test-cases/TC-FIGHT-fight-screen.md) | 24 | 6 | 1 (passes under the new rule) | 0 | 31 |

Of the 24 fight passes, 3 are below the screen: TC-FIGHT-14 and 24 by the unit tests, TC-FIGHT-27 by the simulator (their Auto column always said so). TC-FIGHT-30's screen part could not be reached; its FAIL comes from the build itself, see B-7.

## Bugs

Owners: screens are the UI / Level designer's (Lev Bereza, `koksha19`), rules the programmer's (`alomj`). "Seed" is the `?seed=` of the link; every bug replays from it.

**Triage (16.12, after the run):** B-1 to B-4 are animations: walking one tile at a time with "Walking…", the "−4" over the token, the DrawPile highlight and the Victory banner. The Finish plan cut "animations beyond hit feedback" (`plan/Finish_Plan.md` → What we cut), so they are **CUT**, not bugs; their tests are `test.fixme`. B-5 to B-8 are filed as BUG-020, 019, 021 and 022 on the Finish milestone; their tests are expected failures (`test.fail`). N-1 is the same defect as BUG-018 (#80), found by the browser runs in `finish-t3/`. After the triage the suite is green: 50 pass (3 of them expected failures), 4 skipped (CUT).

| ID | Case | Severity | Owner | Seed and steps | Expected | Actual |
|---|---|---|---|---|---|---|
| B-1: **CUT** | TC-MAPSCR-11 | Minor | UI / LD; the programmer for a walk in steps (`go` walks the whole route in one action) | 1. Start; plan [0,5], [0,4], [1,3]; Go | The token moves one tile at a time; Go shows "Walking…" and is disabled; tile clicks are ignored (map.md → Route planning 4, States → Walking) | The token jumps from the start to [1,3] at once; Go never shows "Walking…". Stopping on a location works |
| B-2: **CUT** | TC-MAPSCR-25 | Minor | UI / LD | 14. Win level 1 by [0,5]…[8,0]; level 2: [1,0], [2,0], [3,0], [3,1], then [2,1], then to the boss; level 3: [7,0], [6,1], [6,2] (lava) | "−4" in `text.danger` rises 24 px from the token and fades over 600 ms (map.md → Feedback on the map) | Health drops by 4 in the chip, but no number appears on the map |
| B-3: **CUT** | TC-FIGHT-13 | Minor | UI / LD | 1. Tutorial fight on [1,5]; End turn twice (turn 3 draws from an empty pile) | The `DrawPile` count highlights briefly (fight.md → States; screens.md) | The reshuffle works, nothing highlights: no class, colour or animation change |
| B-4: **CUT** | TC-FIGHT-21 | Minor | UI / LD | 1. Tutorial fight; win it | A "Victory" banner over the enemy for about 1 s, then the Card reward (fight.md → States; screens.md) | The last hit goes straight to the Card reward, whose title is "Victory". No banner |
| B-5 = [BUG-020](https://github.com/DavidkJun/hexbound/issues/82) | TC-FIGHT-28 | Minor | UI / LD | 1. Any fight; click DrawPile, DiscardPile, ExhaustPile | A list of the pile, as a plain `bg.panel` box until designed (fight.md → Elements, Not designed yet) | Nothing happens; the piles take no clicks |
| B-6 = [BUG-019](https://github.com/DavidkJun/hexbound/issues/81) | TC-FIGHT-29 | Minor | Programmer (`startPlayerTurn` in `src/core/fight.ts` clears the player's Chill in the same step that lowers the energy), then UI / LD | 3. Tutorial; skip the reward; [1,4], [1,3], [0,3]: the Mire leech shows Numbing bite; End turn | Turn 2: 2/3 energy and a "Chill 1" pill at `PlayerStatus` (fight.md → PlayerStatus: "Chilled shows here as Chill 1", G-21; `fight.png`) | 2/3 energy, no pill. `PlayerStatus` can never show Chill, also after ice. If the PM reads DD 4.7 ("then the player's Chill is removed") as "at the start of the turn", the design needs changing instead |
| B-7 = [BUG-021](https://github.com/DavidkJun/hexbound/issues/83) | TC-FIGHT-30 | Minor | UI / LD (and a text key in `data/text.json`) | — (found in the build, not on screen) | "Hand full" above `Hand` for 1.5 s when a card is drawn into a full hand (fight.md → Hand, G-37) | No "Hand full" text in `data/text.json`, no such element in `src/screens/fight/`. The rule itself (the card goes to the discard pile) passes in unit test `FIGHT-20` |
| B-8 = [BUG-022](https://github.com/DavidkJun/hexbound/issues/84) | TC-FIGHT-31 | Minor | UI / LD | 3. As B-6, look at the intent on turn 1 | The extra effect's 14 px icon in its own colour (fight.md → Intent with several effects): `intent.attack` for the attack | The extra icon is `text.muted` (`src/screens/fight/FightScreen.tsx`, `EnemyIntent`) |

### Found outside the cases

| ID | Severity | Owner | Seed and steps | Expected | Actual |
|---|---|---|---|---|---|
| N-1 = [BUG-018](../../bugs/BUG-018.md) | Minor | Programmer, with the PM (rule DD 4.8) | 1. Look at the label on [1,5] ("Goblin scout"); walk onto it | The map shows the enemy the player will fight | The fight is the tutorial's Bog rat. The tutorial replaces the enemy of the first monster tile (DD 4.8), but the map label and tooltip still name the dealt one. Checked on seed 1; it follows for any run whose first monster tile holds another enemy |

## OUTDATED cases and the rule that replaced each

| Case | The case said | The current rule | Source | Result |
|---|---|---|---|---|
| TC-MAPSCR-09 | Food short: "Not enough food", Go disabled | Moving is never blocked; each missing food costs 3 health; "Food runs out at step N: −X health"; Go enabled | G-09, DD 4.2, map.md → States | PASS |
| TC-MAPSCR-16 | The visited dot in `color.text.muted` | The dot in `color.label.bg` | G-13, map.md → Visited tile | PASS |
| TC-MAPSCR-27 | "Not enough food" | "Food runs out at step N: −X health" in `text.danger` | G-09, map.md → States | PASS |
| TC-FIGHT-06 | `Ration` costs 0 | Ration costs 1 (gain 1 food); the 0-cost cards are the commons Glimpse and Second Breath | level 1 content #42 (Decision log 30.11), `data/cards/starter.json` | PASS with Glimpse |

Cases that only waited for a `G-xx` answer (TC-MAPSCR-13; TC-FIGHT-11, 12, 14, 16, 17, 23, 29, 30) have the answer written into their Expected column and are not counted as OUTDATED. Tile coordinates moved from the example map to map 1, and the Bog rat's numbers (24 health, Bite 5) came from the content; neither is counted either.

## Notes

- **TC-FIGHT-19:** the enemy's turn takes no time: End turn is one action, and the state after it already has the enemy's move and the next turn. Nothing can be clicked in between, so the "disabled during the enemy's turn" look never shows. Counted as PASS.
- **TC-MAPSCR-22** answers the designer's open question: the visited dot is drawn on a visited village too, under its icon, which covers it.
- **TC-MAPSCR-24:** Not yet also clears the planned route.
- **TC-MAPSCR-19:** Go and Clear get the browser's own focus ring. Tiles can't be reached with Tab, so a route can't be planned without a mouse.
- **TC-MAPSCR-21:** the "marker and detail on one tile" part can't come up: no map has a location on a hazard tile.
- Visual comparisons: `mapscr-01-*.png` with `map.png`, `fight-01-*.png` with `fight.png`: same layout, sizes and colours; the differences are content only (map 1, real texts, Legend names capitalised). `mapscr-20-960x540.png`: the smallest text is about 10 px and still readable.
