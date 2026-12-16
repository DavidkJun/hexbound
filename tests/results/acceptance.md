# Acceptance test: the must-have list (T4, #61)

Every must-have of `plan/HexBound_DD.md` → 5. Scope, checked against the release.

- **Build:** `main` at `a322fe5` (tag `v1.0` plus the release docs; `src/`, `data/` and `design/` are the same as `v1.0`), deployed at https://davidkjun.github.io/hexbound/.
- **Date:** 16.12.2026. **Tester:** Danyil Rozumovskyi.
- **Result:** one line per must-have: **pass**, **fail** or **cut**. A must-have with several parts is split into lines, so each part has its own result.

## How each line was checked

| Kind of evidence | What it is |
|---|---|
| Data | Counted in `data/` and checked by `npm run check:data` ("game data: ok (22 cards, 15 enemies, 10 blessings, 8 events, 3 levels, a tutorial)") |
| Tester's auto tests | `npm --prefix tests run auto`: 453 pass, 0 fail (`TC-…`, `MAP-…`, `FIGHT-…`); the 9 stage 2 `todo`s are real tests now. Log: [finish-t4/01-auto.log](finish-t4/01-auto.log) |
| Programmer's unit tests | `npm run check`: 214 pass (`src/core/*.test.ts`) |
| Browser | The real build in Chrome, played through its screens by the tester's Playwright tests: `tests/e2e/smoke.spec.ts` (TC-E2E), `screens.spec.ts` (TC-MAPSCR, TC-FIGHT), `playthrough.spec.ts` (TC-T2, TC-T3). Evidence in [finish-t2/](finish-t2/README.md) and [finish-t3/](finish-t3/README.md) |

## Results

| # | Must-have (DD 5) | Result | Evidence |
|---|---|---|---|
| 1 | Three levels with hand-made terrain | **pass** | Data: `whisperwood.json`, `frostpeak.json`, `ashen.json` in `levels.json`, each 9 × 7 with its own terrain. TC-MAP-00…12 pass on all three |
| 2 | Slot maps | **pass** | Data: 12, 12 and 13 slots with allowed types, one fixed village per map. Unit: "keeps the fixed locations and deals one allowed type into every slot", "deals the same way for the same seed". TC-SEED pass |
| 3 | Three routes on each level | **pass** | TC-LVL-01…09 pass on all three maps (36 checks): three different routes, each affordable with the start food, direct past an elite, safe past a village, rich past a chest or shrine, the boss reachable with no hazard |
| 4 | Movement and food | **pass** | MAP-nn (`run-map.test.ts`, 50 checks). Browser: TC-T3-01 checks every step's food and health against DD 4.4 on all three maps. Unit: "costs 1 food per step, or 2 onto a slow tile", "costs 3 health per food it cannot pay for, and never blocks the move" |
| 5 | Terrain hazards and their effect on fights | **pass** | Swamp (slow), ice (Chilled: −1 energy at the next fight), lava (4 damage). MAP-20…25. Unit `levels.test.ts` → hazards (5 tests). Browser, TC-T3-01: ice on level 2 shows the Chilled badge and the next fight starts with 2 / 3 energy; a lava step on level 3 costs exactly 4 health |
| 6 | Elites with keys | **pass** | Data: 3 elites. Unit: "an elite gives 25 gold, 1 key and one rare among the 3 cards", "gives a key for an elite". Browser, TC-T3-01: an elite fought, its key taken |
| 7 | The locked chest | **pass** | Data: one `locked-chest` slot per map. Unit: "leaves a locked chest locked without a key, and opens it with one". MAP-35. Browser, TC-T3-01: opened with the elite's key |
| 8 | Villages with card removal and bounties | **pass** | Data: a village on every map. MAP-36, MAP-65…67, MAP-70. Unit `village.test.ts`: services (7 tests, "remove a card for 30 gold, once, never below 8 cards") and bounties (5 tests). Browser, TC-T3-01: food, rest, a card bought and a card removed through the Deck view. The bounty is not played in the browser |
| 9 | Chests, shrines and the other location types | **pass** | Data: chest, shrine and mystery slots on every map. Unit: "opens a chest…", shrines (2 tests), mystery events (4 tests). MAP-68, 69. Browser, TC-T3-01: chests, 2 shrines and 3 events entered |
| 10 | 6–8 choice events | **pass** | Data: 8 events, 2–3 choices each, every one with a choice that costs nothing (#72). Unit `events.test.ts` (7 tests) |
| 11 | Combat with visible enemy intents | **pass** | FIGHT-nn (`combat.test.ts`, 37 checks) cover the live intent. Browser: TC-FIGHT-02, 03 and 31, [finish-t2/](finish-t2/README.md): the intent shows all turn and follows the pattern. Open, minor: an extra effect's icon is grey ([BUG-022](https://github.com/DavidkJun/hexbound/issues/84)), and a chilled turn doesn't show "Chill 1" ([BUG-019](https://github.com/DavidkJun/hexbound/issues/81)) |
| 12 | 5-card hands | **pass** | `numbers.json`: 5 cards and 3 energy a turn, hand limit 10. Unit: "starts turn 1 with 3 energy and 5 cards" |
| 13 | The four keywords: Freeze, Chill, Exhaust, Draw | **pass** | Data: cards use `applyFreeze` (2), `applyChill` (4), `exhaust` (8), `draw` (6). FIGHT-nn and unit "Freeze and Chill", "exhausts a card…", "draws with Draw" |
| 14 | About 20–24 cards | **pass** | Data: 22 (4 starter, 13 common, 5 rare) |
| 15 | 9 normal enemies, 3 elites, 3 bosses | **pass** | Data: 9 normal, 3 elite, 3 boss, 3 per land each. Fight simulator re-run on the release data ([finish-t4/fight-length-v1.0.log](finish-t4/fight-length-v1.0.log)): the bosses take 6–7 turns (median) for an all-out player, 9–11 for a careful one; the Ember dragon kills 0.5% / 9% at full health (72.5% / 97% before #71) |
| 16 | 10–12 blessings | **pass** | Data: 10. Unit `blessings.test.ts`. The `BlessingsRow` fits 4 icons since BUG-016 |
| 17 | 3 lives | **pass** | `numbers.json`: 3 lives. MAP-51…53 and unit `levels.test.ts` → lives (5 tests): a retry spends a life and restores the level as it started. Browser, TC-T3-02: three deaths and retries, each restoring the level start; the 4th death ends the run |
| 18 | A score screen | **pass** | MAP-54 (won 3605, lost 1040) and unit "scores 1000 per level, 10 per health, 1 per gold and 300 per life (DD 4.1)". Browser: TC-T3-01 wins the run, 3000 + 710 + 143 + 900 = 4753 on screen and by the formula; TC-T3-02 loses it, 1063 |
| 19 | A tutorial first fight | **pass** | `data/tutorial/tutorial.json`. FIGHT-80/81 and unit "makes the first monster fight of a new run the tutorial, once". Browser, TC-T2-04: the tutorial enemy, both scripted hands and the 4 hints. Two open defects, neither stops the tutorial: hint 4 covers a hand corner ([BUG-017](../bugs/BUG-017.md), #79) and the first monster tile shows another enemy than the tutorial's ([BUG-018](../bugs/BUG-018.md), #80) |
| 20 | All content stored as data files | **pass** | Cards, enemies, blessings, events, maps, the tutorial, every number (`numbers.json`) and every on-screen text (`text.json`) are in `data/`. The PM changed the boss balance in #71 with no code change. TC-SEED-03d: no randomness outside `rng.ts` |

**Summary:** 20 pass, 0 fail, 0 cut. Six bugs found on the way are open ([bug log](../bugs/README.md): BUG-018 major, BUG-017 and 019–022 minor); none of them removes a must-have. Four animations of the screen specs were cut by the Finish plan and are not counted as bugs (TC-MAPSCR-11, 25, TC-FIGHT-13, 21).

## Not on the must-have list, but promised by the DD

| Target (DD) | Result | Note |
|---|---|---|
| One run takes 35–45 minutes | **not measured** | Needs players outside the team (T3, #60). Not done before the release; written down as a gap in the report |
| Normal fights 2–4 turns, bosses 6–10 | measured in the simulator only | Release data: normals 2–4 turns all-out (3–6 careful), bosses 6–7 all-out (9–11 careful). [finish-t4/fight-length-v1.0.log](finish-t4/fight-length-v1.0.log) |
| No route is always the best | not measured | TC-T2-01…03 play the three level 1 routes, but the script looks ahead with the seed and wins every fight, so its numbers show the routes work, not how they balance |
