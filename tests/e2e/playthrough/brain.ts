/**
 * The playthrough's decisions: given the game state the build logs with `?debug`, which action to
 * take next. Pure: no browser here, so a plan can be tried on many seeds in memory first.
 *
 * The decisions use the game's own core (`reduce`) to look ahead: in a fight it tries every order
 * of the playable cards for this turn, with the run's real random generator, and keeps the one that
 * leaves the most health against the least enemy health after the enemy's move. That plays far
 * better than a person can, because it sees the draw pile and the rolls. The numbers it reaches are
 * evidence that the screens work, not balance data.
 */
import type { GameAction } from '../../../src/core/reducer';
import { reduce } from '../../../src/core/reducer';
import { cardOf } from '../../../src/core/content';
import { eventChoices } from '../../../src/core/events';
import { canPlay } from '../../../src/core/fight';
import { sameHex, type Hex } from '../../../src/core/hex';
import { foodToEnter } from '../../../src/core/terrain';
import type { GameState, Run } from '../../../src/core/state';
import { villageServices } from '../../../src/core/village';
import { content } from './content';

export type FightPolicy = 'search' | 'passive';

/** What a test wants the player to do. */
export interface Plan {
  /** Per level index: the tiles to walk from the start tile (not included) to the boss tile. */
  readonly paths: Readonly<Record<number, readonly Hex[]>>;
  /** How to play the fight in progress: look ahead, or only End turn (to die on purpose). */
  readonly fight?: (run: Run, memory: Memory) => FightPolicy;
  /** Press "Not yet" on the boss confirm once per level, then plan the boss tile again. */
  readonly cancelBossOnce?: boolean;
  /** In a village, remove one card (the Ration) if it can, once per run. */
  readonly removeCard?: boolean;
  /** Take a card from every reward that offers one, however weak. */
  readonly alwaysTakeCard?: boolean;
  /**
   * Per level index: tiles where a route stops short, so the map shows what the step did (the
   * Chilled badge after ice, the health after lava) before the rest of the path is planned.
   */
  readonly pauseAt?: Readonly<Record<number, readonly Hex[]>>;
  /** Stop on these phases instead of acting (the test handles them). */
  readonly stopOn?: readonly Run['phase']['kind'][];
}

/** What the player remembers between decisions. */
export interface Memory {
  /** Tiles still to add to the route, one click each. */
  pending: Hex[];
  /** Index in the level's path of the last path tile the player stood on, -1 at the start. */
  pathIndex: number;
  /** Fights started in this attempt at the level. */
  fightsThisAttempt: number;
  /** Levels (by index) where the boss confirm was already cancelled once. */
  readonly cancelled: Set<number>;
  removed: boolean;
}

/** A new attempt at a level: the path starts again from the start tile. */
export function resetAttempt(memory: Memory): void {
  memory.pending = [];
  memory.pathIndex = -1;
  memory.fightsThisAttempt = 0;
}

export function newMemory(): Memory {
  return { pending: [], pathIndex: -1, fightsThisAttempt: 0, cancelled: new Set(), removed: false };
}

const runOf = (state: GameState): Run => {
  if (!state.run) throw new Error('no run');
  return state.run;
};

/** The next action, or null when the plan says to stop here (or the run is over). */
export function decide(state: GameState, plan: Plan, memory: Memory): GameAction | null {
  if (!state.run) return { type: 'startRun' };
  const run = state.run;
  const { phase, level } = run;
  if (plan.stopOn?.includes(phase.kind)) return null;
  switch (phase.kind) {
    case 'map':
      if (!level.started) {
        resetAttempt(memory);
        return { type: 'beginLevel' };
      }
      return onMap(run, plan, memory);
    case 'bossConfirm':
      if (plan.cancelBossOnce && !memory.cancelled.has(run.levelIndex)) {
        memory.cancelled.add(run.levelIndex);
        return { type: 'cancelBoss' };
      }
      return { type: 'confirmBoss' };
    case 'fight': {
      const policy = plan.fight?.(run, memory) ?? 'search';
      if (policy === 'passive') return { type: 'endTurn' };
      return bestFightAction(state);
    }
    case 'reward': {
      const { cards, source } = phase.reward;
      if (cards.length === 0) return { type: 'skipReward' };
      const best = bestCard(cards);
      const take =
        plan.alwaysTakeCard === true ||
        source === 'lockedChest' ||
        cardScore(cards[best] ?? '') >= 7;
      return take ? { type: 'pickCard', index: best } : { type: 'skipReward' };
    }
    case 'village':
      return inVillage(run, plan, memory, phase.at);
    case 'shrine':
      return phase.offer.length > 0
        ? { type: 'pickBlessing', index: bestBlessing(phase.offer) }
        : { type: 'leaveLocation' };
    case 'event':
      return { type: 'pickChoice', index: bestChoice(state, phase.event) };
    case 'eventResult':
      return { type: 'continue' };
    case 'levelWon':
      return { type: 'nextLevel' };
    case 'dead':
      return { type: 'retryLevel' };
    case 'runOver':
      return null;
  }
}

/** The level's path; moves `memory.pathIndex` up to the tile the player stands on. */
function pathOf(run: Run, plan: Plan, memory: Memory): readonly Hex[] {
  const path = plan.paths[run.levelIndex];
  if (!path) throw new Error(`the plan has no path for level ${String(run.levelIndex + 1)}`);
  for (let i = memory.pathIndex + 1; i < path.length; i++) {
    const at = path[i];
    if (at && sameHex(at, run.level.playerAt)) {
      memory.pathIndex = i;
      break;
    }
  }
  return path;
}

/** Plans the rest of the level's path one tile at a time, then walks it with Go. */
function onMap(run: Run, plan: Plan, memory: Memory): GameAction {
  const { level } = run;
  const path = pathOf(run, plan, memory);
  const next = memory.pending.shift();
  if (next) return { type: 'planRoute', route: [...level.route, next] };
  if (level.route.length > 0) return { type: 'go' };
  let rest = path.slice(memory.pathIndex + 1);
  if (rest.length === 0) throw new Error('the path is walked but the boss was not reached');
  const pause = rest.findIndex((hex) =>
    plan.pauseAt?.[run.levelIndex]?.some((p) => sameHex(p, hex)),
  );
  if (pause !== -1) rest = rest.slice(0, pause + 1);
  memory.pending = [...rest];
  const first = memory.pending.shift() as Hex;
  return { type: 'planRoute', route: [first] };
}

function inVillage(run: Run, plan: Plan, memory: Memory, at: Hex): GameAction {
  const services = villageServices(content, run, at);
  const { village } = content.numbers;
  // The food the rest of the path costs, the boss step included (a route may stop short of it).
  const rest = pathOf(run, plan, memory).slice(memory.pathIndex + 1);
  const short =
    rest.reduce((food, hex) => food + foodToEnter(run.level.map, hex), 0) > run.level.food;
  const hurt = run.maxHealth - run.health;
  if (services.rest.unavailable === null && hurt >= 10) return { type: 'rest' };
  if (short && services.food.unavailable === null) return { type: 'buyFood' };
  if (services.rest.unavailable === null && hurt > 0) return { type: 'rest' };
  if (plan.removeCard && !memory.removed && services.removal.unavailable === null) {
    const deckIndex = run.deck.indexOf('ration');
    if (deckIndex !== -1) {
      memory.removed = true;
      return { type: 'removeCard', deckIndex };
    }
  }
  const forSale = services.cards.map(({ card }) => card);
  const best = bestCard(forSale);
  const card = services.cards[best];
  if (
    card &&
    card.unavailable === null &&
    cardScore(card.card) >= 7 &&
    run.gold >= village.cardPrice
  ) {
    return { type: 'buyCard', index: best };
  }
  return { type: 'leaveLocation' };
}

/** How good a card is for this player: damage, block and the rest, per energy. */
export function cardScore(id: string): number {
  const card = cardOf(content, id);
  const weight: Partial<Record<string, number>> = {
    dealDamage: 1,
    gainBlock: 0.8,
    applyChill: 2,
    heal: 0.5,
    gainFood: 1,
  };
  const flat: Partial<Record<string, number>> = {
    draw: 3,
    gainEnergy: 4,
    gainStrength: 3,
    applyFreeze: 8,
  };
  let value = 0;
  for (const effect of card.effects) {
    const amount = 'amount' in effect && typeof effect.amount === 'number' ? effect.amount : 1;
    value +=
      (weight[effect.type] ?? 0) * amount +
      (flat[effect.type] ?? 0) * (effect.type === 'gainStrength' ? amount : 1);
  }
  return value / Math.max(card.cost, 0.7);
}

function bestCard(cards: readonly string[]): number {
  let best = 0;
  cards.forEach((id, i) => {
    if (cardScore(id) > cardScore(cards[best] ?? '')) best = i;
  });
  return best;
}

const BLESSING_ORDER = [
  'heart-of-oak',
  'iron-skin',
  'stone-skin',
  'battle-fury',
  'second-wind',
  'spirit-lantern',
  'rime-ward',
  'skeleton-key',
  'travellers-purse',
  'deep-pockets',
];

function bestBlessing(offer: readonly string[]): number {
  const rank = (id: string) => {
    const i = BLESSING_ORDER.indexOf(id);
    return i === -1 ? BLESSING_ORDER.length : i;
  };
  let best = 0;
  offer.forEach((id, i) => {
    if (rank(id) < rank(offer[best] ?? '')) best = i;
  });
  return best;
}

/** What a run is worth to this player, to compare event outcomes. */
function runValue(run: Run): number {
  return (
    run.health * 10 +
    run.maxHealth * 12 +
    run.gold +
    run.level.food * 5 +
    run.keys * 30 +
    run.blessings.length * 80
  );
}

/** The choice whose outcome (known from the run's random generator) is worth the most and doesn't kill. */
function bestChoice(state: GameState, event: string): number {
  const run = runOf(state);
  const choices = eventChoices(content, run, event);
  let best = -1;
  let bestValue = -Infinity;
  choices.forEach(({ unavailable }, index) => {
    if (unavailable) return;
    const after = reduce(content, state, { type: 'pickChoice', index });
    const next = runOf(after);
    if (next.health <= 0) return;
    const phase = next.phase;
    const cards = phase.kind === 'eventResult' ? phase.result.cards.length : 0;
    const value = runValue(next) + (cards > 0 ? 40 : 0);
    if (value > bestValue) {
      bestValue = value;
      best = index;
    }
  });
  if (best === -1) {
    const any = choices.findIndex(({ unavailable }) => !unavailable);
    if (any === -1) throw new Error(`event ${event}: no choice can be picked`);
    return any;
  }
  return best;
}

// Fights

/** Score of the state after this turn's cards and the enemy's move. */
function fightValue(state: GameState): number {
  const run = runOf(state);
  const { phase } = run;
  if (phase.kind === 'dead' || (phase.kind === 'runOver' && !phase.won)) return -1e9;
  if (phase.kind !== 'fight') return 1e6 + run.health * 10 + run.level.food * 5;
  const { enemy } = phase.fight;
  return (
    run.health * 10 -
    enemy.health * 5 -
    enemy.block -
    enemy.strength * 15 +
    enemy.chill * 2 +
    (enemy.frozen ? 10 : 0) +
    run.level.food * 5 +
    run.gold * 0.2
  );
}

function fightKey(state: GameState): string {
  const run = runOf(state);
  const { phase } = run;
  if (phase.kind !== 'fight') return 'done';
  const { fight } = phase;
  return JSON.stringify([
    [...fight.hand].sort(),
    fight.player,
    fight.enemy,
    fight.drawPile,
    [...fight.discard].sort(),
    fight.exhausted.length,
    run.health,
    run.gold,
    run.level.food,
  ]);
}

/**
 * The first action of the best play this turn: every order of the playable cards (the same card
 * id once per position), then End turn, judged after the enemy's move.
 */
export function bestFightAction(state: GameState): GameAction {
  let best: { value: number; first: GameAction } = { value: -Infinity, first: { type: 'endTurn' } };
  const seen = new Set<string>();
  let nodes = 0;
  const visit = (current: GameState, first: GameAction | null) => {
    const run = runOf(current);
    const { phase } = run;
    const consider = (after: GameState, action: GameAction) => {
      const value = fightValue(after);
      if (value > best.value) best = { value, first: first ?? action };
    };
    if (phase.kind !== 'fight') return;
    const key = fightKey(current);
    if (seen.has(key) || nodes > 30_000) return;
    seen.add(key);
    nodes++;
    consider(reduce(content, current, { type: 'endTurn' }), { type: 'endTurn' });
    const tried = new Set<string>();
    phase.fight.hand.forEach((id, handIndex) => {
      if (tried.has(id) || !canPlay(content, phase.fight, handIndex)) return;
      tried.add(id);
      const action: GameAction = { type: 'playCard', handIndex };
      const next = reduce(content, current, action);
      if (next === current) return;
      if (runOf(next).phase.kind !== 'fight') consider(next, action);
      else visit(next, first ?? action);
    });
  };
  visit(state, null);
  return best.first;
}
