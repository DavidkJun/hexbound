# T4 evidence: the acceptance test (#61)

Recorded on 16.12.2026 on the branch `test/stage-5`. Its `src/`, `data/` and `design/` are the same as `main` a322fe5 (`v1.0`). The results are in [`../acceptance.md`](../acceptance.md).

| File | What |
|---|---|
| [`01-auto.log`](01-auto.log), [`auto-junit.xml`](auto-junit.xml) | `npm --prefix tests run auto`: 453 pass, 0 fail. The 9 stage 2 `todo`s (MAP-20…24, 35, 36, 51…54, 65…70) are real tests now |
| [`02-e2e.log`](02-e2e.log), [`e2e/e2e-junit.xml`](e2e/e2e-junit.xml) | Every browser test in one run, in Chrome (`E2E_CHANNEL=chrome`): 91 tests, 87 pass and 4 skipped. Of the 87, 5 are expected failures, one per open bug (BUG-017…020, 022). The 4 skipped are the animations the Finish plan cut |
| [`fight-length-v1.0.log`](fight-length-v1.0.log) | `npx tsx tests/tools/fight-length.ts` on the release data: 15 enemies, 200 seeds and 2 scripted players each |

The browser tests by suite, with their own evidence:

| Suite | Tests | Evidence |
|---|---|---|
| `smoke.spec.ts`, `data-error.spec.ts` (TC-E2E-01…08) | 29 pass | this run |
| `screens.spec.ts` (TC-MAPSCR, TC-FIGHT) | 50 pass (3 expected failures), 4 skipped | [`../finish-t2/`](../finish-t2/README.md) |
| `playthrough.spec.ts` (TC-T2, TC-T3) | 8 pass (2 expected failures) | [`../finish-t3/`](../finish-t3/README.md) |

To repeat:

```sh
npm --prefix tests run auto
E2E_CHANNEL=chrome npm --prefix tests run e2e
npx tsx tests/tools/fight-length.ts
```
