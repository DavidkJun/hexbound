# Hexbound — Finish plan

From Mon 30 Nov to the release on Mon 7 Dec. This plan replaces the stage 2–5 briefs: stages 2 to 5 are done as one push, in a few big pull requests per person. The roles, the handoff rules and the design document stay the same.

Board: the [Finish milestone](https://github.com/DavidkJun/hexbound/milestone/2), one issue per pull request.

## Where we are on 30 Nov

| Part | State |
|---|---|
| Game logic: map, movement, food, combat, fight rewards | Done and tested |
| Content: 18 cards, 15 enemies for all three levels, the tutorial | Done |
| Maps 1, 2 and 3 | Done |
| Reward effects in the data format (keys, max health, card reward, blessing) | Done |
| Villages, shrines, chests, events, hazards, lives, levels 2–3, score | **Not built yet** |
| Screens: only the hex grid is drawn; no fight screen | **The game can't be played in the browser yet** |
| Blessings and events | **Not written yet** |

The logic is ahead and the screens are behind, so the screens are the first priority.

## How we merge

- **Every change is a pull request**, and the `build` check must pass. That is the only gate.
- **Review is optional.** Merge your own pull request when the check is green. Don't wait for anyone.
- **Touching someone else's area** (see `CLAUDE.md` → Where things are): mention them in the pull request so they know. They can comment after the merge.
- **Small follow-up pull requests are welcome**: fixes, integration, anything that came up after a big one.
- **Blocked for more than half a day?** Say so in the team chat with a link. The PM unblocks it.

## Order

Nobody waits for a whole role to finish. Each person starts on what doesn't depend on anyone, and the hand-offs are the dates below.

```
         Mon 30.11 – Tue 1.12      Wed 2.12 – Thu 3.12            Fri 4.12             Sat 5.12               Sun 6 – Mon 7.12
PM        M1 content ───────────►   M2 board, status notes ──────────────────────────►  M3 balance ─────────►  M4 report, presentation
UI / LD   D1 map + fight screens ─► level 1 playable (2.12)  ──►  D2 all other screens ─►  D3 fixes, polish ───►  screenshots
Prog.     P1 screen shell (1.12) ─► P2 all systems (3.12) ───────►  help with D2 ───────►  P3 fixes ───────────►  release build, v1.0
Tester    T1 #41, simulator ─────►  T2 level 1 in the browser ───►  T3 full run ─────────►  2 outside playtests ►  T4 acceptance
```

In words:

1. **First (30.11–1.12), all at once:**
   - **Designer:** builds the map and fight screens on the state that is already in `main`.
   - **Programmer:** gives every other screen its place, state and actions (P1).
   - **PM:** writes the remaining content (M1).
   - **Tester:** merges #41 and measures the new enemies (T1).
2. **Level 1 playable (2.12).** The designer's D1 lands, the tester plays level 1 in the browser, and bugs go to their owners.
3. **Full run playable (3.12–4.12).** The programmer's P2 makes every location and system work. The designer fills the remaining screens on P1's state (D2).
4. **Playtests and balance (5.12).** Two people outside the team play a full run. The PM tunes numbers; the programmer and the designer fix bugs. **Feature freeze in the evening:** after it, only bug fixes.
5. **Release (6–7.12).** The release build and the tag `v1.0`, the acceptance test, the report and the presentation.

## Pull requests, by person

| # | Who | Pull request | Due |
|---|---|---|---|
| [#55](https://github.com/DavidkJun/hexbound/issues/55) | UI / LD | **D1.** Level 1 playable: map, fight, card reward, tutorial hints | Wed 2.12 |
| [#56](https://github.com/DavidkJun/hexbound/issues/56) | UI / LD | **D2.** All other screens | Fri 4.12 |
| [#57](https://github.com/DavidkJun/hexbound/issues/57) | UI / LD | **D3.** Playtest fixes, polish, presentation visuals | Sun 6.12 |
| [#52](https://github.com/DavidkJun/hexbound/issues/52) | Programmer | **P1.** Screen shell: state, actions and which screen shows when | Tue 1.12 |
| [#53](https://github.com/DavidkJun/hexbound/issues/53) | Programmer | **P2.** All remaining systems: a full run | Thu 3.12 |
| [#54](https://github.com/DavidkJun/hexbound/issues/54) | Programmer | **P3.** Playtest fixes and the release build | Sun 6.12 |
| [#58](https://github.com/DavidkJun/hexbound/issues/58) | Tester | **T1.** Merge #41, measure the new enemies | Tue 1.12 |
| [#59](https://github.com/DavidkJun/hexbound/issues/59) | Tester | **T2.** Test level 1 in the browser | Thu 3.12 |
| [#60](https://github.com/DavidkJun/hexbound/issues/60) | Tester | **T3.** Full run test and 2 outside playtests | Sat 5.12 |
| [#61](https://github.com/DavidkJun/hexbound/issues/61) | Tester | **T4.** Acceptance test against the must-have list | Sun 6.12 |
| [#62](https://github.com/DavidkJun/hexbound/issues/62) | PM | **M1.** All remaining content: cards, blessings, events | Tue 1.12 |
| [#63](https://github.com/DavidkJun/hexbound/issues/63) | PM | **M2.** Board, status notes and decisions | every 2 days |
| [#64](https://github.com/DavidkJun/hexbound/issues/64) | PM | **M3.** Balance decisions from the playtests | Sat 5.12 |
| [#65](https://github.com/DavidkJun/hexbound/issues/65) | PM | **M4.** Release, report and presentation | Mon 7.12 |

Each person's brief has the details: `Finish_Programmer.txt`, `Finish_UI_Level_Designer.txt`, `Finish_Tester.txt`, `Finish_PM.txt`.

## What we cut to make it

- **No debug panel.** The tester's fight simulator is enough for balance.
- **No nice-to-haves.** Saving a run, sound, animations beyond hit feedback: only if everything else is merged.
- **2 outside playtesters instead of 3, and one playtest round instead of two.**
- **One status note every 2 days** instead of a weekly sync.
- **Simple screens.** Screens other than the map and the fight need no spec page of their own; `design/ui-rules.md` and the tokens are the spec.

## Risks

| Risk | What we do |
|---|---|
| D1 is late, so nobody can play | It is the first priority for the designer. If it isn't merged by Wed 2.12 evening, the programmer joins it. |
| P2 is too big for one pull request | Split it in two: locations first, then levels, lives and score. Merge each as soon as it's green. |
| The full run is longer or shorter than 35–45 min | The PM tunes enemy health and food first (M3); maps change only if numbers don't help. |
| A bug blocks the run on 6.12 | Feature freeze on 5.12 in the evening leaves a day for fixes only. |

## Done when

- A full run from level 1 to the Ember dragon can be played on the deployed build, with no blocking bug.
- The acceptance test (T4) is in `tests/results/acceptance.md`.
- The tag `v1.0` is on the release build, and the report and the presentation are ready.
