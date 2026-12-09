# Decision log

Owner: PM / Game designer. Every decision that changed the game or how the team works, with the date, the reason and where it lives. The rules themselves are in [`HexBound_DD.md`](HexBound_DD.md) → 4. Rules; this file is the history.

## Concept and scope

| Date | Decision | Why | Where |
|---|---|---|---|
| 30.10 | **The game:** a browser roguelite where the route on a hex map is the main decision, and card fights are what the route pays for. Three levels, one run of 35–45 minutes. | A course project for four people in under two months: one run must be short enough to playtest, and the map gives the game its own identity next to other deck-builders. | DD 1–3 |
| 30.10 | **Four design pillars** decide what goes in: the route is the main decision, the map feeds the fight, few rules with real choices, growth you chose. A feature that serves none of them is cut. | A fixed test for every new idea, so scope stays small. | DD 2 |
| 30.10 | **Must-have list** and nice-to-haves (sound, card upgrades, saves, extra chests) | The team commits only to what fits the time; extras wait until a full run works. | DD 5 |
| 30.10 | **Six stages** with an exit check each, about 316 hours across the team | Every stage ends with something playable the team can try. | DD 7–8, [`HexBound_Team_Plan.md`](HexBound_Team_Plan.md) |

## Stage 0: kick-off

| Date | Decision | Why | Where |
|---|---|---|---|
| 30.10 | One repository, one owner per area, tests kept in `tests/` with their results | Everyone can see who owns what and what was checked. | [`HexBound_Team_Plan.md`](HexBound_Team_Plan.md) |
| 10.11 | The design document's source is `plan/HexBound_DD.md`; the PDF is exported from it | The old PDF couldn't be searched or copied (BUG-010, #12). | #12 |
| 15.11 | **48 questions and 3 contradictions** from the tester's design review answered, one rule each | The rules had to be exact enough to test. Most followed the tester's suggestion; the changes are below. | #21, [`reviews/stage-0-answers.md`](reviews/stage-0-answers.md) |
| 15.11 | Start with **20 gold**; fights pay 10–15, elites 25, bosses 40 | A level pays for about two village purchases, so gold is a choice. | DD 4.2, 4.9 |
| 15.11 | **Score** = 1000 per level + 10 per health + 1 per gold + 300 per life left, with no time term | A turn-based game shouldn't rush the player. | DD 4.1 |
| 15.11 | **In-game text in English**; the report and the presentation in Ukrainian | Cinzel, the heading font, has no Cyrillic. | DD 1 |
| 15.11 | **Visual direction A approved:** flat vector, game-icons.net icons, one palette per land | Fits the time: one consistent style without drawn art. | `design/visual-direction.md` |
| 15.11 | `main` protected: a pull request and a green `build` check | Nothing broken reaches the deployed build (BUG-009, #11). | #11 |

## Stage 1: the first level

| Date | Decision | Why | Where |
|---|---|---|---|
| 26.11 | Map and combat rules (Q-M1–M7, Q-C1–C5) | The programmer and the tester needed exact answers before coding. | #25, #26, #46, DD 4.3, 4.6 |
| 26.11 | Route intent for maps 2 and 3: direct, safe and rich routes, each hazard avoidable | Every map keeps the "route is the main decision" pillar. | #46, [`route-intent.md`](route-intent.md) |
| 26.11 | Max health also grows through events; a random blessing heals 10 when every blessing is owned | Rewards never come out empty. | #47, DD 4.2, 4.5 |
| 30.11 | Level 1 content: starter deck, commons, 3 enemies, an elite, the Goblin chief, the tutorial fight | Stage 1 exit check: a teammate can finish level 1. | #42 |
| 30.11 | Level 2 and 3 enemies, each boss with a signature move shown from the start | The boss is the goal the route is planned for. | #51 |
| 30.11 | **Goblin chief 90 → 70 health** | The tester's simulator: 13 turns and 1 death in 4 at 90; target 6–10. | #49 |
| 30.11 | The ice before the Frost giant on the rich route stays | A hazard on the greedy route is a trade, not a mistake. | #48 |

## Finishing: stages 2–5

| Date | Decision | Why | Where |
|---|---|---|---|
| 30.11 | **Stages 2–5 as one push to the release**, a few big pull requests per person, with dates | Stage 1 took longer than planned; small PRs waiting for review were the bottleneck. | #66, [`Finish_Plan.md`](Finish_Plan.md) |
| 30.11 | **Review optional**, the author merges; `main` still needs a green `build` | Nobody waits on a review in the last week; the checks still guard `main`. | #66, DD 9 |
| 30.11 | **Cut:** the debug panel, every nice-to-have, a second playtest round | Time goes to the must-have list. The tester's fight simulator replaces the debug panel. | [`Finish_Plan.md`](Finish_Plan.md) |
| 3.12 | **All content:** 22 cards, 10 blessings, 8 events | The must-have amounts in DD 5. | #71 |
| 3.12 | **Boss balance:** Frost giant 100 → 75; Obsidian sentinel 85 → 65, Crush 17 → 13; Ember dragon 130 → 100, Claw 14 → 10, Inferno 26 → 18 | The simulator: the sentinel killed half the players and the dragon 3 in 4. After the change every boss is 6–10 turns and rarely kills at full health. | #49, #71 |
| 3.12 | The programmer's five choices where the design document was silent are accepted | A life is spent on Retry; card rewards come one after the other; a village card counts as taken; Run over counts the last attempt; an event stops at 0 health. | #70, DD 4.1, 4.5 |
| 3.12 | Every event has a choice with no cost | There is no Leave button: a player who can't pay would be stuck. | #72, DD 4.5 |
| 9.12 | **Balance stays at the simulator values** | The outside playtests (T3) didn't happen. The simulator numbers are inside the targets, and 180 bot runs end without getting stuck. | [`status/2026-12-09.md`](status/2026-12-09.md) |
