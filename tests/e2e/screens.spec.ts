/**
 * TC-MAPSCR and TC-FIGHT through the screens (#27, #28, T2 #59): the map screen and fight screen
 * cases of tests/test-cases/, run on the real build in a real browser.
 *
 * How it plays: `?seed=N&debug` makes the build log `[hexbound] state <json>` after every action.
 * The test reads that state to know where things are (which card is where, what the enemy will do)
 * and acts only by clicking the screen. In fights it picks its cards with the game's own core
 * (`reduce`): it tries each order of the playable cards for this turn and keeps the best one. The
 * seeds below were chosen in memory with the same core so that each case comes up; they are noted
 * at each test.
 *
 * Run (a build served on its own port, Google Chrome):
 *   E2E_CHANNEL=chrome E2E_BASE_URL=http://localhost:4175/ E2E_OUT=tests/results/finish-t2 \
 *     npx --prefix tests playwright test --config tests/e2e/playwright.config.ts screens
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Content } from '../../src/core/content';
import { canPlay, type FightState } from '../../src/core/fight';
import { isInGrid, neighbours, sameHex, type Hex } from '../../src/core/hex';
import { reduce, type GameAction } from '../../src/core/reducer';
import type { GameState, LevelState, Run } from '../../src/core/state';
import { isExampleFile, loadCatalogue, loadNumbers } from '../../src/data/load';

if (process.env.E2E_CHANNEL) test.use({ channel: process.env.E2E_CHANNEL });

const repo = new URL('../..', import.meta.url);
const REPO = fileURLToPath(repo);
const json = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, repo), 'utf8')) as T;
const OUT = process.env.E2E_OUT ?? 'tests/results/latest';
const SHOTS = fileURLToPath(new URL(`${OUT}/screenshots`, repo));

/** The game's content, read from data/ like the build bundles it (no `_` examples). */
const files = globSync(['data/*/*.json', 'data/numbers.json'], { cwd: REPO })
  .map((path) => path.replaceAll('\\', '/'))
  .sort()
  .map((path) => ({ path, text: readFileSync(`${REPO}/${path}`, 'utf8') }))
  .filter((file) => !isExampleFile(file.path));
const content: Content = { catalogue: loadCatalogue(files), numbers: loadNumbers(files) };

const text = json<Record<string, string>>('data/text.json');
const fill = (key: string, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), text[key] ?? `?${key}`);
const layout = json<{ screens: Record<string, Record<string, { x: number; y: number; w: number; h: number }>> }>(
  'design/layout.json',
).screens;
const tokens = json<{
  color: Record<string, Record<string, string>>;
  opacity: Record<string, number>;
}>('design/tokens.json');
const C = tokens.color as Record<string, Record<string, string>>;
/** A token colour as the browser reports it: `rgb(r, g, b)`. */
const rgb = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${String(n >> 16)}, ${String((n >> 8) & 255)}, ${String(n & 255)})`;
};
const whisperwood = json<{ start: Hex; boss: { at: Hex }; startFood: number }>('data/levels/whisperwood.json');
const goblinChief = content.catalogue.enemies.get('goblin-chief');

// Hex geometry (design/ui-rules.md §5): flat-top, odd columns pushed down, HexGrid at 150, 89.
const R = 46;
const H = Math.sqrt(3) * R;
const GRID = { x: 150, y: 89 };
const centre = ([col, row]: Hex) => ({
  x: GRID.x + R + col * 1.5 * R,
  y: GRID.y + H / 2 + row * H + (col % 2 === 1 ? H / 2 : 0),
});
const corner = (hex: Hex) => ({ x: centre(hex).x - R, y: centre(hex).y - H / 2 });

/** Level 1 from the start to the boss with no location on the way: 10 steps, 10 food. */
const TO_BOSS_1: Hex[] = [[0, 5], [1, 4], [1, 3], [2, 3], [3, 2], [4, 2], [5, 1], [6, 1], [7, 0], [8, 0]];
/** Back and forth next to the start, never on a location: food is spent and nothing else happens. */
const pacing = (steps: number): Hex[] => Array.from({ length: steps }, (_, i) => (i % 2 === 0 ? [0, 5] : [0, 4]));
/** Cards the test takes from a reward when a journey needs a stronger deck (the same as the seed search). */
const PICK = ['executioners-axe', 'whirlwind', 'blizzard', 'heavy-swing', 'twin-strike', 'frost-bolt', 'quick-slash', 'iron-fortress', 'shield-wall', 'spiked-guard', 'brace'];

// ---------------------------------------------------------------------------------------------
// Fight decisions: the best order of this turn's cards, by the game's own core.

function score(state: GameState): number {
  const run = state.run;
  if (!run) return -1e6;
  const { phase } = run;
  if (phase.kind === 'fight') {
    const { enemy } = phase.fight;
    return run.health - 1.5 * enemy.health - 2 * enemy.strength + 0.2 * enemy.chill;
  }
  if (phase.kind === 'dead' || (phase.kind === 'runOver' && !phase.won)) return -1e6;
  return 1e6 + run.health;
}

/** The hand indices to play this turn, in order (empty: end the turn). Cards in `ban` are never played. */
function bestTurn(state: GameState, ban: readonly string[] = []): number[] {
  const phase = state.run?.phase;
  if (phase?.kind !== 'fight') return [];
  let best = { v: score(reduce(content, state, { type: 'endTurn' })), seq: [] as number[] };
  const tried = new Set<string>();
  phase.fight.hand.forEach((id, i) => {
    if (tried.has(id) || ban.includes(id) || !canPlay(content, phase.fight, i)) return;
    tried.add(id);
    const next = reduce(content, state, { type: 'playCard', handIndex: i });
    if (next.run?.phase.kind !== 'fight') {
      const v = score(next);
      if (v > best.v) best = { v, seq: [i] };
      return;
    }
    const rest = bestTurn(next, ban);
    const after = rest.reduce((s, h) => reduce(content, s, { type: 'playCard', handIndex: h }), next);
    const v = after.run?.phase.kind === 'fight' ? score(reduce(content, after, { type: 'endTurn' })) : score(after);
    if (v > best.v) best = { v, seq: [i, ...rest] };
  });
  return best.seq;
}

/** A shortest walk to `to` that enters no unresolved location on the way. */
function safePath(level: LevelState, from: Hex, to: Hex): Hex[] {
  const blocked = (h: Hex) => !sameHex(h, to) && level.locations.some((l) => sameHex(l.at, h) && !l.resolved);
  const key = (h: Hex) => h.join(',');
  const prev = new Map<string, Hex>([[key(from), from]]);
  const queue: Hex[] = [from];
  for (let h = queue.shift(); h && !sameHex(h, to); h = queue.shift()) {
    for (const n of neighbours(h)) {
      if (!isInGrid(n) || prev.has(key(n)) || blocked(n)) continue;
      prev.set(key(n), h);
      queue.push(n);
    }
  }
  const path: Hex[] = [];
  for (let h = to; !sameHex(h, from); h = prev.get(key(h)) ?? from) path.unshift(h);
  return path;
}

// ---------------------------------------------------------------------------------------------
// The player: reads the logged state, clicks the screen.

const PREFIX = '[hexbound] state ';

class Game {
  readonly states: GameState[] = [];
  readonly errors: string[] = [];

  constructor(readonly page: Page) {
    page.on('console', (m) => {
      const line = m.text();
      if (line.startsWith(PREFIX)) this.states.push(JSON.parse(line.slice(PREFIX.length)) as GameState);
      else if (m.type() === 'error') this.errors.push(line);
    });
    page.on('pageerror', (e) => this.errors.push(e.message));
  }

  get state(): GameState {
    const s = this.states.at(-1);
    if (!s) throw new Error('no state logged yet');
    return s;
  }
  get run(): Run {
    const { run } = this.state;
    if (!run) throw new Error('no run');
    return run;
  }
  get phase() {
    return this.run.phase.kind;
  }
  get fight(): FightState {
    const { phase } = this.run;
    if (phase.kind !== 'fight') throw new Error(`not in a fight: ${phase.kind}`);
    return phase.fight;
  }

  /** A `?seed=` link opens on the Level intro of level 1. */
  async open(seed: number) {
    await this.page.goto(`?seed=${String(seed)}&debug`);
    await this.page.locator('#LevelIntro').waitFor();
    await this.page.evaluate(() => document.fonts.ready);
  }

  /** Clicks and waits for the next state: the store logs one for every action a screen sends. */
  async press(target: Locator) {
    const n = this.states.length;
    await target.click();
    await expect.poll(() => this.states.length, { timeout: 5000, intervals: [10, 25, 50, 100] }).toBeGreaterThan(n);
  }

  /** Clicks something that must send no action: no new state within 400 ms. */
  async pressIgnored(target: Locator, options: { force?: boolean } = {}) {
    const n = this.states.length;
    await target.click(options);
    await this.page.waitForTimeout(400);
    return this.states.length - n;
  }

  async begin() {
    await this.press(this.page.locator('#BeginLevelButton'));
    await this.page.locator('#HexGrid').waitFor();
  }

  tile(hex: Hex) {
    return this.page.locator(`#HexGrid g.hex[data-hex="${String(hex[0])},${String(hex[1])}"]`);
  }

  async plan(path: readonly Hex[]) {
    for (const hex of path) await this.press(this.tile(hex));
  }

  async go() {
    await this.press(this.page.locator('#GoButton'));
  }

  async walk(path: readonly Hex[]) {
    await this.plan(path);
    await this.go();
  }

  card(index: number) {
    return this.page.locator(`#HandCard${String(index + 1)}`);
  }

  /** Plays the first card in the hand with this id. */
  async playId(id: string) {
    const i = this.fight.hand.indexOf(id);
    if (i < 0) throw new Error(`no ${id} in hand: ${this.fight.hand.join(', ')}`);
    await this.press(this.card(i));
  }

  async endTurn() {
    await this.press(this.page.locator('#EndTurnButton'));
  }

  /**
   * Plays the fight to its end with the best order of cards each turn. `special` may act first (it
   * returns true when it did); `onFinalClick` runs right after the click that ends the fight.
   */
  async fightOut(opts: { ban?: string[]; special?: () => Promise<boolean>; onFinalClick?: () => Promise<void> } = {}) {
    for (let guard = 0; this.phase === 'fight' && guard < 400; guard++) {
      if (opts.special && (await opts.special())) continue;
      const [first] = bestTurn(this.state, opts.ban);
      const action: GameAction = first === undefined ? { type: 'endTurn' } : { type: 'playCard', handIndex: first };
      const ends = reduce(content, this.state, action).run?.phase.kind !== 'fight';
      if (first === undefined) await this.endTurn();
      else await this.press(this.card(first));
      if (ends && opts.onFinalClick) await opts.onFinalClick();
    }
  }

  /** Only End turn, until the fight is lost (or won by nothing). */
  async loseFight() {
    for (let guard = 0; this.phase === 'fight' && guard < 100; guard++) await this.endTurn();
  }

  /** Takes the first card of `prefer` offered, or skips; repeats while card rewards come. */
  async reward(prefer: readonly string[] = []) {
    while (this.phase === 'reward') {
      const { phase } = this.run;
      if (phase.kind !== 'reward') break;
      const i = prefer.map((id) => phase.reward.cards.indexOf(id)).find((at) => at >= 0);
      await this.press(this.page.locator(i === undefined ? '#SkipRewardButton' : `#RewardCard${String(i + 1)}`));
    }
  }

  async bossConfirm(button: 'Fight' | 'Not yet') {
    await this.page.locator('#BossConfirm').waitFor();
    await this.press(this.page.locator('#BossConfirm').getByRole('button', { name: button, exact: true }));
  }

  async nextLevel() {
    await this.press(this.page.locator('#NextLevelButton'));
    await this.page.locator('#LevelIntro').waitFor();
    await this.begin();
    await this.reward(PICK);
  }

  /** Level 1 straight to the boss and the boss fight won (seed search: seeds 1 and 14 win it). */
  async winLevel1(seed: number) {
    await this.open(seed);
    await this.begin();
    await this.walk(TO_BOSS_1);
    await this.bossConfirm('Fight');
    await this.fightOut();
    expect(this.phase, 'the Goblin chief fight is won').toBe('reward');
    await this.reward(PICK);
    expect(this.phase).toBe('levelWon');
  }

  /** On to level 2, over the ice at (3,1), to the map just before the monster on (2,1). */
  async toLevel2Ice(seed: number) {
    await this.winLevel1(seed);
    await this.nextLevel();
    await this.walk([[1, 0], [2, 0], [3, 0], [3, 1]]);
  }

  async shot(name: string) {
    await this.page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
}

/** What the TopBar chip shows, as a number. */
async function chip(page: Page, id: string): Promise<string> {
  return (await page.locator(`#${id} .chip-value`).textContent()) ?? '';
}

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error('not on screen');
  return b;
}

/** A rect from layout.json, within 1 px. */
async function expectRect(locator: Locator, want: { x: number; y: number; w: number; h: number }, name: string) {
  const b = await box(locator);
  expect.soft(Math.abs(b.x - want.x), `${name} x ${String(b.x)} vs ${String(want.x)}`).toBeLessThanOrEqual(1);
  expect.soft(Math.abs(b.y - want.y), `${name} y ${String(b.y)} vs ${String(want.y)}`).toBeLessThanOrEqual(1);
  expect.soft(Math.abs(b.width - want.w), `${name} w ${String(b.width)} vs ${String(want.w)}`).toBeLessThanOrEqual(1);
  expect.soft(Math.abs(b.height - want.h), `${name} h ${String(b.height)} vs ${String(want.h)}`).toBeLessThanOrEqual(1);
}

const css = (locator: Locator, prop: string) =>
  locator.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

/** Route steps on the map: the number in each badge and the colour of each outline. */
async function routeSteps(page: Page) {
  return page.locator('#RoutePreview .route-step').evaluateAll((steps) =>
    steps.map((s) => ({
      number: s.querySelector('text')?.textContent ?? '',
      stroke: getComputedStyle(s.querySelector('polygon') as Element).stroke,
      badge: getComputedStyle(s.querySelector('circle') as Element).fill,
      cx: Number(s.querySelector('circle')?.getAttribute('cx')),
      cy: Number(s.querySelector('circle')?.getAttribute('cy')),
    })),
  );
}

// =============================================================================================
// TC-MAPSCR: the map screen (design/screens/map.md)

test.describe('TC-MAPSCR map screen', () => {
  test('TC-MAPSCR-01 the layout matches the spec: rects from layout.json, colours from tokens (screenshot vs map.png)', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    const map = layout.MapScreen;
    for (const id of ['TopBar', 'MapArea', 'HexGrid', 'SidePanel'] as const) await expectRect(page.locator(`#${id}`), map[id], id);
    // SidePanel: padding 16, gap 16, every child 304 wide, heights fit content (map.md).
    const kids = ['BossPanel', 'RouteSummary', 'TileDetails', 'Legend'];
    let y = 72;
    for (const id of kids) {
      const b = await box(page.locator(`#${id}`));
      expect.soft(b.x, `${id} x`).toBeCloseTo(960, 0);
      expect.soft(b.width, `${id} w`).toBeCloseTo(304, 0);
      expect.soft(Math.abs(b.y - y), `${id} y ${String(b.y)}, expected ${String(y)}`).toBeLessThanOrEqual(1);
      y = b.y + b.height + 16;
    }
    for (const id of ['HealthChip', 'FoodChip', 'GoldChip', 'LivesChip', 'KeysChip'] as const) {
      const b = await box(page.locator(`#${id}`));
      expect.soft(b.y, `${id} y`).toBeCloseTo(map[id].y, 0);
      expect.soft(b.height, `${id} h`).toBeCloseTo(map[id].h, 0);
    }
    await expectRect(page.locator('#MenuButton'), map.MenuButton, 'MenuButton');
    // Colours from tokens.
    expect.soft(await css(page.locator('#SidePanel'), 'background-color')).toBe(rgb(C.bg.panel));
    expect.soft(await css(page.locator('#BossPanel'), 'background-color')).toBe(rgb(C.bg.raised));
    expect.soft(await css(page.locator('#BossPanel .boss-name'), 'color')).toBe(rgb(C.accent.danger));
    expect.soft(await css(page.locator('#MapScreen'), 'background-color')).toBe(rgb(C.bg.base));
    expect(g.errors).toEqual([]);
    await g.shot('mapscr-01-map-start');
    // The same screen with a planned route and a tooltip, like map.png.
    await g.plan([[1, 5], [2, 5], [3, 4]]);
    await g.tile([3, 5]).hover();
    await g.shot('mapscr-01-map-route-tooltip');
  });

  test('TC-MAPSCR-02 tile centres 0,0 · 1,0 · 8,6 at (196, 128.84), (265, 168.67), (748, 606.87)', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    for (const [hex, want] of [
      [[0, 0], { x: 196, y: 128.84 }],
      [[1, 0], { x: 265, y: 168.67 }],
      [[8, 6], { x: 748, y: 606.87 }],
    ] as const) {
      const b = await box(g.tile(hex).locator('polygon.hex-tile'));
      expect.soft(b.x + b.width / 2, `${hex.join(',')} x`).toBeCloseTo(want.x, 1);
      expect.soft(b.y + b.height / 2, `${hex.join(',')} y`).toBeCloseTo(want.y, 1);
    }
  });

  test('TC-MAPSCR-03 the boss is always shown: BossPanel name in accent.danger and signature; boss icon from the far corner', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await expect(page.locator('#BossPanel .boss-name')).toHaveText(fill('map.boss', { name: goblinChief?.name ?? '' }));
    expect(await css(page.locator('#BossPanel .boss-name'), 'color')).toBe(rgb(C.accent.danger));
    await expect(page.locator('#BossPanel')).toContainText(goblinChief?.signature?.text ?? '-');
    // The player starts in the far corner (0,6); the boss tile (8,0) still shows the boss icon.
    const bossIcon = g.tile(whisperwood.boss.at).locator('.location-icon circle');
    await expect(bossIcon).toHaveAttribute('fill', 'var(--color-location-boss)');
  });

  test('TC-MAPSCR-04 visibility radius 2: details within 2 steps, farther tiles at 70% with the icon only; seen stays seen', async ({ page }) => {
    // Seed 1: (1,5) is a Goblin scout (1 step from the start); (3,5) a chest with healing (3 steps).
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    const label = (hex: Hex) => labelAt(page, hex);
    expect.soft(await label([1, 5])).toBe('Goblin scout');
    expect.soft(await g.tile([1, 5]).getAttribute('opacity')).toBe('1');
    expect.soft(await label([3, 5]), '3 steps: no detail').toBeNull();
    expect.soft(await g.tile([3, 5]).getAttribute('opacity')).toBe(String(tokens.opacity['far-tile']));
    await expect.soft(g.tile([3, 5]).locator('.location-icon')).toHaveCount(1);
    // From (1,5) the chest is 2 steps away: its detail shows.
    await g.walk([[1, 5]]);
    await g.fightOut();
    await g.reward();
    expect.soft(await label([3, 5])).toBe(fill('chest.health'));
    expect.soft(await g.tile([3, 5]).getAttribute('opacity')).toBe('1');
    await g.shot('mapscr-04-after-first-fight');
  });

  test('TC-MAPSCR-05 plan a route step by step: outlines, badges 1-2-3, cost and food left after each click', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    const summary = page.locator('#RouteSummary');
    const want = [
      { hex: [0, 5] as Hex, cost: fill('route.costOne', { food: 1 }), left: 12 },
      { hex: [1, 4] as Hex, cost: fill('route.cost', { steps: 2, food: 2 }), left: 11 },
      { hex: [2, 4] as Hex, cost: `${fill('route.cost', { steps: 3, food: 4 })} ${text['route.slowNote'] ?? ''}`, left: 9 },
    ];
    for (const [i, step] of want.entries()) {
      await g.press(g.tile(step.hex));
      const steps = await routeSteps(page);
      expect.soft(steps.map((s) => s.number)).toEqual(want.slice(0, i + 1).map((_, k) => String(k + 1)));
      for (const s of steps) expect.soft(s.stroke).toBe(rgb(C.accent.primary));
      await expect.soft(summary).toContainText(step.cost);
      await expect.soft(summary).toContainText(fill('route.foodAfter', { left: step.left, food: 13 }));
    }
    // Each badge sits at (tx + 64, ty + 6) + 11.
    const steps = await routeSteps(page);
    for (const [i, s] of steps.entries()) {
      const c = corner(want[i]?.hex ?? [0, 0]);
      expect.soft(s.cx).toBeCloseTo(c.x - GRID.x + 64 + 11, 1);
      expect.soft(s.cy).toBeCloseTo(c.y - GRID.y + 6 + 11, 1);
    }
    await g.shot('mapscr-05-route-3-steps');
  });

  test('TC-MAPSCR-06 a click on the last step removes it; the cost updates', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.plan([[0, 5], [1, 4], [2, 4]]);
    await g.press(g.tile([2, 4]));
    expect((await routeSteps(page)).map((s) => s.number)).toEqual(['1', '2']);
    await expect(page.locator('#RouteSummary')).toContainText(fill('route.cost', { steps: 2, food: 2 }));
    await expect(page.locator('#RouteSummary')).not.toContainText(text['route.slowNote'] ?? '-');
  });

  test('TC-MAPSCR-07 a click on a tile that is not next to the last step is ignored', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.plan([[0, 5]]);
    expect(await g.pressIgnored(g.tile([5, 0])), 'no action sent').toBe(0);
    expect(g.run.level.route).toEqual([[0, 5]]);
    expect((await routeSteps(page)).length).toBe(1);
    expect(g.errors).toEqual([]);
  });

  test('TC-MAPSCR-08 Clear removes the route; the empty text; Go and Clear disabled at 40% and not clickable', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.plan([[0, 5], [1, 4], [2, 4]]);
    await g.press(page.locator('#ClearRouteButton'));
    expect((await routeSteps(page)).length).toBe(0);
    await expect(page.locator('#RouteSummary')).toContainText(text['route.empty'] ?? '-');
    for (const id of ['GoButton', 'ClearRouteButton']) {
      await expect(page.locator(`#${id}`)).toBeDisabled();
      expect(await css(page.locator(`#${id}`), 'opacity')).toBe(String(tokens.opacity.disabled));
      expect(await g.pressIgnored(page.locator(`#${id}`), { force: true }), `${id} sends nothing`).toBe(0);
    }
  });

  test('TC-MAPSCR-09 food short (G-09): danger outlines from step 4, "Food runs out at step 4: −3 health", Go stays enabled', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.walk(pacing(9)); // 13 − 9 = 4 food, on (0,5)
    expect(await chip(page, 'FoodChip')).toBe('4');
    await g.plan([[0, 4], [1, 3], [1, 4], [2, 4]]); // 3 normal + 1 swamp = 5 food
    const steps = await routeSteps(page);
    expect.soft(steps.map((s) => s.stroke)).toEqual([...Array(3).fill(rgb(C.accent.primary)), rgb(C.accent.danger)]);
    expect.soft(steps.map((s) => s.badge)).toEqual([...Array(3).fill(rgb(C.accent.primary)), rgb(C.accent.danger)]);
    const warning = page.locator('#RouteSummary .danger');
    await expect.soft(warning).toHaveText(fill('route.foodRunsOut', { step: 4, health: 3 }));
    expect.soft(await css(warning, 'color')).toBe(rgb(C.text.danger));
    await expect.soft(page.locator('#GoButton')).toBeEnabled();
    await g.shot('mapscr-09-food-runs-out');
  });

  test('TC-MAPSCR-10 boundary: food exactly enough, everything gold, Go enabled, food left 0', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.walk(pacing(8)); // 5 food, on (0,4)
    expect(await chip(page, 'FoodChip')).toBe('5');
    await g.plan([[0, 5], [1, 4], [1, 3], [2, 4]]); // 3 normal + 1 swamp = 5 food
    const steps = await routeSteps(page);
    expect(steps.map((s) => s.stroke)).toEqual(Array(4).fill(rgb(C.accent.primary)));
    await expect(page.locator('#RouteSummary .danger')).toHaveCount(0);
    await expect(page.locator('#RouteSummary')).toContainText(fill('route.foodAfter', { left: 0, food: 5 }));
    await expect(page.locator('#GoButton')).toBeEnabled();
  });

    // CUT: the Finish plan cut "animations beyond hit feedback" (plan/Finish_Plan.md → What we cut), so
  // this is not built. test.fixme keeps the case here for when it is.
  test.fixme('TC-MAPSCR-11 walking: the token moves step by step with "Walking…" and stops at a location, where the fight opens', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    // Part 1, the stop: a route through the monster on (1,5) stops there and opens the fight.
    await g.walk([[1, 5], [2, 5]]);
    await expect.soft(page.locator('#FightScreen')).toBeVisible();
    expect.soft(g.run.level.playerAt).toEqual([1, 5]);
    expect.soft(g.run.level.route).toEqual([[2, 5]]);
    // Part 2, the walk itself, on a route with no location: record every change of the token and of Go.
    await g.open(1);
    await g.begin();
    await g.plan([[0, 5], [0, 4], [1, 3]]);
    await page.evaluate(() => {
      const seen: { at: string; go: string }[] = [];
      (window as unknown as { t2Walk: typeof seen }).t2Walk = seen;
      const record = () => {
        const c = document.querySelector('#PlayerToken circle');
        seen.push({ at: `${c?.getAttribute('cx') ?? ''},${c?.getAttribute('cy') ?? ''}`, go: document.querySelector('#GoButton')?.textContent ?? '' });
      };
      record();
      new MutationObserver(record).observe(document.getElementById('app') as Node, { subtree: true, childList: true, attributes: true, characterData: true });
    });
    await g.go();
    await page.waitForTimeout(1500);
    const seen = await page.evaluate(() => (window as unknown as { t2Walk: { at: string; go: string }[] }).t2Walk);
    const positions = [...new Set(seen.map((s) => s.at))];
    expect.soft(positions.length, `token positions seen: ${positions.join(' → ')}`).toBeGreaterThanOrEqual(4);
    expect.soft(seen.some((s) => s.go.includes('Walking')), 'Go showed "Walking…"').toBe(true);
  });

  test('TC-MAPSCR-12 food is spent per step by the game logic: 2 normal + 1 swamp step = −4 in the TopBar', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    expect(await chip(page, 'FoodChip')).toBe('13');
    await g.walk([[0, 5], [1, 4], [2, 4]]);
    expect(await chip(page, 'FoodChip')).toBe('9');
    expect(g.run.level.food).toBe(9);
  });

  test('TC-MAPSCR-13 food 0: the chip number in text.danger; moving goes on and each missing food costs 3 health (G-09)', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.walk(pacing(13));
    expect(await chip(page, 'FoodChip')).toBe('0');
    expect(await css(page.locator('#FoodChip .chip-value'), 'color')).toBe(rgb(C.text.danger));
    await g.shot('mapscr-13-food-0');
    await g.plan([[0, 4]]);
    await expect(page.locator('#RouteSummary .danger')).toHaveText(fill('route.foodRunsOut', { step: 1, health: 3 }));
    await expect(page.locator('#GoButton')).toBeEnabled();
    await g.go();
    expect(await chip(page, 'HealthChip')).toBe('57/60');
    expect(await chip(page, 'FoodChip')).toBe('0');
    await expect(page.locator('#MapScreen')).toBeVisible();
  });

  test('TC-MAPSCR-14 tooltip placement: right of the tile at (tx + 84, ty + 4); on (8,3) it flips left and stays inside MapArea', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.tile([1, 5]).hover();
    const tip = page.locator('#TileTooltip');
    await expect(tip).toBeVisible();
    let b = await box(tip);
    const c = corner([1, 5]);
    expect.soft(b.x).toBeCloseTo(c.x + 84, 0);
    expect.soft(b.y).toBeCloseTo(c.y + 4, 0);
    await g.tile([8, 3]).hover();
    await expect(tip).toBeVisible();
    b = await box(tip);
    const left = corner([8, 3]).x;
    expect.soft(b.x + b.width, 'flipped: its right edge left of the tile').toBeLessThanOrEqual(left);
    expect.soft(b.x).toBeGreaterThanOrEqual(0);
    expect.soft(b.x + b.width).toBeLessThanOrEqual(944);
    expect.soft(b.y + b.height).toBeLessThanOrEqual(720);
    expect.soft(await css(tip, 'background-color')).toBe(rgb(C.bg.panel));
    expect.soft(await css(tip, 'border-top-color')).toBe(rgb(C.line.default));
    await g.shot('mapscr-14-tooltip-flipped');
  });

  test('TC-MAPSCR-15 a route over swamp says so in RouteSummary', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.plan([[0, 5], [1, 4]]);
    await expect(page.locator('#RouteSummary')).not.toContainText(text['route.slowNote'] ?? '-');
    await g.plan([[2, 4]]);
    await expect(page.locator('#RouteSummary')).toContainText(text['route.slowNote'] ?? '-');
  });

  test('TC-MAPSCR-16 a resolved tile: the monster icon is gone, an 8 px label.bg dot at the tile centre (G-13)', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.walk([[1, 5]]);
    await g.fightOut();
    await g.reward();
    await g.plan([[2, 5]]);
    await g.go();
    const tile = g.tile([1, 5]);
    await expect(tile.locator('.location-icon')).toHaveCount(0);
    const dot = tile.locator('circle.visited-dot');
    await expect(dot).toHaveCount(1);
    const c = centre([1, 5]);
    expect(Number(await dot.getAttribute('cx'))).toBeCloseTo(c.x - GRID.x, 1);
    expect(Number(await dot.getAttribute('cy'))).toBeCloseTo(c.y - GRID.y, 1);
    expect(Number(await dot.getAttribute('r')) * 2).toBe(8);
    expect(await css(dot, 'fill')).toBe(rgb(C.label.bg));
    await g.shot('mapscr-16-visited');
  });

  test('TC-MAPSCR-17 the same seed deals the same map', async ({ page }) => {
    const g = new Game(page);
    const icons = () =>
      page.locator('#HexGrid g.hex').evaluateAll((els) =>
        els.map((e) => `${e.getAttribute('data-hex') ?? ''}:${e.querySelector('.location-icon circle')?.getAttribute('fill') ?? '-'}`),
      );
    await g.open(7);
    await g.begin();
    const first = await icons();
    await g.open(7);
    await g.begin();
    expect(await icons()).toEqual(first);
  });

  test('TC-MAPSCR-18 different seeds deal different maps: both types of each two-way slot show across seeds 1–20', async ({ page }) => {
    const g = new Game(page);
    const seen: Record<string, Set<string>> = { '5,6': new Set(), '0,3': new Set() };
    for (let seed = 1; seed <= 20; seed++) {
      await g.open(seed);
      await g.begin();
      for (const hex of Object.keys(seen)) {
        const f = await page.locator(`#HexGrid g.hex[data-hex="${hex}"] .location-icon circle`).getAttribute('fill');
        seen[hex]?.add(f ?? '-');
      }
    }
    expect([...(seen['5,6'] ?? [])].sort()).toEqual(['var(--color-location-chest)', 'var(--color-location-mystery)']);
    expect([...(seen['0,3'] ?? [])].sort()).toEqual(['var(--color-location-chest)', 'var(--color-location-monster)']);
  });

  test('TC-MAPSCR-19 keyboard: Tab reaches Go and Clear, with a visible focus ring', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.plan([[0, 5]]);
    const reached: string[] = [];
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const id = await page.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName ?? '');
      reached.push(id);
      if (id === 'GoButton') {
        const outline = await page.evaluate(() => {
          const s = getComputedStyle(document.activeElement as Element);
          return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`;
        });
        expect.soft(outline.startsWith('none'), `Go focus outline: ${outline}`).toBe(false);
        await page.locator('#RouteSummary').screenshot({ path: `${SHOTS}/mapscr-19-go-focused.png` });
      }
    }
    expect.soft(reached).toContain('GoButton');
    expect.soft(reached).toContain('ClearRouteButton');
  });

  test('TC-MAPSCR-20 the smallest window, 960 × 540: everything scaled by 0.75, same layout', async ({ page }) => {
    await page.setViewportSize({ width: 960, height: 540 });
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.plan([[0, 5], [1, 4]]);
    const canvas = await box(page.locator('#GameCanvas'));
    expect(canvas.width).toBeCloseTo(960, 0);
    for (const id of ['SidePanel', 'HexGrid', 'BossPanel'] as const) {
      const b = await box(page.locator(`#${id}`));
      const want = layout.MapScreen[id];
      if (!want) continue;
      expect.soft(b.x, `${id} x`).toBeCloseTo(want.x * 0.75, 0);
      expect.soft(b.width, `${id} w`).toBeCloseTo(want.w * 0.75, 0);
    }
    await g.shot('mapscr-20-960x540');
  });

  test('TC-MAPSCR-21 tile labels sit on label.bg pills, 18 high, top at ty + 54, centred on the tile, text.primary', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    // Seed 1 at the start: "slow" on the three swamp tiles, the monster's name on (1,5).
    for (const hex of [[2, 4], [7, 2], [8, 2], [1, 5]] as Hex[]) {
      const pill = await labelBox(page, hex);
      expect.soft(pill, `${hex.join(',')} has a label`).not.toBeNull();
      if (!pill) continue;
      const c = corner(hex);
      expect.soft(pill.height, `${hex.join(',')} height`).toBeCloseTo(18, 0);
      expect.soft(pill.y, `${hex.join(',')} top`).toBeCloseTo(c.y + 54, 0);
      expect.soft(pill.x + pill.width / 2, `${hex.join(',')} centre`).toBeCloseTo(centre(hex).x, 0);
      expect.soft(pill.bg, `${hex.join(',')} pill`).toBe(rgb(C.label.bg));
      expect.soft(pill.color, `${hex.join(',')} text`).toBe(rgb(C.text.primary));
    }
  });

  test('TC-MAPSCR-22 a village stays after a visit: its icon at full opacity', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.walk([[0, 5], [0, 4], [1, 3], [1, 2]]);
    await expect(page.locator('#VillageScreen')).toBeVisible();
    await g.press(page.locator('#LeaveButton'));
    const tile = g.tile([1, 2]);
    await expect(tile.locator('.location-icon circle')).toHaveAttribute('fill', 'var(--color-location-village)');
    expect(await tile.getAttribute('opacity')).toBe('1');
    // The open question: is the visited dot drawn too? Recorded, not asserted.
    test.info().annotations.push({ type: 'visited dot under the village icon', description: String(await tile.locator('circle.visited-dot').count()) });
    await g.shot('mapscr-22-village-after-visit');
  });

  test('TC-MAPSCR-23 the rest of the route is kept after a stop: renumbered 1–3, food checked again', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.walk([[1, 6], [1, 5], [2, 5], [3, 4], [4, 4]]); // the monster is step 2
    await expect(page.locator('#FightScreen')).toBeVisible();
    await g.fightOut();
    await g.reward();
    await expect(page.locator('#MapScreen')).toBeVisible();
    const steps = await routeSteps(page);
    expect(steps.map((s) => s.number)).toEqual(['1', '2', '3']);
    expect(g.run.level.route).toEqual([[2, 5], [3, 4], [4, 4]]);
    await expect(page.locator('#RouteSummary')).toContainText(fill('route.cost', { steps: 3, food: 3 }));
    await expect(page.locator('#RouteSummary')).toContainText(fill('route.foodAfter', { left: 8, food: 11 }));
    await g.shot('mapscr-23-route-kept');
  });

  test('TC-MAPSCR-24 boss confirmation: "Fight the Goblin chief now?", Fight (primary) and Not yet (secondary); Not yet stays next to the boss', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    await g.walk(TO_BOSS_1);
    const dialog = page.locator('#BossConfirm');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(fill('boss.confirmTitle', { name: goblinChief?.name ?? '' }));
    await expect(dialog.getByRole('button', { name: 'Fight', exact: true })).toHaveClass(/button-primary/);
    await expect(dialog.getByRole('button', { name: 'Not yet', exact: true })).toHaveClass(/button-secondary/);
    expect(g.run.level.playerAt).toEqual([7, 0]);
    await g.shot('mapscr-24-boss-confirm');
    await g.bossConfirm('Not yet');
    await expect(dialog).toHaveCount(0);
    expect(g.run.level.playerAt).toEqual([7, 0]);
    expect(g.phase).toBe('map');
    await g.walk([[8, 0]]);
    await g.bossConfirm('Fight');
    await expect(page.locator('#FightScreen')).toBeVisible();
    await expect(page.locator('#EnemyName')).toHaveText(goblinChief?.name ?? '-');
  });

    // CUT: the Finish plan cut "animations beyond hit feedback" (plan/Finish_Plan.md → What we cut), so
  // this is not built. test.fixme keeps the case here for when it is.
  test.fixme('TC-MAPSCR-25 lava (level 3): "−4" in text.danger rises from the token and fades; the health chip updates', async ({ page }) => {
    test.setTimeout(240_000);
    // Seed 14: level 1 and level 2 won the direct way (seed search), then the lava on (6,2).
    const g = new Game(page);
    await g.toLevel2Ice(14);
    await g.walk([[2, 1]]);
    await g.fightOut();
    await g.reward(PICK);
    await g.walk(safePath(g.run.level, g.run.level.playerAt, [8, 6]));
    await g.bossConfirm('Fight');
    await g.fightOut();
    expect(g.phase, 'the Frost giant fight is won').toBe('reward');
    await g.reward(PICK);
    await g.nextLevel();
    expect(g.run.levelIndex).toBe(2);
    await expect(page.locator('#LevelName')).toHaveText(g.run.level.map.name);
    await g.plan([[7, 0], [6, 1], [6, 2]]);
    const before = g.run.health;
    await g.go();
    const damage = page.locator('#MapScreen').getByText(fill('fight.hitDamage', { amount: 4 }), { exact: true });
    await expect.soft(damage, 'a "−4" on the map').toBeVisible({ timeout: 600 });
    expect.soft(await chip(page, 'HealthChip')).toBe(`${String(before - 4)}/${String(g.run.maxHealth)}`);
    await g.shot('mapscr-25-after-lava');
  });

  test('TC-MAPSCR-26 Chilled badge after ice (level 2): label.bg badge with kw-chill at the token, the TileDetails line, gone after the fight', async ({ page }) => {
    test.setTimeout(180_000);
    const g = new Game(page);
    await g.toLevel2Ice(14);
    const badge = page.locator('#PlayerToken .chilled-badge');
    await expect(badge).toHaveCount(1);
    const circle = badge.locator('circle');
    expect.soft(Number(await circle.getAttribute('r')) * 2).toBe(16);
    expect.soft(await css(circle, 'fill')).toBe(rgb(C.label.bg));
    const icon = badge.locator('svg.icon');
    expect.soft(await icon.getAttribute('width')).toBe('14');
    expect.soft(await icon.getAttribute('fill')).toBe('var(--color-keyword-chill)');
    // At the token's top-right corner, overlapping it by 4 px.
    const token = page.locator('#PlayerToken > circle');
    const t = { cx: Number(await token.getAttribute('cx')), cy: Number(await token.getAttribute('cy')) };
    expect.soft(Number(await circle.getAttribute('cx'))).toBeCloseTo(t.cx + 14 - 4 + 8, 1);
    expect.soft(Number(await circle.getAttribute('cy'))).toBeCloseTo(t.cy - 14 + 4 - 8, 1);
    await expect.soft(page.locator('#TileDetails')).toContainText(text['map.chilled'] ?? '-');
    await page.locator('#PlayerToken').screenshot({ path: `${SHOTS}/mapscr-26-chilled-badge.png` });
    await g.shot('mapscr-26-chilled-map');
    await g.walk([[2, 1]]);
    await g.fightOut();
    await g.reward(PICK);
    await expect(page.locator('#MapScreen')).toBeVisible();
    await expect(badge).toHaveCount(0);
    await expect(page.locator('#TileDetails')).not.toContainText(text['map.chilled'] ?? '-');
  });

  test('TC-MAPSCR-27 not enough food (G-09): "Food runs out at step N: −X health" in text.danger, danger outlines from that step', async ({ page }) => {
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    // 13 food; 14 steps back and forth: the 14th can't be paid.
    await g.plan(pacing(14));
    const steps = await routeSteps(page);
    expect(steps.slice(0, 13).every((s) => s.stroke === rgb(C.accent.primary))).toBe(true);
    expect(steps[13]?.stroke).toBe(rgb(C.accent.danger));
    const warning = page.locator('#RouteSummary .danger');
    await expect(warning).toHaveText(fill('route.foodRunsOut', { step: 14, health: 3 }));
    expect(await css(warning, 'color')).toBe(rgb(C.text.danger));
    await expect(page.locator('#GoButton')).toBeEnabled();
  });
});

/** The text of the label pill on a tile, or null. */
async function labelAt(page: Page, hex: Hex): Promise<string | null> {
  return (await labelBox(page, hex))?.text ?? null;
}

/** The label pill whose centre is on this tile. */
async function labelBox(page: Page, hex: Hex) {
  const c = centre(hex);
  const pills = await page.locator('#TileLabels .tile-label').evaluateAll((els) =>
    els.map((el) => {
      const b = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return { x: b.x, y: b.y, width: b.width, height: b.height, text: el.textContent ?? '', bg: s.backgroundColor, color: s.color };
    }),
  );
  return pills.find((p) => Math.abs(p.x + p.width / 2 - c.x) < 2 && p.y > c.y - H / 2 && p.y < c.y + H / 2) ?? null;
}

// =============================================================================================
// TC-FIGHT: the fight screen and the combat core (design/screens/fight.md)

/** Seed 1, level 1: the first monster (1,5) is the tutorial fight with the Bog rat. */
async function tutorialFight(g: Game, seed = 1) {
  await g.open(seed);
  await g.begin();
  await g.walk([[1, 5]]);
  await expect(g.page.locator('#FightScreen')).toBeVisible();
  expect(g.fight.enemy.id).toBe('bog-rat');
}

async function bossFight(g: Game, seed = 1) {
  await g.open(seed);
  await g.begin();
  await g.walk(TO_BOSS_1);
  await g.bossConfirm('Fight');
  await expect(g.page.locator('#FightScreen')).toBeVisible();
}

const energy = (page: Page) => page.locator('#EnergyOrb .energy-value');
const intentValue = (page: Page) => page.locator('#EnemyIntent > span').first();

test.describe('TC-FIGHT fight screen', () => {
  test('TC-FIGHT-01 the layout matches the spec: every element at its layout.json rect (screenshot vs fight.png)', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    const r = layout.FightScreen;
    for (const id of ['TopBar', 'TurnCounter', 'EnemySprite', 'EnemyHealthBar', 'PlayerSprite', 'PlayerHealthBar', 'EnergyOrb', 'Hand', 'DrawPile', 'ExhaustPile', 'DiscardPile'] as const)
      await expectRect(page.locator(`#${id}`), r[id], id);
    await expectRect(page.locator('#EndTurnButton').locator('..'), r.EndTurnButton, 'EndTurnButton');
    const intent = await box(page.locator('#EnemyIntent'));
    // Within 1 px, like every rect here: layout.json itself puts EnemyName's centre at 640.5.
    expect.soft(Math.abs(intent.x + intent.width / 2 - 640), 'EnemyIntent centred on 640').toBeLessThanOrEqual(1);
    expect.soft(intent.y).toBeCloseTo(104, 0);
    expect.soft(intent.height).toBeCloseTo(40, 0);
    const name = await box(page.locator('#EnemyName'));
    expect.soft(Math.abs(name.x + name.width / 2 - 640), 'EnemyName centred on 640').toBeLessThanOrEqual(1);
    expect.soft(name.y).toBeCloseTo(360, 0);
    const turn = await box(page.locator('#TurnCounter'));
    expect.soft(turn.x + turn.width).toBeCloseTo(1256, 0);
    expect(g.errors).toEqual([]);
    await g.shot('fight-01-tutorial-turn-1');
    // Without the tutorial bubble: the boss fight, turn 1.
    await bossFight(g);
    await g.shot('fight-01-boss-turn-1');
  });

  test('TC-FIGHT-02 the intent is visible all turn: attack icon and "5" in intent.attack, after 2 cards and on hover', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    const check = async (when: string) => {
      await expect.soft(page.locator('#EnemyIntent'), when).toBeVisible();
      await expect.soft(intentValue(page), when).toHaveText('5');
      expect.soft(await page.locator('#EnemyIntent svg.icon').first().getAttribute('fill'), when).toBe('var(--color-intent-attack)');
      expect.soft(await css(page.locator('#EnemyIntent'), 'border-top-color'), when).toBe(rgb(C.intent.attack));
    };
    await check('turn start');
    await g.playId('strike');
    await g.playId('defend');
    await check('after 2 cards');
    await g.card(0).hover();
    await check('hovering a card');
  });

  test('TC-FIGHT-03 the intent follows the pattern: bite 5, bite 5, burrow 5, then bite 5 again', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const icon = await page.locator('#EnemyIntent svg.icon').first().getAttribute('fill');
      seen.push(`${(icon ?? '').replace('var(--color-intent-', '').replace(')', '')} ${(await intentValue(page).textContent()) ?? ''}`);
      if (i < 3) await g.endTurn();
    }
    expect(seen).toEqual(['attack 5', 'attack 5', 'block 5', 'attack 5']);
  });

  test('TC-FIGHT-04 energy: 3/3 on turn 1; a 1-cost card leaves 2/3', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    await expect(energy(page)).toHaveText('3/3');
    await g.playId('strike');
    await expect(energy(page)).toHaveText('2/3');
  });

  test('TC-FIGHT-05 an unaffordable card is at 40% and a click does nothing', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    await g.playId('strike');
    await g.playId('strike');
    await g.playId('ice-shard');
    await expect(energy(page)).toHaveText('0/3');
    for (let i = 0; i < 2; i++) {
      expect.soft(await css(g.card(i), 'opacity')).toBe(String(tokens.opacity.disabled));
      expect.soft(await g.pressIgnored(g.card(i), { force: true }), `card ${String(i + 1)} sends nothing`).toBe(0);
    }
    expect(g.fight.hand.length).toBe(2);
  });

  test('TC-FIGHT-06 a 0-cost card (Glimpse) is playable at 0 energy', async ({ page }) => {
    test.setTimeout(120_000);
    // Seed 20: the tutorial reward offers Glimpse; the Mire leech on (0,3), then the Bog troll on (4,3).
    const g = new Game(page);
    await tutorialFight(g, 20);
    await g.fightOut();
    await g.reward(['glimpse']);
    expect(g.run.deck).toContain('glimpse');
    await g.walk([[1, 4], [1, 3], [0, 3]]);
    await g.fightOut({ ban: ['glimpse'] });
    await g.reward();
    await g.walk([[1, 3], [2, 3], [3, 3], [4, 3]]);
    let checked = false;
    await g.fightOut({
      ban: ['glimpse'],
      special: async () => {
        const i = g.fight.hand.indexOf('glimpse');
        if (checked || i < 0 || g.fight.player.energy !== 0) return false;
        await expect(energy(page)).toHaveText('0/3');
        await expect.soft(g.card(i)).toBeEnabled();
        expect.soft(await css(g.card(i), 'opacity')).toBe('1');
        await page.screenshot({ path: `${SHOTS}/fight-06-glimpse-at-0-energy.png` });
        const hand = g.fight.hand.length;
        await g.press(g.card(i));
        expect.soft(g.fight.exhausted).toContain('glimpse');
        expect.soft(g.fight.hand.length).toBe(hand - 1 + 2);
        checked = true;
        return true;
      },
    });
    expect(checked, 'Glimpse came up at 0 energy').toBe(true);
  });

  test('TC-FIGHT-07 a hand of 5 fits exactly: HandCard1..5 at their layout.json rects', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    for (let i = 1; i <= 5; i++) await expectRect(page.locator(`#HandCard${String(i)}`), layout.FightScreen[`HandCard${String(i)}`] ?? { x: 0, y: 0, w: 0, h: 0 }, `HandCard${String(i)}`);
  });

  test('TC-FIGHT-08 a hand of 6 stays inside x 266–1014, the cards overlapping', async ({ page }) => {
    test.setTimeout(120_000);
    // Seed 20: Glimpse (draw 2) played first from a full hand in the Mire leech fight.
    const g = new Game(page);
    await tutorialFight(g, 20);
    await g.fightOut();
    await g.reward(['glimpse']);
    await g.walk([[1, 4], [1, 3], [0, 3]]);
    let checked = false;
    await g.fightOut({
      ban: ['glimpse'],
      special: async () => {
        const i = g.fight.hand.indexOf('glimpse');
        if (checked || i < 0 || g.fight.player.energy !== 3 || g.fight.hand.length < 5) return false;
        await g.press(g.card(i));
        const cards = await page.locator('#Hand .game-card').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((b) => ({ x: b.x, w: b.width })));
        expect.soft(cards.length).toBe(6);
        expect.soft(Math.min(...cards.map((c) => c.x))).toBeGreaterThanOrEqual(266 - 0.5);
        expect.soft(Math.max(...cards.map((c) => c.x + c.w))).toBeLessThanOrEqual(1014 + 0.5);
        for (let k = 1; k < cards.length; k++) expect.soft((cards[k]?.x ?? 0) < (cards[k - 1]?.x ?? 0) + 140, 'overlap').toBe(true);
        await g.shot('fight-08-hand-of-6');
        checked = true;
        return true;
      },
    });
    expect(checked).toBe(true);
  });

  test('TC-FIGHT-09 hover: the card moves up 24 px and is drawn on top', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    await g.card(2).hover();
    await page.waitForTimeout(300);
    const b = await box(g.card(2));
    expect(b.y).toBeCloseTo(504 - 24, 0);
    expect(await g.card(2).evaluate((el) => getComputedStyle(el.parentElement as Element).zIndex)).toBe('1');
    expect(await g.card(1).evaluate((el) => getComputedStyle(el.parentElement as Element).zIndex)).toBe('auto');
  });

  test('TC-FIGHT-10 block absorbs damage: 5 block vs Cleave 11 → health −6, block 0, PlayerBlock hidden', async ({ page }) => {
    const g = new Game(page);
    await bossFight(g); // seed 1: turn 1 hand has Defend, the chief shows Cleave 11
    await expect(intentValue(page)).toHaveText('11');
    await g.playId('defend');
    await expect(page.locator('#PlayerBlock')).toContainText('5');
    const before = g.run.health;
    await g.endTurn();
    expect(g.run.health).toBe(before - 6);
    await expect(page.locator('#PlayerBlock')).toHaveCount(0);
  });

  test('TC-FIGHT-11 block resets at the start of the player turn (G-36)', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    await g.playId('defend');
    await g.playId('defend');
    await expect(page.locator('#PlayerBlock')).toContainText('10');
    await g.endTurn(); // Bite 5: 5 block left after the hit, then the new turn resets it
    expect(g.run.health).toBe(60);
    await expect(page.locator('#PlayerBlock')).toHaveCount(0);
    expect(g.fight.player.block).toBe(0);
  });

  test('TC-FIGHT-12 unplayed cards are discarded at turn end (G-37)', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    await g.playId('strike');
    await g.playId('defend');
    await g.endTurn();
    await expect(page.locator('#DiscardPile .pile-count')).toHaveText('5');
    await expect(page.locator('#DrawPile .pile-count')).toHaveText('0');
  });

    // CUT: the Finish plan cut "animations beyond hit feedback" (plan/Finish_Plan.md → What we cut), so
  // this is not built. test.fixme keeps the case here for when it is.
  test.fixme('TC-FIGHT-13 the draw pile reshuffles: discard into draw, the DrawPile count highlights, the order follows the seed', async ({ page }) => {
    const g = new Game(page);
    const turn3 = async () => {
      await tutorialFight(g);
      await g.endTurn();
      await expect(page.locator('#DrawPile .pile-count')).toHaveText('0');
      await page.evaluate(() => {
        const seen: string[] = [];
        (window as unknown as { t2Pile: string[] }).t2Pile = seen;
        const pile = document.getElementById('DrawPile') as Element;
        const rec = () => seen.push(`${pile.className}|${getComputedStyle(pile.querySelector('.pile-count') as Element).color}|${pile.getAnimations({ subtree: true }).length}`);
        rec();
        new MutationObserver(rec).observe(pile, { subtree: true, attributes: true, childList: true, characterData: true });
      });
      await g.endTurn();
      const looks = await page.evaluate(() => (window as unknown as { t2Pile: string[] }).t2Pile);
      return { hand: g.fight.hand, looks };
    };
    const first = await turn3();
    await expect(page.locator('#DrawPile .pile-count')).toHaveText('5');
    await expect(page.locator('#DiscardPile .pile-count')).toHaveText('0');
    const again = await turn3();
    expect.soft(again.hand, 'same seed, same reshuffle').toEqual(first.hand);
    expect.soft(new Set(first.looks).size, `DrawPile looks during the reshuffle: ${first.looks.join(' ; ')}`).toBeGreaterThan(1);
  });

  test('TC-FIGHT-15 Exhaust: Ration goes to ExhaustPile, not the discard; it is back in the deck after the fight', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    await g.endTurn(); // turn 2's scripted hand holds the Ration
    const discard = g.fight.discard.length;
    await g.playId('ration');
    await expect(page.locator('#ExhaustPile .pile-count')).toHaveText('1');
    await expect(page.locator('#DiscardPile .pile-count')).toHaveText(String(discard));
    await g.fightOut();
    await expect(page.locator('#CardReward')).toBeVisible();
    await expect(page.locator('#DeckButton')).toHaveText(fill('topBar.deck', { count: 10 }));
    expect(g.run.deck.filter((c) => c === 'ration').length).toBe(1);
  });

  test('TC-FIGHT-16 Chill on the enemy: a "Chill 1" pill in keyword.chill; its attack drops to 4, then the Chill goes (G-40)', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    await g.playId('ice-shard');
    const pill = page.locator('#EnemyStatus .pill');
    await expect(pill).toHaveText(fill('status.chill', { amount: 1 }));
    expect.soft(await css(pill, 'color')).toBe(rgb(C.keyword.chill));
    await expect.soft(intentValue(page), 'the intent updates at once').toHaveText('4');
    await page.locator('#EnemyStatus').screenshot({ path: `${SHOTS}/fight-16-enemy-chill.png` });
    await g.endTurn();
    expect(g.run.health).toBe(56);
    await expect(page.locator('#EnemyStatus')).toHaveCount(0);
  });

  test('TC-FIGHT-17 Freeze (G-39): the intent shows "Skips" with kw-freeze, a "Freeze" pill, the enemy skips its move', async ({ page }) => {
    test.setTimeout(120_000);
    // Seed 30: the tutorial reward offers Flash Freeze; it comes up on turn 1 against the Mire leech on (0,3).
    const g = new Game(page);
    await tutorialFight(g, 30);
    await g.fightOut();
    await g.reward(['flash-freeze']);
    await g.walk([[1, 4], [1, 3], [0, 3]]);
    let checked = false;
    await g.fightOut({
      ban: ['flash-freeze'],
      special: async () => {
        const i = g.fight.hand.indexOf('flash-freeze');
        if (checked || i < 0 || g.fight.player.energy < 2) return false;
        await g.press(g.card(i));
        await expect.soft(page.locator('#EnemyIntent')).toContainText(text['fight.skips'] ?? '-');
        expect.soft(await page.locator('#EnemyIntent svg.icon').first().getAttribute('fill')).toBe('var(--color-keyword-freeze)');
        expect.soft(await css(page.locator('#EnemyIntent'), 'border-top-color')).toBe(rgb(C.keyword.freeze));
        await expect.soft(page.locator('#EnemyStatus')).toContainText(text['status.freeze'] ?? '-');
        expect.soft(g.fight.exhausted).toContain('flash-freeze');
        await g.shot('fight-17-frozen');
        // End the turn with whatever is left unplayed: the leech skips its move.
        const health = g.run.health;
        const moves = g.fight.enemy.movesTaken;
        await g.endTurn();
        expect.soft(g.run.health, 'no damage taken').toBe(health);
        expect.soft(g.fight.enemy.movesTaken, 'its pattern moved on').toBe(moves + 1);
        await expect.soft(page.locator('#EnemyStatus .pill', { hasText: text['status.freeze'] ?? '-' })).toHaveCount(0);
        checked = true;
        return true;
      },
    });
    expect(checked).toBe(true);
  });

  test('TC-FIGHT-18 Chilled from the ice: the FightModifiers pill, EnergyOrb 2/3 on turn 1 only', async ({ page }) => {
    test.setTimeout(180_000);
    const g = new Game(page);
    await g.toLevel2Ice(14);
    await g.walk([[2, 1]]);
    await expect(page.locator('#FightScreen')).toBeVisible();
    const pill = page.locator('#FightModifiers .pill');
    await expect.soft(pill).toHaveText(text['fight.chilled'] ?? '-');
    expect.soft(await css(pill, 'color')).toBe(rgb(C.keyword.chill));
    expect.soft(await css(pill, 'border-top-color')).toBe(rgb(C.keyword.chill));
    await expect.soft(energy(page)).toHaveText('2/3');
    await g.shot('fight-18-chilled-turn-1');
    await g.endTurn();
    await expect.soft(energy(page)).toHaveText('3/3');
  });

  test('TC-FIGHT-19 the enemy turn: after End turn nothing can be played until the next player turn', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    const n = g.states.length;
    await g.endTurn();
    // One action: the enemy's move and the next player turn come in the same state.
    expect(g.states.length).toBe(n + 1);
    expect(g.fight.turn).toBe(2);
    expect(g.run.health).toBe(55);
    await expect(page.locator('#EndTurnButton')).toBeEnabled();
    await expect(page.locator('#TurnCounter')).toHaveText(fill('fight.turn', { turn: 2 }));
  });

  test('TC-FIGHT-20 no playable card: all dimmed; End turn gets a 3 px text.primary outline', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    const button = page.locator('#EndTurnButton');
    expect(await css(button, 'outline-style')).toBe('none');
    await g.playId('strike');
    await g.playId('strike');
    await g.playId('ice-shard');
    for (let i = 0; i < 2; i++) expect.soft(await css(g.card(i), 'opacity')).toBe(String(tokens.opacity.disabled));
    expect(await css(button, 'outline-style')).toBe('solid');
    expect(await css(button, 'outline-width')).toBe('3px');
    expect(await css(button, 'outline-color')).toBe(rgb(C.text.primary));
    await g.shot('fight-20-no-playable-card');
  });

    // CUT: the Finish plan cut "animations beyond hit feedback" (plan/Finish_Plan.md → What we cut), so
  // this is not built. test.fixme keeps the case here for when it is.
  test.fixme('TC-FIGHT-21 win: a "Victory" banner for about 1 s, then the Card reward with the gold added', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    const gold = g.run.gold;
    let banner = false;
    await g.fightOut({
      onFinalClick: async () => {
        banner = await page
          .locator('#FightScreen')
          .getByText(text['reward.titleFight'] ?? 'Victory', { exact: true })
          .isVisible();
        await g.shot('fight-21-right-after-the-last-hit');
      },
    });
    expect.soft(banner, 'a Victory banner over the fight').toBe(true);
    await expect(page.locator('#CardReward')).toBeVisible();
    const won = g.run.gold - gold;
    expect(won).toBeGreaterThanOrEqual(10);
    expect(won).toBeLessThanOrEqual(15);
    expect(await chip(page, 'GoldChip')).toBe(String(g.run.gold));
    await expect(page.locator('#CardReward')).toContainText(fill('reward.gold', { gold: won }));
  });

  test('TC-FIGHT-22 loss with lives left: Death and retry; after Retry lives 2 and the level-start state (G-05)', async ({ page }) => {
    const g = new Game(page);
    await bossFight(g);
    await g.loseFight();
    await expect(page.locator('#DeathScreen')).toBeVisible();
    await expect(page.locator('#DeathScreen')).toContainText(fill('death.lives', { lives: 3 }));
    await g.shot('fight-22-death');
    await g.press(page.locator('#RetryButton'));
    await expect(page.locator('#LevelIntro')).toBeVisible();
    await g.begin();
    expect(await chip(page, 'LivesChip')).toBe('2');
    expect(await chip(page, 'HealthChip')).toBe('60/60');
    expect(await chip(page, 'FoodChip')).toBe(String(whisperwood.startFood));
    expect(await chip(page, 'GoldChip')).toBe('20');
    await expect(page.locator('#DeckButton')).toHaveText(fill('topBar.deck', { count: 10 }));
    expect(g.run.level.playerAt).toEqual(whisperwood.start);
  });

  test('TC-FIGHT-23 loss with no lives left: Run over (G-08)', async ({ page }) => {
    test.setTimeout(120_000);
    const g = new Game(page);
    await g.open(1);
    await g.begin();
    // Three quick deaths by hunger (13 food, then 20 missing food × 3 health), a retry after each.
    for (let lives = 3; lives > 0; lives--) {
      await g.walk(pacing(33));
      await expect(page.locator('#DeathScreen')).toBeVisible();
      await g.press(page.locator('#RetryButton'));
      await g.begin();
    }
    expect(await chip(page, 'LivesChip')).toBe('0');
    await g.walk(TO_BOSS_1);
    await g.bossConfirm('Fight');
    await g.loseFight();
    await expect(page.locator('#RunOver')).toBeVisible();
    await expect(page.locator('#RunOver')).toContainText(text['runOver.lost'] ?? '-');
    await g.shot('fight-23-run-over');
  });

  test('TC-FIGHT-25 enemy block: the EnemyBlock chip "5", right edge at x 512, centred on EnemyHealthBar; hidden at 0', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    await g.endTurn();
    await g.endTurn();
    await g.endTurn(); // turn 3 showed Burrow; on turn 4 the rat has 5 block
    const chipBox = page.locator('#EnemyBlock');
    await expect(chipBox).toContainText('5');
    const b = await box(chipBox);
    const bar = await box(page.locator('#EnemyHealthBar'));
    expect.soft(b.x + b.width).toBeCloseTo(512, 0);
    expect.soft(b.y + b.height / 2).toBeCloseTo(bar.y + bar.height / 2, 0);
    await g.shot('fight-25-enemy-block');
    await g.playId('strike');
    await expect(chipBox).toHaveCount(0);
  });

  test('TC-FIGHT-26 the boss signature shows in the boss fight only', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    await expect(page.locator('#BossSignature')).toHaveCount(0);
    await bossFight(g);
    const sig = page.locator('#BossSignature');
    await expectRect(sig, layout.FightScreen.BossSignature ?? { x: 0, y: 0, w: 0, h: 0 }, 'BossSignature');
    await expect(sig).toHaveText(goblinChief?.signature?.text ?? '-');
    expect.soft(await css(sig, 'font-size')).toBe('13px');
    expect.soft(await css(sig, 'color')).toBe(rgb(C.text.muted));
    expect.soft(await css(sig, 'text-align')).toBe('center');
  });

    // BUG-020 (#82): an expected failure; it turns red when the bug is fixed (tests/bugs/README.md).
  test.fail('BUG-020 (#82) TC-FIGHT-28 piles can be inspected: a click opens a list of the pile', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g);
    const before = await page.locator('#app *').count();
    for (const id of ['DrawPile', 'DiscardPile', 'ExhaustPile']) {
      await page.locator(`#${id}`).click();
      await page.waitForTimeout(300);
      const after = await page.locator('#app *').count();
      expect.soft(after, `${id}: something opened`).toBeGreaterThan(before);
      await page.keyboard.press('Escape');
    }
  });

    // BUG-019 (#81): an expected failure; it turns red when the bug is fixed (tests/bugs/README.md).
  test.fail('BUG-019 (#81) TC-FIGHT-29 player status pills: Chill from the enemy shows as "Chill 1" at PlayerStatus (G-40: −1 energy next turn)', async ({ page }) => {
    // Seed 3: the Mire leech on (0,3) opens with Numbing bite (Chill 1 + 3 damage).
    const g = new Game(page);
    await tutorialFight(g, 3);
    await g.fightOut();
    await g.reward();
    await g.walk([[1, 4], [1, 3], [0, 3]]);
    expect(g.fight.enemy.intent).toBe('numbing-bite');
    await expect(page.locator('#PlayerStatus')).toHaveCount(0);
    await g.endTurn();
    await expect.soft(energy(page), 'the rule: 1 less energy').toHaveText('2/3');
    const pill = page.locator('#PlayerStatus .pill');
    await expect.soft(pill, 'the design: "Chill 1" at PlayerStatus').toHaveText(fill('status.chill', { amount: 1 }));
    await g.shot('fight-29-player-chilled-turn');
  });

    // BUG-022 (#84): an expected failure; it turns red when the bug is fixed (tests/bugs/README.md).
  test.fail('BUG-022 (#84) TC-FIGHT-31 intent with an extra effect: the main icon and value, then a 14 px icon in its own colour; centred on 640', async ({ page }) => {
    const g = new Game(page);
    await tutorialFight(g, 3);
    await g.fightOut();
    await g.reward();
    await g.walk([[1, 4], [1, 3], [0, 3]]);
    expect(g.fight.enemy.intent).toBe('numbing-bite'); // applyChill 1, then dealDamage 3 (data)
    const icons = page.locator('#EnemyIntent svg.icon');
    await expect(icons).toHaveCount(2);
    expect.soft(await icons.nth(0).getAttribute('fill')).toBe('var(--color-intent-debuff)');
    await expect.soft(intentValue(page)).toHaveText('1');
    expect.soft(await icons.nth(1).getAttribute('width')).toBe('14');
    expect.soft(await icons.nth(1).getAttribute('fill'), 'the extra attack icon in intent.attack').toBe('var(--color-intent-attack)');
    const b = await box(page.locator('#EnemyIntent'));
    expect.soft(b.x + b.width / 2).toBeCloseTo(640, 0);
    await page.locator('#EnemyIntent').screenshot({ path: `${SHOTS}/fight-31-intent-extra.png` });
  });
});
