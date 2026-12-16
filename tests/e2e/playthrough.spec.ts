/**
 * TC-T2 / TC-T3: automated browser playthroughs of the real build, by the tester's script (finish
 * tasks T2, #59, and part 1 of T3, #60). These are not playtests with outside players.
 *
 * The script plays only through the screens: it clicks the elements a player would click. It reads
 * the game state the build logs with `?debug` to decide what to click, and after every click checks
 * that the game reached exactly the state that action gives (playthrough/driver.ts) and that the DD
 * rules held (playthrough/rules.ts). Decisions: playthrough/brain.ts.
 *
 *   E2E_CHANNEL=chrome E2E_BASE_URL=http://localhost:4174/ E2E_OUT=tests/results/finish-t3 \
 *     npx --prefix tests playwright test --config tests/e2e/playwright.config.ts playthrough
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cardOf, enemyOf } from '../../src/core/content';
import type { Hex } from '../../src/core/hex';
import type { LevelStart, Run } from '../../src/core/state';
import { resetAttempt, type Plan } from './playthrough/brain';
import { content, REPO } from './playthrough/content';
import { Game } from './playthrough/driver';
import {
  FROSTPEAK_DIRECT,
  FULL_RUN,
  level1Route,
  whisperwood,
  type RouteName,
} from './playthrough/plans';
import { summarize, type Transition } from './playthrough/record';
import { RuleChecker, text } from './playthrough/rules';

const OUT = `${REPO}/${process.env.E2E_OUT ?? 'tests/results/latest'}`;
const SHOTS = `${OUT}/screenshots`;
const DATA = `${OUT}/playthrough`;
mkdirSync(DATA, { recursive: true });

/** Seeds, chosen by trying the plans in memory first (all of them reach what each test needs). */
const SEED = { routes: 1, tutorial: 7, fullRun: 1, death: 3 };

// The build logs the whole state after every action; a trace of hundreds of those takes longer to
// save than the test runs. A failure leaves its own dump (driver.ts) and the screenshots instead.
test.use({ trace: 'off' });

test.beforeEach(({}, testInfo) => {
  testInfo.setTimeout(6 * 60_000);
});

interface Session {
  game: Game;
  rules: RuleChecker;
  onStep: (t: Transition) => Promise<void>;
}

function session(page: Page, prefix: string): Session {
  const game = new Game(page, SHOTS, prefix);
  const rules = new RuleChecker(page);
  return { game, rules, onStep: (t) => rules.check(t, game.transitions.length) };
}

async function buildInfo(page: Page): Promise<string> {
  return ((await page.locator('#BuildInfo').textContent()) ?? '').trim();
}

function save(name: string, data: unknown): void {
  writeFileSync(`${DATA}/${name}.json`, JSON.stringify(data, null, 2));
}

function noErrors(game: Game): void {
  expect(game.errors, 'page errors and console errors').toEqual([]);
}

const runOf = (game: Game): Run => game.run;
const snapshot = (run: Run): LevelStart => ({
  health: run.health,
  maxHealth: run.maxHealth,
  gold: run.gold,
  keys: run.keys,
  deck: run.deck,
  blessings: run.blessings,
  seenEvents: run.seenEvents,
});

// TC-T2-01..03: level 1 on each route of plan/route-intent.md, to the Goblin chief.

const ROUTES: readonly { id: string; name: RouteName }[] = [
  { id: 'TC-T2-01', name: 'direct' },
  { id: 'TC-T2-02', name: 'safe' },
  { id: 'TC-T2-03', name: 'rich' },
];

for (const { id, name } of ROUTES) {
  test(`${id} level 1 by the ${name} route, from Level intro to the Goblin chief fight`, async ({
    page,
  }) => {
    const { game, rules, onStep } = session(page, id.toLowerCase());
    await game.open(`?seed=${String(SEED.routes)}&debug`);
    await expect(page.locator('#LevelIntro')).toBeVisible();
    const route = level1Route(name);
    // The safe route also presses "Not yet" once: the player stays, the route is cleared.
    const plan: Plan = {
      paths: { 0: route },
      cancelBossOnce: name === 'safe',
      stopOn: ['levelWon', 'dead'],
    };
    await game.play(plan, { onStep });

    // Every tile of the route was walked, in order, and the boss confirm came before the boss tile.
    const visited = runOf(game).level.visited.map((hex) => hex.join(','));
    expect(visited, 'the route walked').toEqual(
      [whisperwood.start, ...route].map((hex) => hex.join(',')),
    );
    const summary = summarize(game.transitions);
    expect(summary.bossArrivals.length, 'the boss confirm showed').toBeGreaterThanOrEqual(1);
    if (name === 'safe') {
      expect(summary.bossCancelled).toEqual([1]);
      const cancel = game.transitions.find((t) => t.action.type === 'cancelBoss');
      expect(cancel?.after.run?.level.route, '"Not yet" clears the route').toEqual([]);
      expect(cancel?.after.run?.level.playerAt, '"Not yet" keeps the player in place').toEqual(
        cancel?.before.run?.level.playerAt,
      );
    }
    const boss = summary.fights.find((f) => f.kind === 'boss');
    expect(boss?.enemy, 'the boss fight started').toBe('goblin-chief');
    const arrival = summary.bossArrivals[0];
    const result = {
      route: name,
      seed: SEED.routes,
      build: await buildInfo(page),
      steps: route.length,
      foodAtBoss: arrival?.food,
      healthAtBoss: arrival?.health,
      fightsBeforeBoss: arrival?.fightsBefore,
      turnsBeforeBoss: arrival?.turnsBefore,
      bossTurns: boss?.turns,
      bossWon: boss?.won,
      healthAfterBoss: boss?.healthEnd,
      entered: summary.entered,
      villageActions: summary.villageActions,
      fights: summary.fights,
      actions: game.transitions.length,
      wallSeconds: game.wallSeconds(),
      screens: game.screensSeen,
      rulesChecked: Object.fromEntries(rules.checked),
    };
    save(id, result);
    // Route intent (plan/route-intent.md): the fights before the boss on each route.
    const fightsWanted = { direct: 3, safe: 2, rich: 1 }[name];
    expect.soft(arrival?.fightsBefore, 'fights before the boss (route intent)').toBe(fightsWanted);
    noErrors(game);
  });
}

// TC-T2-04: the tutorial fight.

test('TC-T2-04 the first fight is the tutorial: scripted draws and the 4 hints', async ({
  page,
}) => {
  const { game, onStep } = session(page, 'tc-t2-04');
  const tutorial = JSON.parse(readFileSync(`${REPO}/data/tutorial/tutorial.json`, 'utf8')) as {
    enemy: string;
    drawOrder: string[];
    hints: Record<'intent' | 'energy' | 'block' | 'endTurn', string>;
  };
  await game.open(`?seed=${String(SEED.tutorial)}&debug`);
  const plan: Plan = { paths: { 0: level1Route('direct') } };
  await game.play(plan, { onStep, until: (s) => s.run?.phase.kind === 'fight' });

  const run = runOf(game);
  if (run.phase.kind !== 'fight') throw new Error('no fight');
  expect(run.phase.fight.tutorial, 'the first fight is the tutorial').toBe(true);
  expect(run.phase.fight.enemy.id, 'the tutorial enemy').toBe(tutorial.enemy);
  await expect(page.locator('#EnemyName')).toHaveText(enemyOf(content, tutorial.enemy).name);
  const names = (ids: string[]) => ids.map((card) => cardOf(content, card).name);
  expect(run.phase.fight.hand, 'hand 1 = the first 5 scripted draws').toEqual(
    tutorial.drawOrder.slice(0, 5),
  );
  await expect(page.locator('#Hand .game-card-name')).toHaveText(
    names(tutorial.drawOrder.slice(0, 5)),
  );

  // The hints, one at a time, in order, never over the hand or End turn.
  const order = ['intent', 'energy', 'block', 'endTurn'] as const;
  const hint = page.locator('#TutorialHint');
  // TutorialHints.tsx: a hint is "never over the hand or the button it points at".
  const cards = await page.locator('#Hand .game-card').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }),
  );
  const endTurn = await page.locator('#EndTurnButton').boundingBox();
  type Box = { x: number; y: number; width: number; height: number } | null;
  const overlap = (a: Box, b: Box) =>
    !a || !b
      ? 0
      : Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
        Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  const covered: string[] = [];
  for (const [i, key] of order.entries()) {
    await expect(hint).toBeVisible();
    await expect(hint.locator('p')).toHaveText(tutorial.hints[key]);
    await expect(hint).toContainText(
      text('tutorial.progress', { hint: i + 1, hints: order.length }),
    );
    await expect(hint.locator('button')).toHaveText(
      i === order.length - 1 ? text('tutorial.done') : text('tutorial.next'),
    );
    const box = await hint.boundingBox();
    cards.forEach((card, c) => {
      const area = Math.round(overlap(box, card));
      if (area > 0)
        covered.push(
          `hint ${String(i + 1)} (${key}) covers ${String(area)} px² of hand card ${String(c + 1)}`,
        );
    });
    if (overlap(box, endTurn) > 0) covered.push(`hint ${String(i + 1)} (${key}) covers End turn`);
    await page.screenshot({ path: `${SHOTS}/tc-t2-04-hint-${String(i + 1)}-${key}.png` });
    const states = game.states.length;
    await hint.locator('button').click();
    expect(game.states.length, 'a hint button is UI only, it sends no action').toBe(states);
  }
  await expect(hint).toBeHidden();
  // Hint 4 covers hand card 5: BUG-017 (#79), checked by its own test below, so this one stays
  // about the tutorial. `covered` is saved with the evidence.

  // Play turn 1, then hand 2 = the next 5 scripted draws.
  await game.play(plan, {
    onStep,
    until: (s) => s.run?.phase.kind !== 'fight' || (s.run.phase.fight.turn ?? 0) >= 2,
  });
  const second = runOf(game);
  expect(second.phase.kind, 'the tutorial lasts past turn 1').toBe('fight');
  if (second.phase.kind === 'fight') {
    expect(second.phase.fight.hand, 'hand 2 = scripted draws 6–10').toEqual(
      tutorial.drawOrder.slice(5, 10),
    );
    await expect(page.locator('#Hand .game-card-name')).toHaveText(
      names(tutorial.drawOrder.slice(5, 10)),
    );
  }
  await game.play(plan, { onStep, until: (s) => s.run?.phase.kind !== 'fight' });
  const fight = summarize(game.transitions).fights[0];
  expect(fight?.won, 'the tutorial fight is won').toBe(true);
  save('TC-T2-04', {
    seed: SEED.tutorial,
    build: await buildInfo(page),
    hints: order.map((k) => tutorial.hints[k]),
    covered,
    fight,
  });
  noErrors(game);
});

// BUG-017 (#79): an expected failure. It passes while hint 4 covers hand card 5; the day it turns
// red, the bug is fixed: drop `test.fail` and rename it "… (regression BUG-017)" (tests/bugs/README.md).

test.fail('BUG-017 (#79) no tutorial hint covers the hand (hint 4 covers hand card 5)', async ({ page }) => {
  const { game, onStep } = session(page, 'bug-017');
  await game.open(`?seed=${String(SEED.tutorial)}&debug`);
  const plan: Plan = { paths: { 0: level1Route('direct') } };
  await game.play(plan, { onStep, until: (s) => s.run?.phase.kind === 'fight' });
  const hint = page.locator('#TutorialHint');
  const cards = page.locator('#Hand .game-card');
  const area = async () => {
    const h = await hint.boundingBox();
    let total = 0;
    for (const card of await cards.all()) {
      const c = await card.boundingBox();
      if (!h || !c) continue;
      total +=
        Math.max(0, Math.min(h.x + h.width, c.x + c.width) - Math.max(h.x, c.x)) *
        Math.max(0, Math.min(h.y + h.height, c.y + c.height) - Math.max(h.y, c.y));
    }
    return Math.round(total);
  };
  const covered: number[] = [];
  for (let i = 0; i < 4; i++) {
    await expect(hint).toBeVisible();
    covered.push(await area());
    await hint.locator('button').click();
  }
  expect(covered, 'px² of the hand under hints 1–4').toEqual([0, 0, 0, 0]);
});

// BUG-018 (#80), TC-T2-05: what the first monster tile shows is what the player fights there. An
// expected failure while the tutorial swaps the enemy dealt to the tile (see BUG-017 for the rule).

test.fail('BUG-018 (#80) TC-T2-05 the first monster tile shows the enemy of the tutorial fight', async ({ page }) => {
  const { game, onStep } = session(page, 'tc-t2-05');
  // Seed 1 deals the Goblin scout to the first monster tile; the tutorial fights the Bog rat there.
  await game.open(`?seed=${String(SEED.routes)}&debug`);
  const plan: Plan = { paths: { 0: level1Route('direct') } };
  await game.play(plan, { onStep, until: (s) => s.run?.level.started === true });
  const first: Hex = [1, 5];
  // DD 4.3: details are shown within 2 steps; the tile is 1 step from the start.
  await page.locator(`#HexGrid g.hex[data-hex="${first.join(',')}"]`).hover();
  const shown = ((await page.locator('#TileTooltip span').first().textContent()) ?? '').trim();
  await game.shot('first-monster-tile');
  await game.play(plan, { onStep, until: (s) => s.run?.phase.kind === 'fight' });
  const fought = ((await page.locator('#EnemyName').textContent()) ?? '').trim();
  await game.shot('tutorial-enemy');
  const level = game.transitions[0]?.after.run?.level;
  const enemiesDealt = (level?.locations ?? [])
    .filter((l) => l.detail.kind === 'enemy')
    .map((l) => `${l.at.join(',')}: ${l.detail.kind === 'enemy' ? l.detail.enemy : ''}`);
  save('TC-T2-05', {
    seed: SEED.routes,
    build: await buildInfo(page),
    tileShows: shown,
    fought,
    enemiesDealt,
  });
  noErrors(game);
  expect(fought, `the tile showed "${shown}", the fight is against "${fought}"`).toBe(shown);
});

// TC-T3-01: a full run from the Main menu to the score.

test('TC-T3-01 a full run from the Main menu to Run over: every location type, ice and lava, the score', async ({
  page,
}) => {
  const { game, rules, onStep } = session(page, 'tc-t3-01');
  // A link without ?seed opens the Main menu with a seed from the clock (src/main.tsx); fix the
  // clock so the run is the one tried in memory.
  const base = 1_765_000_000_000;
  await page.clock.setFixedTime(new Date(base - (base % 1_000_000) + SEED.fullRun));
  await game.open('?debug');
  await expect(page.locator('#MainMenu')).toBeVisible();
  expect(game.state.run, 'the Main menu has no run').toBeNull();
  await expect(page.locator('#BuildInfo')).toContainText(`seed ${String(SEED.fullRun)}`);
  const build = await buildInfo(page);

  const plan: Plan = {
    paths: FULL_RUN,
    removeCard: true,
    pauseAt: { 1: [[3, 4]], 2: [[6, 4]] },
  };
  const checks: string[] = [];
  await game.play(plan, {
    onStep: async (t) => {
      await onStep(t);
      const run = t.after.run;
      if (!run || !t.before.run) return;
      const at = run.level.playerAt;
      const terrain = run.level.map.terrain[at[1]]?.[at[0]];
      if (t.action.type === 'go' && terrain === 'i' && run.phase.kind === 'map') {
        // DD 4.4 / map.md: the Chilled badge on the token and the note in TileDetails.
        await expect(
          page.locator('#PlayerToken .chilled-badge'),
          'Chilled badge after ice',
        ).toBeVisible();
        await expect(page.locator('#TileDetails .chilled')).toHaveText(text('map.chilled'));
        await game.shot('map-chilled-after-ice');
        checks.push(
          `ice at ${at.join(',')}: Chilled badge shown, food ${String(t.before.run.level.food)} → ${String(run.level.food)}`,
        );
      }
      if (t.action.type === 'go' && terrain === 'l' && run.phase.kind === 'map') {
        await expect(page.locator('#HealthChip')).toContainText(String(run.health));
        await game.shot('map-after-lava');
        checks.push(
          `lava at ${at.join(',')}: health ${String(t.before.run.health)} → ${String(run.health)}`,
        );
      }
      if (
        run.phase.kind === 'fight' &&
        t.before.run.phase.kind !== 'fight' &&
        run.phase.fight.modifiers.chilled
      ) {
        await game.shot('fight-chilled');
        checks.push(
          `Chilled fight with ${run.phase.fight.enemy.id}: energy on turn 1 ${String(run.phase.fight.player.energy)}/3`,
        );
      }
      if (
        run.phase.kind === 'fight' &&
        t.before.run.phase.kind !== 'fight' &&
        run.phase.fight.modifiers.rested
      ) {
        await game.shot('fight-rested');
      }
    },
  });

  const run = runOf(game);
  expect(run.phase.kind, 'the run ends on Run over').toBe('runOver');
  const summary = summarize(game.transitions);
  const types = new Set(summary.entered.map((e) => e.type));
  for (const type of ['monster', 'elite', 'chest', 'lockedChest', 'village', 'shrine', 'event']) {
    expect.soft([...types], `location type ${type} entered`).toContain(type);
  }
  expect.soft(summary.villageActions.length, 'a village service used').toBeGreaterThan(0);
  expect.soft(summary.blessingsTaken.length, 'a shrine blessing taken').toBeGreaterThan(0);
  expect.soft(summary.choices.length, 'an event choice made').toBeGreaterThan(0);
  expect
    .soft(
      summary.fights.some((f) => f.chilled && f.energyTurn1 === 2),
      'a Chilled fight with 2 energy',
    )
    .toBe(true);
  expect
    .soft(
      summary.steps.some((s) => s.terrain === 'l' && s.health === 4),
      'lava burned 4',
    )
    .toBe(true);
  for (const screen of [
    'MainMenu',
    'LevelIntro',
    'MapScreen',
    'BossConfirm',
    'FightScreen',
    'CardReward',
    'Chest',
    'LockedChest',
    'VillageScreen',
    'ShrineScreen',
    'MysteryEvent',
    'EventResult',
    'LevelComplete',
    'RunOver',
  ]) {
    expect.soft(game.screensSeen, `screen ${screen} shown`).toContain(screen);
  }
  await expect(page.locator('#RunOver')).toBeVisible();

  // Per level: route, health and food on arrival at the boss.
  const levels = [0, 1, 2].map((index) => {
    const fights = summary.fights.filter((f) => f.level === index + 1);
    return {
      level: index + 1,
      route: FULL_RUN[index]?.map((hex: Hex) => hex.join(',')).join(' '),
      arrival: summary.bossArrivals.find((a) => a.level === index + 1),
      fights: fights.map(
        (f) =>
          `${f.enemy} (${f.kind}): ${String(f.turns)} turns, health ${String(f.healthStart)} → ${String(f.healthEnd)}${f.chilled ? ', Chilled' : ''}${f.rested ? ', Rested' : ''}`,
      ),
      entered: summary.entered.filter((e) => e.level === index + 1).map((e) => `${e.type} ${e.at}`),
      steps: summary.steps.filter((s) => s.level === index + 1),
    };
  });
  save('TC-T3-01', {
    seed: SEED.fullRun,
    build,
    end: summary.end,
    levels,
    checks,
    deaths: summary.deaths,
    villageActions: summary.villageActions,
    blessingsTaken: summary.blessingsTaken,
    choices: summary.choices,
    cardsTaken: summary.cardsTaken,
    gameTurns: summary.fights.reduce((sum, f) => sum + f.turns, 0),
    mapMoves: game.transitions.filter(
      (t) => t.action.type === 'go' || t.action.type === 'confirmBoss',
    ).length,
    actions: game.transitions.length,
    wallSeconds: game.wallSeconds(),
    screens: game.screensSeen,
    hints: game.hintsSeen,
    finalRun: {
      health: run.health,
      maxHealth: run.maxHealth,
      gold: run.gold,
      lives: run.lives,
      deck: run.deck,
      blessings: run.blessings,
    },
    rulesChecked: Object.fromEntries(rules.checked),
  });
  noErrors(game);
});

// TC-T3-02: deaths, retries, and Run over by death.

test('TC-T3-02 a death and a retry restore the level start; losing every life ends the run', async ({
  page,
}) => {
  const { game, rules, onStep } = session(page, 'tc-t3-02');
  await game.open(`?seed=${String(SEED.death)}&debug`);
  // Level 1 is won by the safe route. On level 2 (direct route) the first fight is won and its card
  // taken, so the run differs from the level start; then the player only presses End turn.
  const plan: Plan = {
    paths: { 0: level1Route('safe'), 1: FROSTPEAK_DIRECT },
    alwaysTakeCard: true,
    fight: (run, memory) =>
      run.levelIndex === 1 &&
      (run.lives < content.numbers.run.lives || memory.fightsThisAttempt >= 2)
        ? 'passive'
        : 'search',
    stopOn: ['dead', 'levelWon'],
  };
  await game.play(plan, { onStep });
  expect(runOf(game).phase.kind, 'level 1 won').toBe('levelWon');
  await game.act({ type: 'nextLevel' });
  const start = snapshot(runOf(game));
  expect(runOf(game).levelStart, 'the level start is the run as level 2 begins').toEqual(start);

  const deaths: Record<string, unknown>[] = [];
  for (let death = 1; death <= content.numbers.run.lives + 1; death++) {
    await game.play(plan, {
      onStep,
      until: (s) => s.run?.phase.kind === 'dead' || s.run?.phase.kind === 'runOver',
    });
    const dead = runOf(game);
    const { phase } = dead;
    if (phase.kind !== 'dead' && phase.kind !== 'runOver')
      throw new Error(`expected a death, got ${phase.kind}`);
    const cause = phase.cause;
    if (!cause || cause.kind !== 'fight')
      throw new Error(`expected a death in a fight, got ${JSON.stringify(cause)}`);
    const causeText = text('death.fight', { enemy: enemyOf(content, cause.enemy).name });
    deaths.push({
      death,
      cause: causeText,
      livesShown: dead.lives,
      deckAtDeath: dead.deck.length,
      goldAtDeath: dead.gold,
      fightsThisAttempt: game.memory.fightsThisAttempt,
    });
    if (phase.kind === 'runOver') {
      expect(death, 'Run over comes after the last life').toBe(content.numbers.run.lives + 1);
      await expect(page.locator('#RunOver')).toBeVisible();
      await expect(page.locator('#RunOver')).toContainText(text('runOver.lost'));
      await expect(page.locator('#RunOver')).toContainText(causeText);
      expect(dead.lives).toBe(0);
      expect(phase.won).toBe(false);
      break;
    }
    // DD 4.1: the death screen shows the cause and the lives before the retry.
    const lives = dead.lives;
    expect(lives, 'lives at death').toBe(content.numbers.run.lives - (death - 1));
    await expect(page.locator('#DeathScreen')).toContainText(causeText);
    await expect(page.locator('#DeathScreen')).toContainText(
      lives === 1 ? text('death.livesOne') : text('death.lives', { lives }),
    );
    if (death === 1) {
      // The first attempt changed the run (a fight won, a card taken) before the death.
      expect(dead.deck.length, 'a card was taken on level 2 before dying').toBeGreaterThan(
        start.deck.length,
      );
    }
    await game.shot(`death-${String(death)}`);
    await game.act({ type: 'retryLevel' });
    // DD 4.1: one life spent; the run as the level started; the level from its start.
    const retried = runOf(game);
    expect(retried.lives, 'retry spends one life').toBe(lives - 1);
    expect(
      snapshot(retried),
      'retry restores health, max health, gold, keys, deck, blessings, events seen',
    ).toEqual(start);
    expect(retried.level.food, 'retry restores the food').toBe(retried.level.map.startFood);
    expect(retried.level.playerAt, 'retry puts the player on the start tile').toEqual(
      retried.level.map.start,
    );
    expect(retried.level.route).toEqual([]);
    expect(retried.level.modifiers, 'retry clears Chilled and Rested').toEqual({
      chilled: false,
      rested: false,
    });
    expect(retried.level.bounty).toBeNull();
    expect(
      retried.level.locations.every((l) => !l.resolved),
      'every location is back',
    ).toBe(true);
    expect(retried.levelIndex, 'the same level').toBe(1);
    await expect(page.locator('#LevelIntro')).toBeVisible();
    resetAttempt(game.memory);
    await game.act({ type: 'beginLevel' });
    await expect(page.locator('#HealthChip')).toContainText(String(start.health));
    await expect(page.locator('#LivesChip')).toContainText(String(lives - 1));
    await expect(page.locator('#GoldChip')).toContainText(String(start.gold));
  }
  const summary = summarize(game.transitions);
  save('TC-T3-02', {
    seed: SEED.death,
    build: await buildInfo(page),
    levelStart: { ...start, deck: start.deck.length },
    deaths,
    end: summary.end,
    fights: summary.fights,
    actions: game.transitions.length,
    wallSeconds: game.wallSeconds(),
    screens: game.screensSeen,
    rulesChecked: Object.fromEntries(rules.checked),
  });
  noErrors(game);
});
