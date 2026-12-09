# Hexbound

Single-player, turn-based fantasy roguelite for the browser: cross a hand-made 9×7 hex map, pick a route, fight with a deck of cards. University team project.

- **Play the latest build:** https://davidkjun.github.io/hexbound/ (every merge to `main` deploys here)
- **Design:** [`plan/HexBound_DD.pdf`](plan/HexBound_DD.pdf) (what the game is), [`design/`](design/README.md) (how it looks), [Figma](https://www.figma.com/design/1meb36Hx2PgO7MkSCFxt55)
- **Plan:** [`plan/HexBound_Team_Plan.md`](plan/HexBound_Team_Plan.md)
- **Task board:** [Finish milestone](https://github.com/DavidkJun/hexbound/milestone/2), one issue per task with one owner
- **Report:** [`plan/report/`](plan/report/HexBound_Report.md) (course report and presentation plan, Ukrainian), [decision log](plan/Decision_Log.md)
- **Bugs:** [open an issue](https://github.com/DavidkJun/hexbound/issues/new?template=bug_report.yml)

## Run it

You need [Node.js](https://nodejs.org) 24, the version CI uses: with nvm, run `nvm use`. Node 22.13 or newer on the 22 line also works. On a version the project can't run on, `npm install` stops and says which one it needs.

```sh
npm install
npm run dev
```

Then open the link it prints. Add `?seed=123` to the URL to replay a run: the same seed always deals the same game. The current build and seed are in the bottom-left corner.

| Command              | What it does                                 |
| -------------------- | -------------------------------------------- |
| `npm run dev`        | Runs the game locally, reloads on every save |
| `npm run check`      | Everything CI checks: run it before a PR     |
| `npm run check:data` | Checks only the files in `data/`             |
| `npm test`           | Unit tests                                   |
| `npm run format`     | Formats the code with Prettier               |
| `npm run build`      | Production build in `dist/`                  |

## Tech stack

**TypeScript, Vite and Preact, with the hex map in SVG.** Most of the game is UI (cards, shops, menus) and nothing moves fast, so HTML and CSS fit better than a game framework, and they are the quickest way for the programmer and the UI designer to work in one project. Preact is a small library with the React API, so screens are components named after the design spec (`TopBar`, `EndTurnButton`). Zod checks data files and gives us their TypeScript types from one definition.

## Structure

```
src/
  core/      Game state and rules. Plain code that knows nothing about the screen.
  data/      Loading and checking data files.
  screens/   One folder per screen.
  ui/        Shared by screens: canvas scaling, tokens and layout, text, useGame().
  main.tsx   Starts the game.
data/        Cards, enemies, blessings, events, levels. See data/README.md.
design/      UI rules, tokens, layout, screen specs. See design/README.md.
assets/      Icons, art, fonts.
scripts/     Command-line tools.
```

Three rules keep it this way. The first two are enforced by ESLint:

1. **`core/` never touches the screen.** It can't import from `screens/` or `ui/`, or use the DOM. That keeps it testable, and the stage 3 fight simulator is just `core/` in a loop.
2. **One seeded random generator.** Everything random goes through `core/rng.ts`, and its state lives in the game state. `Math.random` is banned.
3. **Text and numbers live in data files,** not in code. Colours and sizes live in `design/tokens.json`.

## How screens work with the game

A screen reads the game state and sends actions. It never changes the state, and the types won't let it: everything in the state is `readonly`.

```tsx
function GoButton() {
  const { state, dispatch, content } = useGame();
  const run = state.run;
  if (run?.phase.kind !== 'map') return null;
  return <button onClick={() => dispatch({ type: 'go' })}>{t('map.go')}</button>;
}
```

`content` holds the checked data files (`content.catalogue.cards.get(id)` for a card's name and text). The game rules are in `src/core/`, and none of them are computed in a screen.

### Screens and their state

`App.tsx` picks the screen from the state: the Main menu while `state.run` is `null`, then the screen of `run.phase.kind`. Each screen has a component in `src/screens/<screen>/` that gets the state it needs as props. Until the UI / Level designer builds it, it is a placeholder: the screen's name, the state it reads, and a button per action.

**Always there during a run:** `run.health`, `maxHealth`, `gold`, `keys`, `lives`, `deck` (card ids), `blessings` (blessing ids), and `run.level`:

- `map`, `food`, `playerAt`, and `route` (the steps still to walk)
- `visited`: every tile the player has stood on this attempt, the start tile first, for the visited dots
- `locations`: each has its `type` (always shown), its `detail` (show it only if `seen`) and `resolved` (show it as visited)
  - a `detail` is the enemy, the chest's gold and bonus, the village's cards for sale and what is `used`, or the event
- `bounty`: the tile a village marked, or `null`
- `modifiers`: `chilled` (from ice) and `rested` (from a village rest), waiting for the next fight
- `stats`: this level's fights won, gold earned and cards taken

| Screen                   | Shown when                                                | Reads                                                                                                                                                                     | Sends                                                                                                                    |
| ------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Main menu, Credits       | `state.run === null`                                      | Credits is UI-only                                                                                                                                                        | `startRun`                                                                                                               |
| Level intro              | `map` and `!level.started`                                | `level.map`: name, land, hazard, boss (`enemyOf` for its name and signature)                                                                                              | `beginLevel`: also applies `levelStart` blessings, which can open a card reward first                                    |
| **Map**                  | `map` and `level.started`                                 | `run.level`; `routeCost` for the route preview                                                                                                                            | `planRoute { route }`, `go`                                                                                              |
| Confirm dialog: the boss | `bossConfirm`, over the map                               | —                                                                                                                                                                         | `confirmBoss`, `cancelBoss`                                                                                              |
| **Fight**                | `fight`                                                   | `phase.fight`: enemy, player, hand, piles, `turn`, `modifiers` for the modifier row, `blessings`, `tutorial`; `phase.source`; `intentOf`, `canPlay`                       | `playCard { handIndex }`, `endTurn`                                                                                      |
| Tutorial hints           | `fight` with `fight.tutorial`                             | `content.catalogue.tutorial.hints`; which hint is showing is UI-only                                                                                                      | —                                                                                                                        |
| **Card reward**          | `reward` whose `source` is a fight, `event` or `blessing` | `phase.reward`: `gold`, `keys`, `health`, `bounty`, `blessings`, the `cards` to pick from                                                                                 | `pickCard { index }`, `skipReward`                                                                                       |
| Chest, Locked chest      | `reward` whose `source` is `chest` or `lockedChest`       | The same `reward`: what it held, already added; a chest's cards bonus and a locked chest's rares are its `cards`, the blessing is in `blessings`                          | `pickCard { index }`, `skipReward` ("Take")                                                                              |
| Village                  | `village`                                                 | `villageServices(content, run, phase.at)`: each service's price and why it's unavailable (`gold`, `used`, `fullHealth`, `smallestDeck`, `bountyActive`, `noBountyTarget`) | `buyFood`, `rest`, `buyCard { index }`, `takeBounty`, `leaveLocation`; Remove a card opens the Deck view in removal mode |
| Shrine                   | `shrine`                                                  | `phase.offer` (blessing ids); an empty offer means every blessing is owned and `phase.heal` was healed                                                                    | `pickBlessing { index }`; with an empty offer, `leaveLocation`                                                           |
| Mystery event            | `event`                                                   | `eventOf(content, phase.event)`; `eventChoices`: each choice and why it's unavailable (`cost`, or `wouldKill` for "Would kill you")                                       | `pickChoice { index }`; there is no leaving without a choice                                                             |
| Event result             | `eventResult`                                             | `phase.result`: the `choice` and `outcome` picked, the `roll` (1–100), the `changes`, and the `cards` a `cardReward` offers next; `run.health` 0 means Continue is death  | `continue`                                                                                                               |
| Level complete           | `levelWon`                                                | `phase.stats`                                                                                                                                                             | `nextLevel`                                                                                                              |
| Death                    | `dead` (at least 1 life left)                             | `phase.cause`: a fight with an enemy id, starved, lava, or an event; `run.lives`                                                                                          | `retryLevel`                                                                                                             |
| Run over                 | `runOver`                                                 | `phase.won`, `phase.score` (each part and `total`), `phase.cause`, `run.stats`                                                                                            | `startRun`, `quitToMenu`                                                                                                 |
| Pause menu               | over any run screen, UI-only                              | `run.lives`: Restart level is unavailable with 0                                                                                                                          | `restartLevel` after the confirm dialog, `quitToMenu`                                                                    |
| Deck view                | over any run screen, UI-only                              | `run.deck`                                                                                                                                                                | In removal mode: `removeCard { deckIndex }`                                                                              |

TopBar's DeckButton and MenuButton open the overlays with `useOverlays().open('deck')` or `open('pause')`; Remove a card in the village opens `open('removal')`. A `?seed=` link opens straight into a run; without one, the game starts on the Main menu.

An action that doesn't fit the phase, or that the player can't use now (too little gold, used already), changes nothing. When something gives more than one card reward at once, for example a locked chest whose blessing also offers cards, they come one after the other: each time, the Card reward or Chest screen shows the next `cards`.

### Ready-made answers for screens

- `routeCost(content, level)` from `core/map.ts`: the food and health the planned route costs, step by step, for the preview before Go. Each step's `health` is its `hunger` (food it can't pay for) plus `lava`.
- `intentOf(content, fight)` and `canPlay(content, fight, handIndex)` from `core/fight.ts`: what the enemy's intent shows (the real damage after strength and Chill), and whether a card can be played now.
- `locationAt(level, hex)` and `pathTo(from, to)` from `core/map.ts`: the location on a tile, and a shortest chain of steps.
- `villageServices` from `core/village.ts`, and `eventOf` and `eventChoices` from `core/events.ts`.
- `cardOf`, `enemyOf` and `blessingOf` from `core/content.ts`: a card, an enemy or a blessing by id.

Add `?debug` to the URL to print the state as JSON in the browser console after every action, for bug reports. When a screen needs something the state doesn't give yet, ask the programmer.

To build a screen, follow [`design/ui-rules.md`](design/ui-rules.md). In code:

- **Positions:** `rectStyle(layout.MapScreen.HexGrid)`, from `ui/design.ts`.
- **Colours and sizes in CSS:** every token is a variable, so `color.resource.food` is `var(--color-resource-food)` and `text.h1` is `var(--text-h1)`.
- **Colours and sizes in TypeScript:** `tokens.color.resource.food`.
- **Text:** `t('some.key')` with the key in `data/text.json`.

## Contribute

1. Branch from `main`, named `<type>/<scope>`, for example `feat/stage-1-map-screen`. Commits and PR titles follow [Git naming in CLAUDE.md](CLAUDE.md#git-naming).
2. Run `npm run check`.
3. Open a pull request and merge it yourself once the `build` check passes. Review is optional; mention the owner of any area you touch (the UI / Level designer for screens).
