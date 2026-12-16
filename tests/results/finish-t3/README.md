# Finish T2 and T3 part 1: automated browser runs of the deployed build

**What this is.** The tester's script plays the real game in a browser, through its screens: it clicks the same buttons, tiles and cards a player clicks. It closes T2 (#59: level 1 on each route, the tutorial fight) and part 1 of T3 (#60: a full run, a death and a retry, Run over, the score).

**What this is not.** These are automated runs by the tester's script, not playtests with outside players. The script looks ahead with the game's own logic and the known seed, so it plays much better than a person. Its health and win numbers show that the screens and rules work. They are not balance data.

## Build and setup

| | |
|---|---|
| Date | 2026-12-16 |
| Build | https://davidkjun.github.io/hexbound/, BuildInfo `build a322fe5` (`main`, merge of #78) |
| Same build locally | `vite build` of `a322fe5` gives the same bundle (`index-DpGHpz0b.js`). The local run gave the same results, step by step (`local/playthrough/`) |
| Browser | Google Chrome 159, through Playwright 1.56.1, window 1280 × 720 |
| Spec | [`tests/e2e/playthrough.spec.ts`](../../e2e/playthrough.spec.ts), helpers in [`tests/e2e/playthrough/`](../../e2e/playthrough/) |
| Seeds | 1 (routes, full run, TC-T2-05), 7 (tutorial), 3 (deaths) |
| Reports | [`e2e-junit.xml`](e2e-junit.xml), [`e2e-report/`](e2e-report/index.html), numbers per test in [`playthrough/`](playthrough/), screenshots in [`screenshots/`](screenshots/) |

Run it:

```sh
E2E_CHANNEL=chrome E2E_BASE_URL=https://davidkjun.github.io/hexbound/ E2E_OUT=tests/results/finish-t3 \
  npx --prefix tests playwright test --config tests/e2e/playwright.config.ts playthrough
```

### How the script plays and what it checks

- **It sees** the state the build prints with `?debug` after every action. **It acts** only by clicking screen elements: `NewRunButton`, map tiles, `GoButton`, `HandCard1`…, `RewardCard1`…, `Rest`, `Blessing1`…, `Choice1`…, `RetryButton` and the rest.
- **After every click** it checks four things:
  1. Exactly one action reached the game.
  2. The new state is exactly the state that action gives. So the screen sent the right action, with the right card, tile or choice.
  3. The state changed. The game never got stuck.
  4. The screen for the new phase is shown.
- **On every step** it also checks the rules of DD §4, from `data/numbers.json` and the map files:
  - walking: food per step, hunger, lava damage
  - the boss confirm comes before the boss tile
  - Chilled and Rested in the next fight
  - fight, chest and locked chest rewards, and the boss heal
  - village prices
  - shrine offers
  - the score
- **It fails on** any page error or console error.
- **Decisions:** in a fight it tries every order of the cards in hand for this turn and keeps the best one. It takes good cards, rests when hurt and buys food when the path needs it. It picks the event choice with the best outcome that doesn't kill.

## Results

| Test | What | Deployed | Local |
|---|---|---|---|
| TC-T2-01 | Level 1, direct route, Level intro → Goblin chief | pass | pass |
| TC-T2-02 | Level 1, safe route (with one "Not yet" on the boss confirm) | pass | pass |
| TC-T2-03 | Level 1, rich route | pass | pass |
| TC-T2-04 | Tutorial fight: enemy, draw order, the 4 hints | **fail**: BUG-017 | **fail** |
| TC-T2-05 | The first monster tile shows the tutorial enemy | **fail**: BUG-018 | **fail** |
| TC-T3-01 | Full run, Main menu → Run over, every location type, ice, lava, score | pass | pass |
| TC-T3-02 | Death → Retry restores the level start; every life lost → Run over | pass | pass |

7 tests: 5 pass, 2 fail on real defects, filed as [BUG-017 (#79)](../../bugs/BUG-017.md) and [BUG-018 (#80)](../../bugs/BUG-018.md).

**Since then (16.12):** the hint check moved out of TC-T2-04 into its own test, `BUG-017 (#79) …`, and TC-T2-05 is now `BUG-018 (#80) TC-T2-05 …`. Both are expected failures (`test.fail`): they pass while the bug is there and turn red when it is fixed (`tests/bugs/README.md`). The suite is green: 8 pass, 2 of them expected failures. Re-run on the local build of a322fe5: same results. Each failing test still played to its end; only the defect's check failed. Over all the tests the script took more than 650 game actions, each a click. Every click sent the expected action. There were no page or console errors and no stuck states.

## TC-T2-01..03: level 1, Whisperwood, on each route

The routes are the map file's `intendedRoutes` (plan/route-intent.md). Seed 1. "Food at the boss" and "health at the boss" are taken when the boss confirm shows, on the tile before the boss.

| Route | Steps | Locations on the way | Food at the boss (of 13) | Health at the boss | Fights before the boss | Fight turns before the boss | Boss | Boss turns | Health after the boss |
|---|---|---|---|---|---|---|---|---|---|
| Direct | 10 | monster, elite, monster | 6 | 48 / 60 | 3 | 10 | won | 9 | 35 |
| Safe | 12 | monster, village (bought a card), monster | 4 | 59 / 60 | 2 | 5 | won | 10 | 49 |
| Rich | 11 | monster, chest, shrine, mystery, chest | 2 | 60 / 60 | 1 | 2 | won | 9 | 50 |

- The confirm dialog ("Fight the Goblin chief now?") showed on every route, with the player still next to the boss tile. The boss fight started only after "Fight", with the boss signature on screen.
- On the safe route the script first pressed "Not yet". The player stayed in place and the route was cleared. Then it planned the boss tile again and confirmed.
- The fights before the boss match the route intent (direct 3, safe 2, rich 1). So does the state at the boss: direct ends with the lowest health and a key, safe ends with a village purchase, rich ends with a blessing and the least food.
- Direct route, seed 1: the player fought the Bog rat twice, once at (1,5) (the tutorial) and once at (6,2). See BUG-018 (#80).

## TC-T2-04: the tutorial fight

Seed 7, the first monster tile (1,5).

| Check | Result |
|---|---|
| The first monster fight is the tutorial, against `bog-rat` | yes |
| Hand 1 = draw order 1–5 (Strike, Defend, Strike, Defend, Ice shard), in state and on screen | yes |
| Hand 2 = draw order 6–10 (Strike, Strike, Defend, Defend, Ration) | yes |
| 4 hints, one at a time, in the order intent → energy → block → End turn, with the text from `data/tutorial/tutorial.json`, "n of 4", Next … Got it | yes (`screenshots/tc-t2-04-hint-*.png`) |
| A hint button sends no game action | yes |
| No hint covers the hand or End turn (TutorialHints.tsx: "never over the hand or the button it points at") | **no**: hint 4 covers part of hand card 5 (BUG-017 (#79)) |
| The tutorial fight is won | yes, in 2 turns, no health lost |

## TC-T3-01: a full run

The run starts from the Main menu (`?debug`, no seed). The script fixes the browser clock, so the menu's seed is 1, and BuildInfo shows "seed 1". Then it clicks New run.

### Route and state per level

| Level | Route (tiles after the start) | Locations entered | Health at the boss | Food at the boss | Boss |
|---|---|---|---|---|---|
| 1 Whisperwood | 1,5 2,5 3,4 4,4 4,3 5,3 6,4 7,3 8,3 8,2 (swamp) 8,1 → 8,0 | monster (tutorial), elite (key), mystery, chest, locked chest (with the key) | 60 / 60 | 3 | Goblin chief, won in 5 turns |
| 2 Frostpeak Pass | 0,1 0,2 0,3 1,3 1,4 2,4 3,3 3,4 (ice) 3,5 3,6 4,6 4,5 5,5 6,5 7,5 → 8,6 | monster, village (food, rest, removed a card, bought a card), shrine, monster (Chilled and Rested), mystery, chest | 59 / 74 | 2 | Frost giant, won in 7 turns |
| 3 Ashen Citadel | 8,1 8,2 7,2 6,3 6,4 (lava) 6,5 5,5 4,5 3,5 2,5 1,5 → 0,6 | monster, chest, shrine, mystery, chest, monster | 73 / 74 | 5 | Ember dragon, won in 8 turns |

### Where health went

| Level | Lost | Gained |
|---|---|---|
| 1 | Bog troll (elite) −12, Goblin chief −6 | boss heal |
| 2 | Snow wolf −5, Snow wolf (Chilled) −5, Hermit's hut bargain −10 (for +6 max health), Frost giant −16 | rest (back to full), Heart of oak (+8 max health), boss heal +22 |
| 3 | lava −4, Ember dragon −2 | Wishing well +12 |

### Hazards

| Hazard | What happened | Screenshot |
|---|---|---|
| Swamp (level 1) | 2 food for the step onto (8,2) | — |
| Ice (level 2) | the step onto (3,4) cost 2 food (11 → 9). The Chilled badge showed on the player token, and TileDetails said "Chilled: −1 energy in the next fight". The next fight (Snow wolf) showed "Chilled: −1 energy on turn 1" and started with **2/3 energy**. | `tc-t3-01-map-chilled-after-ice.png`, `tc-t3-01-fight-chilled.png` |
| Lava (level 3) | the step onto (6,4) cost 1 food and **4 health** (65 → 61); the top bar showed it | `tc-t3-01-map-after-lava.png` |

### Run summary

| | |
|---|---|
| End | **Victory**, no deaths, 3 lives left |
| Score | 3000 (3 levels) + 710 (71 health) + 143 (143 gold) + 900 (3 lives) = **4753**, the same on screen as by the DD 4.1 formula |
| Run stats on screen | 9 fights won, 223 gold earned, 11 cards taken |
| Final deck | 20 cards: 4 Strike, 4 Defend, Ice shard, 4 Frost bolt, 2 Executioner's axe, 2 Spiked guard, Deep freeze, Brace, Quick slash (Ration removed in the village) |
| Blessings | Spirit lantern (locked chest), Heart of oak, Iron skin (shrines) |
| Events | Knight's grave → "Pay your respects", Hermit's hut → "Accept the bargain", Wishing well → "Toss in a coin" |
| Length in game turns | 41 fight turns in 9 fights, 25 presses of Go or Fight on the map |
| Length of the automated run | 237 actions, 10.4 s wall clock |

### Screens seen

Main menu, Level intro, Map, Boss confirm, Fight, Tutorial hints, Card reward, Chest, Locked chest, Village, Deck view (removal), Shrine, Mystery event, Event result, Level complete, Run over (victory). TC-T3-02 adds the Death screen and Run over (lost). There is one screenshot of each, taken the first time it showed, in `screenshots/tc-t3-01-*.png` and `tc-t3-02-*.png`.

## TC-T3-02: deaths, retries, Run over by death

Seed 3. Level 1 is won by the safe route. Level 2 is played by the direct route:

- In the first attempt the script wins the first fight and takes its card, so the run has changed since the level started. Then it only presses End turn and dies.
- In later attempts it presses End turn from the first fight.

The run at the start of level 2: 60 / 60 health, 63 gold, 0 keys, 14 cards, no blessings.

| Death | Cause (Death screen) | Lives shown | Run at death | After Retry |
|---|---|---|---|---|
| 1 | Killed by Avalanche golem (elite) | 3 lives left | 15 cards, 74 gold | lives 2; 60 / 60, 63 gold, 14 cards |
| 2 | Killed by Snow wolf | 2 lives left | 14 cards, 63 gold | lives 1; same level start |
| 3 | Killed by Mountain ram | 1 life left | 14 cards, 63 gold | lives 0; same level start |
| 4 | Killed by Snow wolf | — | — | **Run over** (lost), cause shown, score 1000 + 0 + 63 + 0 = **1063** |

After every Retry (DD 4.1):

- one life was spent
- health, max health, gold, keys, deck, blessings and events seen equal the level start
- food is back to 15
- the player is on the start tile, with no route, no Chilled or Rested and no bounty
- every location is back
- the Level intro showed, and after Begin the top bar showed the restored health, lives and gold

The death screen shows the lives before the retry, as DD 4.1 says. Length: 171 actions, 7.4 s wall clock.

## Bugs found

### BUG-017 (#79): tutorial hint 4 covers part of hand card 5 (minor)

- **Owner:** UI / Level designer (`src/screens/fight/TutorialHints.tsx`, placement of the `endTurn` hint).
- **Seed and steps:** seed 7, though any run shows it in its first fight.
  1. Open `https://davidkjun.github.io/hexbound/?seed=7`, press Begin, walk onto (1,5).
  2. In the tutorial fight, press Next 3 times.
- **Expected:** a hint never covers the hand or the button it points at. That is the rule in the component's own comment.
- **Actual:** hint 4 ("Out of energy? Press End turn…") covers the top-right corner of hand card 5, about 77 × 16 px (1248 px²). A click there lands on the hint, not the card.
- **Evidence:** `screenshots/tc-t2-04-hint-4-endTurn.png`.
- **Suggestion:** place this hint so that its bottom edge sits above the Hand rect, or to the right of the hand.

### BUG-018 (#80): the first monster tile shows one enemy, the tutorial fight is against another (medium)

- **Owner:** programmer (`src/core/run.ts` `beginFight` replaces the enemy; `src/core/map.ts` deals the tile's enemy first). The PM owns the rule (DD 4.8).
- **Seed and steps:** seed 1.
  1. Open `https://davidkjun.github.io/hexbound/?seed=1`, press Begin.
  2. Hover (1,5). The tile label and tooltip say **Goblin scout**.
  3. Walk onto it. The fight is against the **Bog rat**: it is the tutorial.
- **Expected:** the details shown within 2 steps (DD 4.3) are what the player meets.
- **Actual:** the tile shows the dealt enemy, but the tutorial swaps it for its own. The dealt enemy (Goblin scout) is never fought. The Bog rat is often dealt to another tile too, so the player meets it twice: on seed 1, direct route, at (1,5) and at (6,2).
- **How often:** in 124 of 200 seeds (checked in memory with the real data), the first monster tile is dealt an enemy other than the Bog rat.
- **Evidence:** `screenshots/tc-t2-05-first-monster-tile.png`, `tc-t2-05-tutorial-enemy.png`, `playthrough/TC-T2-05.json`.
- **Suggestion:** while the tutorial is still to come on level 1, show the tutorial enemy on monster tiles. Or deal the tutorial enemy to the tutorial slot and leave it out of the other slots' deal until the tutorial is done.

## Not covered here

- Pause menu, Restart level, Credits, a bounty, a locked chest without a key.
- A death by starving, by lava or by an event. These are covered by the core and acceptance tests, not in the browser.
- The outside playtests (T3 part 2) and the acceptance test (T4) are separate tasks.
