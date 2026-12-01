import type { Resources } from './fight';
import { sameHex, type Hex } from './hex';
import type { RngState } from './rng';
import type {
  CardOffers,
  Changes,
  LevelState,
  LevelStats,
  Phase,
  RewardSource,
  Run,
} from './state';

/**
 * A run together with its random generator: what every run action takes and returns. An action
 * that doesn't fit the current phase returns the step it got.
 */
export interface RunStep {
  readonly run: Run;
  readonly rng: RngState;
}

export function withPhase(step: RunStep, phase: Phase): RunStep {
  return { ...step, run: { ...step.run, phase } };
}

export function withLevel(run: Run, level: Partial<LevelState>): Run {
  return { ...run, level: { ...run.level, ...level } };
}

/** The location on this tile is used up: it shows as visited and does nothing (DD 4.3). */
export function resolveAt(run: Run, at: Hex): Run {
  const locations = run.level.locations.map((location) =>
    sameHex(location.at, at) ? { ...location, resolved: true } : location,
  );
  return withLevel(run, { locations });
}

/** Adds to the level's stats: fights won, gold earned, cards taken. */
export function counted(run: Run, add: Partial<LevelStats>): Run {
  const { stats } = run.level;
  return withLevel(run, {
    stats: {
      fights: stats.fights + (add.fights ?? 0),
      gold: stats.gold + (add.gold ?? 0),
      cards: stats.cards + (add.cards ?? 0),
    },
  });
}

/** What a fight can change in the run. Food is the level's. */
export function resourcesOf(run: Run): Resources {
  return { health: run.health, maxHealth: run.maxHealth, gold: run.gold, food: run.level.food };
}

export function withResources(run: Run, { health, maxHealth, gold, food }: Resources): Run {
  return { ...withLevel(run, { food }), health, maxHealth, gold };
}

/** What changed from one run to the next, for a screen to show. */
export function changesBetween(before: Run, after: Run): Changes {
  return {
    gold: after.gold - before.gold,
    keys: after.keys - before.keys,
    health: after.health - before.health,
    maxHealth: after.maxHealth - before.maxHealth,
    food: after.level.food - before.level.food,
    blessings: after.blessings.slice(before.blessings.length),
  };
}

/**
 * The card rewards one after the other, each on the Card reward screen with `changes` on the first,
 * then the map. With no card reward, straight back to the map.
 */
export function offerThenMap(
  step: RunStep,
  offers: CardOffers,
  source: RewardSource,
  changes: Changes,
): RunStep {
  const [cards, ...queued] = offers;
  if (!cards) return withPhase(step, { kind: 'map' });
  return withPhase(step, {
    kind: 'reward',
    reward: { ...changes, source, bounty: 0, cards, queued, then: 'map' },
  });
}
