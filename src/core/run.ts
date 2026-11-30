import type { Content } from './content';
import { startFight, type Battle, type Resources } from './fight';
import { sameHex, type Hex } from './hex';
import { isRoute, locationAt, see, startLevel, stepCost } from './map';
import { fightReward, offerCards, type FightKind } from './rewards';
import { sample, type RngState } from './rng';
import {
  NO_CHANGES,
  NO_STATS,
  type DeathCause,
  type FightSource,
  type GameState,
  type LevelStart,
  type LevelStats,
  type Location,
  type Phase,
  type Reward,
  type Run,
  type Score,
} from './state';

/**
 * A run across the map, its fights and its rewards: plan/HexBound_DD.md 4.1–4.5. Each function
 * takes the run with its random generator and returns the next one, unchanged if the action
 * doesn't fit the current phase.
 */
export interface RunStep {
  readonly run: Run;
  readonly rng: RngState;
}

/** A new run on the first level, with the starter deck and the starting numbers of DD 4.9. */
export function startRun(content: Content, state: GameState): GameState {
  const map = content.catalogue.levels[0];
  if (!map) return state;
  const { run: start } = content.numbers;
  const level = startLevel(content, map, state.rng);
  const kept: LevelStart = {
    health: start.health,
    maxHealth: start.maxHealth,
    gold: start.gold,
    keys: 0,
    deck: starterDeck(content),
    blessings: [],
    seenEvents: [],
  };
  return {
    ...state,
    rng: level.rng,
    run: {
      ...kept,
      lives: start.lives,
      levelIndex: 0,
      tutorialDone: false,
      levelStart: kept,
      stats: NO_STATS,
      level: level.value,
      phase: { kind: 'map' },
    },
  };
}

/** Level intro → Start: the player sees the map. */
export function beginLevel(step: RunStep): RunStep {
  const { run } = step;
  if (run.phase.kind !== 'map' || run.level.started) return step;
  return { ...step, run: { ...run, level: { ...run.level, started: true } } };
}

/** Every starter card, as many times as its `copies`. */
export function starterDeck({ catalogue }: Content): string[] {
  return [...catalogue.cards.values()].flatMap(({ id, copies }) =>
    Array<string>(copies ?? 0).fill(id),
  );
}

// The map

/** Replaces the planned route. An empty route clears it; a route that isn't a chain is ignored. */
export function planRoute(step: RunStep, route: readonly Hex[]): RunStep {
  const { run } = step;
  if (run.phase.kind !== 'map' || !isRoute(run.level.playerAt, route)) return step;
  return { ...step, run: { ...run, level: { ...run.level, route } } };
}

/**
 * Walks the planned route. The walk stops on entering an unresolved location, which resolves it;
 * the rest of the route is kept. Stepping onto the boss asks first.
 */
export function go(content: Content, step: RunStep): RunStep {
  if (step.run.phase.kind !== 'map') return step;
  let current = step;
  for (const next of step.run.level.route) {
    if (sameHex(next, current.run.level.map.boss.at)) {
      return withPhase(current, { kind: 'bossConfirm' });
    }
    current = walkOnto(content, current, next);
    if (current.run.phase.kind !== 'map') return current;
    const location = locationAt(current.run.level, next);
    if (location && !location.resolved) return enter(content, current, location);
  }
  return current;
}

/** "Fight the boss now?" Yes: the step onto the boss tile, then the fight. */
export function confirmBoss(content: Content, step: RunStep): RunStep {
  if (step.run.phase.kind !== 'bossConfirm') return step;
  const { boss } = step.run.level.map;
  const walked = walkOnto(content, withPhase(step, { kind: 'map' }), boss.at);
  if (walked.run.phase.kind !== 'map') return walked;
  return beginFight(content, walked, 'boss', boss.enemy, boss.at);
}

/** No: the player stays where they are, and the planned route is cleared. */
export function cancelBoss(step: RunStep): RunStep {
  if (step.run.phase.kind !== 'bossConfirm') return step;
  const { run } = step;
  return { ...step, run: { ...run, level: { ...run.level, route: [] }, phase: { kind: 'map' } } };
}

/** One step: food for it, health for the food it can't pay for, and what the player now sees. */
function walkOnto(content: Content, step: RunStep, at: Hex): RunStep {
  const { run } = step;
  const { level } = run;
  const cost = stepCost(content, level.map, level.food, at);
  const health = Math.max(0, run.health - cost.health);
  const walked: Run = {
    ...run,
    health,
    level: see({
      ...level,
      food: level.food - cost.food,
      playerAt: at,
      route: level.route.slice(1),
    }),
  };
  const next = { ...step, run: walked };
  return health === 0 ? die(content, next, { kind: 'starved' }) : next;
}

/** Entering a location always resolves it (DD 4.3, 4.5). */
function enter(content: Content, step: RunStep, location: Location): RunStep {
  switch (location.type) {
    case 'monster':
    case 'elite':
      return location.detail.kind === 'enemy'
        ? beginFight(content, step, location.type, location.detail.enemy, location.at)
        : step;
    case 'chest':
      return openChest(content, step, location);
    case 'locked-chest':
      return openLockedChest(content, step, location);
    case 'village':
      return withPhase(step, { kind: 'village', at: location.at });
    case 'shrine':
      return enterShrine(content, step, location);
    case 'mystery':
      return location.detail.kind === 'event'
        ? withPhase(step, { kind: 'event', at: location.at, event: location.detail.event })
        : { ...step, run: resolveAt(step.run, location.at) };
  }
}

/** 10–20 gold, plus a card reward of commons, 3 food or 10 health. */
function openChest(content: Content, step: RunStep, location: Location): RunStep {
  const { detail } = location;
  if (detail.kind !== 'chest') return step;
  const { run } = step;
  const { chest } = content.numbers;
  const cards =
    detail.bonus === 'cards'
      ? offerCards(content, 'chest', step.rng)
      : { value: [], rng: step.rng };
  const food = detail.bonus === 'food' ? chest.food : 0;
  const health = detail.bonus === 'health' ? Math.min(chest.health, run.maxHealth - run.health) : 0;

  const opened: Run = resolveAt(
    {
      ...counted(run, { gold: detail.gold }),
      gold: run.gold + detail.gold,
      health: run.health + health,
      level: { ...run.level, food: run.level.food + food },
    },
    location.at,
  );
  const reward: Reward = {
    ...NO_CHANGES,
    source: 'chest',
    bounty: 0,
    gold: detail.gold,
    health,
    food,
    cards: cards.value,
    then: 'map',
  };
  return { run: { ...opened, phase: { kind: 'reward', reward } }, rng: cards.rng };
}

/** Needs a key; without one it does nothing and stays locked, so the player can come back. */
function openLockedChest(content: Content, step: RunStep, location: Location): RunStep {
  const { run } = step;
  if (run.keys === 0) return step;
  // TODO(stage-2): a random blessing the player doesn't own yet, with the shrines.
  const cards = offerCards(content, 'lockedChest', step.rng);
  const reward: Reward = {
    ...NO_CHANGES,
    source: 'lockedChest',
    bounty: 0,
    keys: -1,
    cards: cards.value,
    then: 'map',
  };
  const opened = resolveAt({ ...run, keys: run.keys - 1 }, location.at);
  return { run: { ...opened, phase: { kind: 'reward', reward } }, rng: cards.rng };
}

// Fights

function beginFight(
  content: Content,
  step: RunStep,
  kind: FightKind,
  enemy: string,
  at: Hex,
): RunStep {
  const { run } = step;
  // The first monster fight of a new run, on level 1, is the tutorial (DD 4.8).
  const first = kind === 'monster' && run.levelIndex === 0 && !run.tutorialDone;
  const tutorial = first ? content.catalogue.tutorial : undefined;
  // TODO(stage-2): Chilled from crossing ice and Rested from a village rest, with the hazards.
  const battle = startFight(content, {
    enemy: tutorial?.enemy ?? enemy,
    deck: run.deck,
    resources: resourcesOf(run),
    rng: step.rng,
    scriptedDraws: tutorial?.drawOrder ?? [],
  });
  const started: Run = {
    ...withResources(run, battle.resources),
    tutorialDone: run.tutorialDone || kind === 'monster',
    phase: { kind: 'fight', fight: battle.fight, source: { kind, at } },
  };
  return { run: started, rng: battle.rng };
}

/** Runs a fight action and moves on when the fight ends: a reward, or death. */
export function inFight(content: Content, step: RunStep, act: (battle: Battle) => Battle): RunStep {
  const { run } = step;
  const { phase } = run;
  if (phase.kind !== 'fight') return step;

  const battle = act({ fight: phase.fight, resources: resourcesOf(run), rng: step.rng });
  if (battle.fight === phase.fight) return step;
  const next: RunStep = { run: withResources(run, battle.resources), rng: battle.rng };
  switch (battle.fight.outcome) {
    case 'ongoing':
      return withPhase(next, { ...phase, fight: battle.fight });
    case 'lost':
      return die(content, next, { kind: 'fight', enemy: battle.fight.enemy.id });
    case 'won':
      return winFight(content, next, phase.source);
  }
}

/** Gold, keys and the boss heal now; the card reward next. Winning the boss ends the level. */
function winFight(content: Content, step: RunStep, source: FightSource): RunStep {
  const rolled = fightReward(content, source.kind, step.run.maxHealth, step.rng);
  const { gold, keys, heal, cards } = rolled.value;
  const run = resolveAt(step.run, source.at);
  const health = Math.min(run.maxHealth, run.health + heal);
  const reward: Reward = {
    ...NO_CHANGES,
    source: source.kind,
    bounty: 0,
    gold,
    keys,
    health: health - run.health,
    cards,
    then: source.kind === 'boss' ? 'levelWon' : 'map',
  };
  return {
    run: {
      ...counted(run, { fights: 1, gold }),
      gold: run.gold + gold,
      keys: run.keys + keys,
      health,
      phase: { kind: 'reward', reward },
    },
    rng: rolled.rng,
  };
}

// Rewards

/** Takes one of the offered cards into the deck. */
export function pickCard(step: RunStep, index: number): RunStep {
  const { phase } = step.run;
  if (phase.kind !== 'reward') return step;
  const card = phase.reward.cards[index];
  if (card === undefined) return step;
  const taken = counted({ ...step.run, deck: [...step.run.deck, card] }, { cards: 1 });
  return leave({ ...step, run: taken }, phase.reward);
}

/** Skips the card reward, or moves on from a reward with no card to pick. */
export function skipReward(step: RunStep): RunStep {
  const { phase } = step.run;
  return phase.kind === 'reward' ? leave(step, phase.reward) : step;
}

function leave(step: RunStep, reward: Reward): RunStep {
  // TODO(P2, #53): the level 3 boss wins the run instead of a reward.
  return withPhase(
    step,
    reward.then === 'levelWon'
      ? { kind: 'levelWon', stats: step.run.level.stats }
      : { kind: 'map' },
  );
}

// Villages, shrines and events

/** Shrine: 3 different blessings the player doesn't own; with none left, it heals instead. */
function enterShrine(content: Content, step: RunStep, location: Location): RunStep {
  const { run } = step;
  const { shrine } = content.numbers;
  const left = [...content.catalogue.blessings.keys()].filter((id) => !run.blessings.includes(id));
  if (left.length > 0) {
    const offer = sample(step.rng, left, shrine.choices);
    return {
      run: { ...run, phase: { kind: 'shrine', at: location.at, offer: offer.value, heal: 0 } },
      rng: offer.rng,
    };
  }
  const heal = Math.min(shrine.healWhenEmpty, run.maxHealth - run.health);
  const healed = resolveAt({ ...run, health: run.health + heal }, location.at);
  return withPhase({ ...step, run: healed }, { kind: 'shrine', at: location.at, offer: [], heal });
}

/** Shrine: takes one of the offered blessings. */
export function pickBlessing(step: RunStep, index: number): RunStep {
  const { run } = step;
  const { phase } = run;
  if (phase.kind !== 'shrine') return step;
  const blessing = phase.offer[index];
  if (blessing === undefined) return step;
  // TODO(P2, #53): the blessing's onPickup effects.
  const blessed = resolveAt({ ...run, blessings: [...run.blessings, blessing] }, phase.at);
  return withPhase({ ...step, run: blessed }, { kind: 'map' });
}

/**
 * Leaves a village, or a shrine that had nothing left to offer, back to the map.
 * TODO(P2, #53): until events are played, a mystery event can be left too, so a run never sticks.
 */
export function leaveLocation(step: RunStep): RunStep {
  const { run } = step;
  const { phase } = run;
  switch (phase.kind) {
    case 'village':
      return withPhase(step, { kind: 'map' });
    case 'shrine':
      return phase.offer.length === 0 ? withPhase(step, { kind: 'map' }) : step;
    case 'event':
      return withPhase({ ...step, run: resolveAt(run, phase.at) }, { kind: 'map' });
    case 'map':
    case 'bossConfirm':
    case 'fight':
    case 'reward':
    case 'eventResult':
    case 'levelWon':
    case 'dead':
    case 'runOver':
      return step;
  }
}

// Death and the end of a run

/** Health reached 0: with a life left, the Death screen offers a retry; without, the run is over. */
function die(content: Content, step: RunStep, cause: DeathCause): RunStep {
  const { run } = step;
  const dead = { ...run, health: 0 };
  return withPhase(
    { ...step, run: dead },
    run.lives > 0
      ? { kind: 'dead', cause }
      : { kind: 'runOver', won: false, score: scoreOf(content, dead, run.levelIndex), cause },
  );
}

/** 1000 per level cleared + 10 per health left + 1 per gold left + 300 per life left (DD 4.1). */
export function scoreOf({ numbers }: Content, run: Run, levelsCleared: number): Score {
  const { score } = numbers;
  const parts = {
    levels: levelsCleared * score.perLevelCleared,
    health: run.health * score.perHealth,
    gold: run.gold * score.perGold,
    lives: run.lives * score.perLifeLeft,
  };
  return { ...parts, total: parts.levels + parts.health + parts.gold + parts.lives };
}

// Helpers

/** What a fight can change in the run. Food is the level's. */
export function resourcesOf(run: Run): Resources {
  return { health: run.health, maxHealth: run.maxHealth, gold: run.gold, food: run.level.food };
}

function withResources(run: Run, { health, maxHealth, gold, food }: Resources): Run {
  return { ...run, health, maxHealth, gold, level: { ...run.level, food } };
}

function withPhase(step: RunStep, phase: Phase): RunStep {
  return { ...step, run: { ...step.run, phase } };
}

/** Adds to the level's stats: fights won, gold earned, cards taken. */
function counted(run: Run, add: Partial<LevelStats>): Run {
  const { stats } = run.level;
  const next: LevelStats = {
    fights: stats.fights + (add.fights ?? 0),
    gold: stats.gold + (add.gold ?? 0),
    cards: stats.cards + (add.cards ?? 0),
  };
  return { ...run, level: { ...run.level, stats: next } };
}

function resolveAt(run: Run, at: Hex): Run {
  const locations = run.level.locations.map((location) =>
    sameHex(location.at, at) ? { ...location, resolved: true } : location,
  );
  return { ...run, level: { ...run.level, locations } };
}
