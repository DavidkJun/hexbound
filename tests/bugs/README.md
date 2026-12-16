# Bug log

Owner: Tester. Every report follows the fields of the team's issue template (`.github/ISSUE_TEMPLATE/bug_report.yml`): build and seed, severity, steps, expected, actual, evidence. Each one is also a GitHub issue with the `bug` label, assigned to its owner.

**Who closes:** the assignee fixes it and links the fix. The tester re-runs the linked test (an `it.fails` test turns red), turns it into a regression test and closes the issue.

**Severity** (from the issue template): **Blocker**: the run (or the stage) can't continue · **Major**: a rule or screen is wrong, but it can go on · **Minor**: looks wrong, or a small inconvenience.

**Automated bugs** have an `it.fails('BUG-0xx …')` test. It passes while the bug exists, and **fails the moment the bug is fixed**. Then it becomes a normal test named `… (regression BUG-0xx)`.

## Open

Found after the release, by the browser runs through the screens (16.12: [`finish-t3/`](../results/finish-t3/README.md) for 017 and 018, [`finish-t2/`](../results/finish-t2/README.md) for 019–022, where each has its seed, steps, expected and actual). All are issues on the [Finish milestone](https://github.com/DavidkJun/hexbound/milestone/2).

| ID | Issue | Severity | Owner | Summary | Expected-failure test |
|---|---|---|---|---|---|
| [BUG-018](BUG-018.md) | [#80](https://github.com/DavidkJun/hexbound/issues/80) | Major | `alomj` (rule: `DavidkJun`) | The first monster tile shows one enemy; the tutorial fight there is against another | `BUG-018 (#80) TC-T2-05 …` |
| [BUG-017](BUG-017.md) | [#79](https://github.com/DavidkJun/hexbound/issues/79) | Minor | `koksha19` | Tutorial hint 4 covers the corner of hand card 5 | `BUG-017 (#79) …` |
| BUG-019 | [#81](https://github.com/DavidkJun/hexbound/issues/81) | Minor | `alomj`, `koksha19` (rule: `DavidkJun`) | `PlayerStatus` never shows "Chill 1" on a chilled turn | `BUG-019 (#81) TC-FIGHT-29 …` |
| BUG-020 | [#82](https://github.com/DavidkJun/hexbound/issues/82) | Minor | `koksha19` | Clicking a card pile does not open its list | `BUG-020 (#82) TC-FIGHT-28 …` |
| BUG-021 | [#83](https://github.com/DavidkJun/hexbound/issues/83) | Minor | `koksha19` | No "Hand full" message when a card is drawn into a full hand | none (a 10-card hand can't be reached in the browser test; found in the build) |
| BUG-022 | [#84](https://github.com/DavidkJun/hexbound/issues/84) | Minor | `koksha19` | An intent's extra effect icon is grey instead of its own colour | `BUG-022 (#84) TC-FIGHT-31 …` |

In the browser tests an expected failure is `test.fail(…)`, the Playwright form of `it.fails`.

## Fixed and verified

Retested on 2026-11-05 against main 73f39a3 and the deployed build ([`retest/`](../results/stage-0/retest/README.md)), BUG-009 on 2026-11-15 ([`retest-2/`](../results/stage-0/retest-2/README.md)), BUG-013 and 015 on 2026-11-15 against main b806090 ([`retest-3/`](../results/stage-0/retest-3/README.md)), and BUG-014 and 016 on 2026-11-30 against main 70b1733 ([`finish-t1/`](../results/finish-t1/README.md)).

| ID | Issue | Severity | Owner | Summary | Fixed in | Regression test |
|---|---|---|---|---|---|---|
| [BUG-014](BUG-014.md) | [#17](https://github.com/DavidkJun/hexbound/issues/17) | Minor | `alomj`, `koksha19` | A missing `levels.json` was not a data error | PR #44 (dbc2363), wording 35b8898 | TC-MAP-12d |
| [BUG-016](BUG-016.md) | [#19](https://github.com/DavidkJun/hexbound/issues/19) | Minor | `koksha19` | `BlessingsRow` (96 px) was too narrow for 4 slots | 35b8898 (#43) | TC-DES-02g |
| [BUG-010](BUG-010.md) | [#12](https://github.com/DavidkJun/hexbound/issues/12) | Minor | `DavidkJun` | The design PDF couldn't be searched or copied | PR #21 (cd9c1d9) | text extraction |
| [BUG-013](BUG-013.md) | [#16](https://github.com/DavidkJun/hexbound/issues/16) | Minor | `alomj` | A normal or elite enemy was accepted as the boss | PR #36 (b806090) | TC-MAP-10d |
| [BUG-015](BUG-015.md) | [#18](https://github.com/DavidkJun/hexbound/issues/18) | Minor | `alomj` | An `allow` list that repeated a type was accepted | PR #36 (b806090) | TC-MAP-07f |
| [BUG-009](BUG-009.md) | [#11](https://github.com/DavidkJun/hexbound/issues/11) | Major (process) | `DavidkJun` | `main` was not protected | repo settings, 2026-11-10 | TC-S0-08 |
| [BUG-008](BUG-008.md) | [#10](https://github.com/DavidkJun/hexbound/issues/10) | Blocker (stage 0 exit) | `DavidkJun`, `alomj` | The deployed build link returned 404 | Pages on, PR #2 merged | TC-S0-07, TC-S0-18 |
| [BUG-001](BUG-001.md) | [#3](https://github.com/DavidkJun/hexbound/issues/3) | Major | `alomj` | An enemy with `random` weights `{}` passed the data check | a7351f2 | TC-DATA-03h |
| [BUG-007](BUG-007.md) | [#9](https://github.com/DavidkJun/hexbound/issues/9) | Major | `alomj` | Node < 22.12: install "succeeded", then everything crashed | 5e9931f | TC-S0-03 |
| [BUG-002](BUG-002.md) | [#4](https://github.com/DavidkJun/hexbound/issues/4) | Minor | `alomj` | A level listed twice in `levels.json` was accepted | eb2997a | TC-MAP-12c |
| [BUG-003](BUG-003.md) | [#5](https://github.com/DavidkJun/hexbound/issues/5) | Minor | `alomj` | Two moves with one id in an enemy were accepted | a2ad415 | TC-DATA-03i |
| [BUG-004](BUG-004.md) | [#6](https://github.com/DavidkJun/hexbound/issues/6) | Minor | `alomj` | The out-of-grid error didn't show the coordinate | 2cc4570 | TC-MAP-04e, TC-E2E-06a |
| [BUG-005](BUG-005.md) | [#7](https://github.com/DavidkJun/hexbound/issues/7) | Minor | `koksha19` | `TurnCounter` ended at x 1250 instead of 1256 | abced2c | TC-DES-03d |
| [BUG-006](BUG-006.md) | [#8](https://github.com/DavidkJun/hexbound/issues/8) | Minor | `koksha19` | Paddings of 6 and 10 px were not tokens | abced2c | TC-DES-04d |
| [BUG-011](BUG-011.md) | [#13](https://github.com/DavidkJun/hexbound/issues/13) | Minor | `koksha19` | Hazard tiles barely stood out (ice 1.29:1) | abced2c | TC-DES-06c |
| [BUG-012](BUG-012.md) | [#14](https://github.com/DavidkJun/hexbound/issues/14) | Minor | `koksha19` | 13 px text below 4.5:1 on tiles and in danger states | abced2c | TC-DES-06d–f |

**Totals:** 22 found: 16 fixed and verified in `main`, 6 open (BUG-017 to BUG-022).
