import type { LevelMap, LocationType } from '../data/schema';
import type { Content } from './content';
import { areNeighbours, distance, isInGrid, neighbours, sameHex, type Hex } from './hex';
import { offerCards } from './rewards';
import { pick, rollInt, type RngState, type Rolled } from './rng';
import {
  NO_STATS,
  type ChestBonus,
  type LevelState,
  type Location,
  type LocationDetail,
} from './state';
import { foodToEnter, terrainAt } from './terrain';

/** The map side of a level: plan/HexBound_DD.md 4.2 and 4.3. Pure functions, like the fight. */

/** Details are shown for every tile within this many steps of the player (DD 4.3 → Visibility). */
const SIGHT = 2;

const CHEST_BONUSES: readonly ChestBonus[] = ['cards', 'food', 'health'];

/**
 * A new attempt at a level: full food, on the start tile, and a fresh deal. `seenEvents` are the
 * events opened earlier in the run, which a mystery doesn't deal again.
 */
export function startLevel(
  content: Content,
  map: LevelMap,
  rng: RngState,
  seenEvents: readonly string[] = [],
): Rolled<LevelState> {
  const dealt = dealLocations(content, map, rng, seenEvents);
  const level: LevelState = {
    map,
    started: false,
    food: map.startFood,
    playerAt: map.start,
    route: [],
    visited: [map.start],
    locations: dealt.value,
    bounty: null,
    modifiers: { chilled: false, rested: false },
    stats: NO_STATS,
  };
  return { value: see(level), rng: dealt.rng };
}

/**
 * Each slot gets one type from its `allow` list, all equally likely, and every location its
 * details at the same time: which enemy, what a chest holds, what a village sells, which event.
 * Enemies repeat only once every enemy of their kind is dealt (DD 4.3 → Which enemy); events never
 * repeat in a run, so a mystery with no event left holds nothing.
 */
export function dealLocations(
  content: Content,
  map: LevelMap,
  rng: RngState,
  seenEvents: readonly string[] = [],
): Rolled<Location[]> {
  let state = rng;
  const roll = <T>(rolled: Rolled<T>): T => {
    state = rolled.rng;
    return rolled.value;
  };

  const placed = [
    ...map.fixed,
    ...map.slots.map(({ at, allow }) => ({ at, type: roll(pick(state, allow)) })),
  ];
  const dealt: string[] = [...seenEvents];
  const locations = placed.map(({ at, type }): Location => {
    const detail = roll(dealDetail(content, map, type, dealt, state));
    if (detail.kind === 'enemy') dealt.push(detail.enemy);
    if (detail.kind === 'event') dealt.push(detail.event);
    return { at, type, detail, resolved: false, seen: false };
  });
  return { value: locations, rng: state };
}

function dealDetail(
  content: Content,
  map: LevelMap,
  type: LocationType,
  /** Enemy and event ids already dealt or seen. */
  dealt: readonly string[],
  rng: RngState,
): Rolled<LocationDetail> {
  const { enemies, events } = content.catalogue;
  switch (type) {
    case 'monster':
    case 'elite': {
      const kind = type === 'monster' ? 'normal' : 'elite';
      const pool = [...enemies.values()]
        .filter((enemy) => enemy.kind === kind && enemy.land === map.land)
        .map(({ id }) => id);
      // The data check makes sure a level that deals these has one; without enemy files, nothing.
      if (pool.length === 0) return { value: { kind: 'none' }, rng };
      const notDealt = pool.filter((id) => !dealt.includes(id));
      const enemy = pick(rng, notDealt.length > 0 ? notDealt : pool);
      return { value: { kind: 'enemy', enemy: enemy.value }, rng: enemy.rng };
    }
    case 'chest': {
      const { gold } = content.numbers.chest;
      const coins = rollInt(rng, gold.min, gold.max);
      const bonus = pick(coins.rng, CHEST_BONUSES);
      return { value: { kind: 'chest', gold: coins.value, bonus: bonus.value }, rng: bonus.rng };
    }
    case 'village': {
      const cards = offerCards(content, 'village', rng);
      return {
        value: {
          kind: 'village',
          cards: cards.value,
          used: { rest: false, card: false, removal: false },
        },
        rng: cards.rng,
      };
    }
    case 'mystery': {
      const left = [...events.keys()].filter((id) => !dealt.includes(id));
      if (left.length === 0) return { value: { kind: 'none' }, rng };
      const event = pick(rng, left);
      return { value: { kind: 'event', event: event.value }, rng: event.rng };
    }
    // A shrine picks its blessings when the player enters, from the ones not owned by then.
    case 'locked-chest':
    case 'shrine':
      return { value: { kind: 'none' }, rng };
  }
}

/** Marks every location within sight of the player as seen. Seen stays seen. */
export function see(level: LevelState): LevelState {
  return {
    ...level,
    locations: level.locations.map((location) =>
      location.seen || distance(location.at, level.playerAt) > SIGHT
        ? location
        : { ...location, seen: true },
    ),
  };
}

/** A route is a chain of neighbouring tiles inside the grid, starting next to the player. */
export function isRoute(from: Hex, route: readonly Hex[]): boolean {
  return route.every((hex, i) => isInGrid(hex) && areNeighbours(route[i - 1] ?? from, hex));
}

export interface StepCost {
  readonly at: Hex;
  readonly food: number;
  /** Health paid for the food the step can't pay for (DD 4.2 → Out of food). */
  readonly hunger: number;
  /** Damage from entering a lava tile; block doesn't count on the map (DD 4.4). */
  readonly lava: number;
  /** All the health the step costs: hunger, then lava. */
  readonly health: number;
}

/**
 * What walking the planned route would cost, step by step, before the player presses Go. Moving is
 * never blocked: each food a step can't pay for costs health instead (DD 4.2 → Out of food), and
 * lava burns on every lava tile entered.
 */
export function routeCost(
  content: Content,
  level: LevelState,
): { readonly steps: readonly StepCost[]; readonly food: number; readonly health: number } {
  let food = level.food;
  const steps = level.route.map((at): StepCost => {
    const cost = stepCost(content, level.map, food, at);
    food -= cost.food;
    return cost;
  });
  return {
    steps,
    food: steps.reduce((sum, step) => sum + step.food, 0),
    health: steps.reduce((sum, step) => sum + step.health, 0),
  };
}

/** One step: the food paid, the health for the food missing, and lava. */
export function stepCost(content: Content, map: LevelMap, food: number, at: Hex): StepCost {
  const { numbers } = content;
  const cost = foodToEnter(map, at);
  const paid = Math.min(food, cost);
  const hunger = (cost - paid) * numbers.food.healthPerMissingFood;
  const lava = terrainAt(map, at) === 'lava' ? numbers.hazards.lavaDamage : 0;
  return { at, food: paid, hunger, lava, health: hunger + lava };
}

/** A shortest chain of steps from one tile to another, not counting the first; by steps, not food. */
export function pathTo(from: Hex, to: Hex): Hex[] {
  const key = ([col, row]: Hex) => `${String(col)},${String(row)}`;
  const previous = new Map<string, Hex>([[key(from), from]]);
  const queue: Hex[] = [from];
  for (let hex = queue.shift(); hex && !sameHex(hex, to); hex = queue.shift()) {
    for (const next of neighbours(hex)) {
      if (!isInGrid(next) || previous.has(key(next))) continue;
      previous.set(key(next), hex);
      queue.push(next);
    }
  }
  if (!previous.has(key(to))) return [];
  const steps: Hex[] = [];
  for (let hex = to; !sameHex(hex, from); hex = previous.get(key(hex)) ?? from) steps.unshift(hex);
  return steps;
}

/** The location on a tile, if any. The boss tile isn't one: it's `map.boss`. */
export function locationAt(level: LevelState, at: Hex): Location | undefined {
  return level.locations.find((location) => sameHex(location.at, at));
}
