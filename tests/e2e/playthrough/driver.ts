/**
 * Plays the build through its screens. The test "sees" the game state the build logs with
 * `?debug` (`[hexbound] state <json>` after every action) and "acts" only by clicking the screen's
 * own elements. After every click it checks that:
 *   - exactly one new state arrived (the click reached the game once),
 *   - it is the state the game's core gives for the action the click stands for (the screen sent
 *     the right action, with the right card, tile or choice),
 *   - the state changed (the game never gets stuck),
 *   - the screen for the new phase is on screen.
 * The first time each screen shows, it takes a 1280 × 720 screenshot.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cardOf } from '../../../src/core/content';
import type { Hex } from '../../../src/core/hex';
import { reduce, type GameAction } from '../../../src/core/reducer';
import type { GameState, Run } from '../../../src/core/state';
import { decide, newMemory, type Memory, type Plan } from './brain';
import { content } from './content';
import { observe, type Transition } from './record';

const PREFIX = '[hexbound] state ';

/** The screen's root element id for a state (src/App.tsx). */
export function screenOf(state: GameState): string {
  const run = state.run;
  if (!run) return 'MainMenu';
  const { phase } = run;
  switch (phase.kind) {
    case 'map':
      return run.level.started ? 'MapScreen' : 'LevelIntro';
    case 'bossConfirm':
      return 'BossConfirm';
    case 'fight':
      return 'FightScreen';
    case 'reward':
      return phase.reward.source === 'chest'
        ? 'Chest'
        : phase.reward.source === 'lockedChest'
          ? 'LockedChest'
          : 'CardReward';
    case 'village':
      return 'VillageScreen';
    case 'shrine':
      return 'ShrineScreen';
    case 'event':
      return 'MysteryEvent';
    case 'eventResult':
      return 'EventResult';
    case 'levelWon':
      return 'LevelComplete';
    case 'dead':
      return 'DeathScreen';
    case 'runOver':
      return 'RunOver';
  }
}

const json = (value: unknown) => JSON.stringify(value);

export class Game {
  readonly states: GameState[] = [];
  readonly transitions: Transition[] = [];
  /** Page errors and console errors. */
  readonly errors: string[] = [];
  readonly screensSeen: string[] = [];
  readonly hintsSeen: string[] = [];
  readonly memory: Memory = newMemory();
  readonly startedAt = Date.now();
  private shotsTaken = new Set<string>();

  readonly page: Page;
  /** Where screenshots go; the file names start with `prefix`. */
  readonly shots: string;
  readonly prefix: string;

  constructor(page: Page, shots: string, prefix: string) {
    this.page = page;
    this.shots = shots;
    this.prefix = prefix;
    mkdirSync(shots, { recursive: true });
    page.on('pageerror', (e) => this.errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      const text = m.text();
      if (m.type() === 'error') this.errors.push(`console.error: ${text}`);
      if (text.startsWith(PREFIX))
        this.states.push(JSON.parse(text.slice(PREFIX.length)) as GameState);
    });
  }

  get state(): GameState {
    const last = this.states.at(-1);
    if (!last) throw new Error('the build has not logged a state yet (is ?debug in the URL?)');
    return last;
  }

  get run(): Run {
    const run = this.state.run;
    if (!run) throw new Error('no run');
    return run;
  }

  /** Opens the build with this query and waits for its first screen. */
  async open(query: string): Promise<void> {
    await this.page.goto(query);
    await expect
      .poll(() => this.states.length, { message: 'no state logged after loading' })
      .toBeGreaterThan(0);
    await this.page.evaluate(() => document.fonts.ready);
    await this.settle();
  }

  /** Waits until the screen of the current state is shown, and screenshots it the first time. */
  async settle(): Promise<void> {
    const screen = screenOf(this.state);
    await expect(
      this.page.locator(`#${screen}`),
      `screen #${screen} for phase ${this.state.run?.phase.kind ?? 'menu'}`,
    ).toBeVisible();
    if (!this.screensSeen.includes(screen)) this.screensSeen.push(screen);
    await this.shot(screen);
  }

  /** A 1280 × 720 screenshot, once per name. */
  async shot(name: string): Promise<void> {
    if (this.shotsTaken.has(name)) return;
    this.shotsTaken.add(name);
    await this.page.screenshot({ path: `${this.shots}/${this.prefix}-${name}.png` });
  }

  /** Does one action by clicking the screen, then checks the game got exactly that action. */
  async act(action: GameAction): Promise<GameState> {
    const before = this.state;
    const expected = JSON.parse(json(reduce(content, before, action))) as GameState;
    if (json(expected) === json(before)) {
      throw new Error(
        `the test chose ${json(action)}, which changes nothing in ${screenOf(before)}`,
      );
    }
    const count = this.states.length;
    await this.dismissHints();
    await this.click(before, action);
    await expect
      .poll(() => this.states.length, {
        message: `${json(action)}: the click on ${screenOf(before)} did not reach the game`,
        timeout: 5000,
      })
      .toBeGreaterThan(count);
    // One click, one action: a second state would mean the screen dispatched twice.
    await this.page.waitForTimeout(0);
    expect(this.states.length, `${json(action)}: one click sent more than one action`).toBe(
      count + 1,
    );
    const after = this.state;
    if (json(after) !== json(expected)) {
      const file = `${this.shots.replace(/\/screenshots$/, '')}/${this.prefix}-mismatch.json`;
      writeFileSync(file, JSON.stringify({ action, before, expected, after }, null, 1));
      throw new Error(
        `${json(action)} on ${screenOf(before)}: the game reached a different state than the action gives ` +
          `(phase ${after.run?.phase.kind ?? 'menu'}, expected ${expected.run?.phase.kind ?? 'menu'}); dump: ${file}`,
      );
    }
    this.transitions.push({ before, action, after });
    observe(before, after, this.memory);
    await this.settle();
    return after;
  }

  /**
   * Plays by the plan until it says stop (or Run over, or `until`). `onStep` runs after every
   * action, for checks on the screen at that moment. Returns the number of actions.
   */
  async play(
    plan: Plan,
    options: {
      limit?: number;
      until?: (state: GameState) => boolean;
      onStep?: (t: Transition) => Promise<void>;
    } = {},
  ): Promise<number> {
    const limit = options.limit ?? 3000;
    for (let i = 0; i < limit; i++) {
      if (options.until?.(this.state)) return i;
      const action = decide(this.state, plan, this.memory);
      if (!action) return i;
      await this.act(action);
      const last = this.transitions.at(-1);
      if (last && options.onStep) await options.onStep(last);
    }
    throw new Error(`no end after ${String(limit)} actions; last phase ${this.run.phase.kind}`);
  }

  /** The tutorial hints are UI only (no action): read each one, screenshot it, press its button. */
  async dismissHints(): Promise<void> {
    const hint = this.page.locator('#TutorialHint');
    for (let i = 0; i < 10 && (await hint.isVisible()); i++) {
      const text = (await hint.locator('p').first().textContent()) ?? '';
      this.hintsSeen.push(text);
      await this.page.screenshot({
        path: `${this.shots}/${this.prefix}-TutorialHint-${String(this.hintsSeen.length)}.png`,
      });
      await hint.locator('button').click();
    }
  }

  wallSeconds(): number {
    return Math.round((Date.now() - this.startedAt) / 100) / 10;
  }

  private tile(hex: Hex): Locator {
    return this.page.locator(`#HexGrid g.hex[data-hex="${String(hex[0])},${String(hex[1])}"]`);
  }

  /** The click (or clicks) that stand for an action on the current screen. */
  private async click(before: GameState, action: GameAction): Promise<void> {
    const page = this.page;
    const run = before.run;
    const phase = run?.phase.kind;
    switch (action.type) {
      case 'startRun':
        return page.locator('#NewRunButton').click();
      case 'quitToMenu':
        return page.locator('#QuitToMenuButton').click();
      case 'beginLevel':
        return page.locator('#BeginLevelButton').click();
      case 'planRoute': {
        const route = run?.level.route ?? [];
        if (action.route.length === 0) return page.locator('#ClearRouteButton').click();
        const last = action.route.at(-1);
        const prefix = json(action.route.slice(0, -1)) === json(route);
        if (!last || !prefix)
          throw new Error(`a route can only grow by one tile per click: ${json(action.route)}`);
        return this.tile(last).click();
      }
      case 'go':
        return page.locator('#GoButton').click();
      case 'confirmBoss':
        return page.locator('#BossConfirm button.button-primary').click();
      case 'cancelBoss':
        return page.locator('#BossConfirm button.button-secondary').click();
      case 'playCard': {
        const fight = run?.phase.kind === 'fight' ? run.phase.fight : null;
        const id = fight?.hand[action.handIndex] ?? '';
        const card = page.locator(`#HandCard${String(action.handIndex + 1)}`);
        await expect(card.locator('.game-card-name')).toHaveText(cardOf(content, id).name);
        return card.click();
      }
      case 'endTurn':
        return page.locator('#EndTurnButton').click();
      case 'pickCard':
        return page.locator(`#RewardCard${String(action.index + 1)}`).click();
      case 'skipReward': {
        const source = run?.phase.kind === 'reward' ? run.phase.reward.source : '';
        const id =
          source === 'chest' || source === 'lockedChest' ? '#TakeButton' : '#SkipRewardButton';
        return page.locator(id).click();
      }
      case 'buyFood':
        return page.locator('#BuyFood button').click();
      case 'rest':
        return page.locator('#Rest button').click();
      case 'takeBounty':
        return page.locator('#TakeBounty button').click();
      case 'buyCard':
        return page.locator(`#ShopCard${String(action.index + 1)}`).click();
      case 'removeCard': {
        const id = run?.deck[action.deckIndex] ?? '';
        if (run?.deck.indexOf(id) !== action.deckIndex)
          throw new Error('removeCard: the deck view removes the first copy of a card');
        await page.locator('#RemoveCard button').click();
        await expect(page.locator('#DeckView')).toBeVisible();
        await this.shot('DeckView-removal');
        return page
          .locator('#DeckView .game-card')
          .filter({ hasText: cardOf(content, id).name })
          .first()
          .click();
      }
      case 'leaveLocation':
        return page
          .locator(phase === 'shrine' ? '#ShrineScreen button.button-primary' : '#LeaveButton')
          .click();
      case 'pickBlessing':
        return page.locator(`#Blessing${String(action.index + 1)}`).click();
      case 'pickChoice':
        return page.locator(`#Choice${String(action.index + 1)}`).click();
      case 'continue':
        return page.locator('#ContinueButton').click();
      case 'nextLevel':
        return page.locator('#NextLevelButton').click();
      case 'retryLevel':
        return page.locator('#RetryButton').click();
      case 'restartLevel':
        throw new Error('restartLevel is not played by this test');
    }
  }
}
