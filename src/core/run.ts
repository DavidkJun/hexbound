import {
  gainBlessing,
  gainedFrom,
  gainRandomBlessing,
  healed,
  levelStartBlessings,
  unownedBlessings,
} from './blessings';
import type { Content } from './content';
import { startFight, type Battle, type FightState } from './fight';
import { sameHex, type Hex } from './hex';
import { isRoute, locationAt, see, startLevel, stepCost } from './map';
import { fightReward, offerCards, type FightKind } from './rewards';
import { sample } from './rng';
import {
  NO_CHANGES,
  NO_STATS,
  type DeathCause,
  type FightSource,
  type GameState,
  type LevelStart,
  type LevelStats,
  type Location,
  type Reward,
  type Run,
  type Score,
} from './state';
import {
  changesBetween,
  counted,
  offerThenMap,
  resolveAt,
  resourcesOf,
  withLevel,
  withPhase,
  withResources,
  type RunStep,
} from './step';
import { terrainAt } from './terrain';

/**
 * A run across the map, its fights and its rewards, its levels and lives: plan/HexBound_DD.md
 * 4.1–4.5. Each function takes the run with its random generator and returns the next one,
 * unchanged if the action doesn't fit the current phase. The village is in village.ts, events in
 * events.ts, blessings in blessings.ts.
 */
export type { RunStep } from './step';
export { resourcesOf } from './step';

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

/**
 * Level intro → Start: the player sees the map, and the `levelStart` blessings apply, on every
 * attempt. A card reward they offer comes first.
 */
export function beginLevel(content: Content, step: RunStep): RunStep {
  const { run } = step;
  if (run.phase.kind !== 'map' || run.level.started) return step;
  const started = { ...step, run: withLevel(run, { started: true }) };
  const blessed = levelStartBlessings(content, gainedFrom(started));
  return offerThenMap(blessed, blessed.offers, 'blessing', changesBetween(run, blessed.run));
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
  return { ...step, run: withLevel(run, { route }) };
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
  return withPhase({ ...step, run: withLevel(step.run, { route: [] }) }, { kind: 'map' });
}

/**
 * One step: food for it, health for the food it can't pay for, then lava. Ice gives Chilled for
 * the next fight. Hunger is applied first, and the death is whichever brings health to 0 (DD 4.1).
 */
function walkOnto(content: Content, step: RunStep, at: Hex): RunStep {
  const { run } = step;
  const { level } = run;
  const cost = stepCost(content, level.map, level.food, at);
  const fed = Math.max(0, run.health - cost.hunger);
  const health = Math.max(0, fed - cost.lava);
  const walked: Run = {
    ...run,
    health,
    level: see({
      ...level,
      food: level.food - cost.food,
      playerAt: at,
      route: level.route.slice(1),
      visited: level.visited.some((hex) => sameHex(hex, at))
        ? level.visited
        : [...level.visited, at],
      modifiers:
        terrainAt(level.map, at) === 'ice'
          ? { ...level.modifiers, chilled: true }
          : level.modifiers,
    }),
  };
  const next = { ...step, run: walked };
  if (fed === 0) return die(content, next, { kind: 'starved' });
  if (health === 0) return die(content, next, { kind: 'lava' });
  return next;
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
        ? openEvent(step, location.at, location.detail.event)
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
      ...withLevel(counted(run, { gold: detail.gold }), { food: run.level.food + food }),
      gold: run.gold + detail.gold,
      health: run.health + health,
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
    queued: [],
    then: 'map',
  };
  return { run: { ...opened, phase: { kind: 'reward', reward } }, rng: cards.rng };
}

/**
 * Needs a key; without one it does nothing and stays locked, so the player can come back. Opened,
 * it gives a card reward of rares and a random blessing the player doesn't own yet.
 */
function openLockedChest(content: Content, step: RunStep, location: Location): RunStep {
  const { run } = step;
  if (run.keys === 0) return step;
  const opened = resolveAt({ ...run, keys: run.keys - 1 }, location.at);
  const rares = offerCards(content, 'lockedChest', step.rng);
  const blessed = gainRandomBlessing(content, {
    run: opened,
    rng: rares.rng,
    offers: [rares.value],
  });
  const [cards = [], ...queued] = blessed.offers;
  const reward: Reward = {
    ...changesBetween(run, blessed.run),
    source: 'lockedChest',
    bounty: 0,
    cards,
    queued,
    then: 'map',
  };
  return withPhase(blessed, { kind: 'reward', reward });
}

// Fights

/**
 * The fight with the map's modifiers and the player's blessings. The modifiers are used up, and a
 * bounty fails when the boss fight starts (DD 4.4, 4.5).
 */
function beginFight(
  content: Content,
  step: RunStep,
  kind: FightKind,
  enemy: string,
  at: Hex,
): RunStep {
  const { run } = step;
  const { modifiers, bounty } = run.level;
  // The first monster fight of a new run, on level 1, is the tutorial (DD 4.8).
  const first = kind === 'monster' && run.levelIndex === 0 && !run.tutorialDone;
  const tutorial = first ? content.catalogue.tutorial : undefined;
  const battle = startFight(content, {
    enemy: tutorial?.enemy ?? enemy,
    deck: run.deck,
    resources: resourcesOf(run),
    rng: step.rng,
    scriptedDraws: tutorial?.drawOrder ?? [],
    chilled: modifiers.chilled,
    rested: modifiers.rested,
    blessings: run.blessings,
  });
  const started: Run = {
    ...withLevel(withResources(run, battle.resources), {
      modifiers: { chilled: false, rested: false },
      bounty: kind === 'boss' ? null : bounty,
    }),
    tutorialDone: run.tutorialDone || kind === 'monster',
  };
  return settle(content, { run: started, rng: battle.rng }, { kind, at }, battle.fight);
}

/** Runs a fight action and moves on when the fight ends: a reward, or death. */
export function inFight(content: Content, step: RunStep, act: (battle: Battle) => Battle): RunStep {
  const { run } = step;
  const { phase } = run;
  if (phase.kind !== 'fight') return step;

  const battle = act({ fight: phase.fight, resources: resourcesOf(run), rng: step.rng });
  if (battle.fight === phase.fight) return step;
  const next: RunStep = { run: withResources(run, battle.resources), rng: battle.rng };
  return settle(content, next, phase.source, battle.fight);
}

function settle(content: Content, step: RunStep, source: FightSource, fight: FightState): RunStep {
  switch (fight.outcome) {
    case 'ongoing':
      return withPhase(step, { kind: 'fight', fight, source });
    case 'lost':
      return die(content, step, { kind: 'fight', enemy: fight.enemy.id });
    case 'won':
      return winFight(content, step, source);
  }
}

/**
 * Gold, keys, a bounty and the boss heal now; the card reward next. Winning the boss ends the
 * level, and the last level's boss wins the run instead of a reward (DD 4.1, 4.5).
 */
function winFight(content: Content, step: RunStep, source: FightSource): RunStep {
  const won = counted(resolveAt(step.run, source.at), { fights: 1 });
  if (source.kind === 'boss' && isLastLevel(content, won)) {
    return endRun(content, { ...step, run: won }, null);
  }

  const rolled = fightReward(content, source.kind, won.maxHealth, step.rng);
  const { keys, heal, cards } = rolled.value;
  const { bounty: marked } = won.level;
  const bounty = marked && sameHex(marked, source.at) ? content.numbers.bountyGold : 0;
  const gold = rolled.value.gold + bounty;
  const health = Math.min(won.maxHealth, won.health + heal);
  const reward: Reward = {
    ...NO_CHANGES,
    source: source.kind,
    bounty,
    gold,
    keys,
    health: health - won.health,
    cards,
    queued: [],
    then: source.kind === 'boss' ? 'levelWon' : 'map',
  };
  const paid: Run = {
    ...withLevel(counted(won, { gold }), { bounty: bounty > 0 ? null : marked }),
    gold: won.gold + gold,
    keys: won.keys + keys,
    health,
  };
  return { run: { ...paid, phase: { kind: 'reward', reward } }, rng: rolled.rng };
}

// Rewards

/** Takes one of the offered cards into the deck. */
export function pickCard(step: RunStep, index: number): RunStep {
  const { phase } = step.run;
  if (phase.kind !== 'reward') return step;
  const card = phase.reward.cards[index];
  if (card === undefined) return step;
  const taken = counted({ ...step.run, deck: [...step.run.deck, card] }, { cards: 1 });
  return leaveReward({ ...step, run: taken }, phase.reward);
}

/** Skips the card reward, or moves on from a reward with no card to pick. */
export function skipReward(step: RunStep): RunStep {
  const { phase } = step.run;
  return phase.kind === 'reward' ? leaveReward(step, phase.reward) : step;
}

/** The next queued card reward, or where the reward leads. */
function leaveReward(step: RunStep, reward: Reward): RunStep {
  const [cards, ...queued] = reward.queued;
  if (cards) {
    const next: Reward = { ...reward, ...NO_CHANGES, bounty: 0, cards, queued };
    return withPhase(step, { kind: 'reward', reward: next });
  }
  return withPhase(
    step,
    reward.then === 'levelWon'
      ? { kind: 'levelWon', stats: step.run.level.stats }
      : { kind: 'map' },
  );
}

// Shrines and events

/** Shrine: 3 different blessings the player doesn't own; with none left, it heals instead. */
function enterShrine(content: Content, step: RunStep, location: Location): RunStep {
  const { run } = step;
  const { shrine } = content.numbers;
  const left = unownedBlessings(content, run);
  if (left.length > 0) {
    const offer = sample(step.rng, left, shrine.choices);
    return {
      run: { ...run, phase: { kind: 'shrine', at: location.at, offer: offer.value, heal: 0 } },
      rng: offer.rng,
    };
  }
  const healedRun = resolveAt(healed(run, shrine.healWhenEmpty), location.at);
  const heal = healedRun.health - run.health;
  return withPhase(
    { ...step, run: healedRun },
    { kind: 'shrine', at: location.at, offer: [], heal },
  );
}

/** Shrine: takes one of the offered blessings. Its `onPickup` effects happen at once. */
export function pickBlessing(content: Content, step: RunStep, index: number): RunStep {
  const { run } = step;
  const { phase } = run;
  if (phase.kind !== 'shrine') return step;
  const blessing = phase.offer[index];
  if (blessing === undefined) return step;
  const resolved = { ...step, run: resolveAt(run, phase.at) };
  const blessed = gainBlessing(content, gainedFrom(resolved), blessing);
  return offerThenMap(blessed, blessed.offers, 'blessing', changesBetween(run, blessed.run));
}

/** A mystery shows its event. Opened, it has come up this run, so no mystery deals it again. */
function openEvent(step: RunStep, at: Hex, event: string): RunStep {
  const { run } = step;
  const seenEvents = run.seenEvents.includes(event) ? run.seenEvents : [...run.seenEvents, event];
  return withPhase({ ...step, run: { ...run, seenEvents } }, { kind: 'event', at, event });
}

/** Leaves a village, or a shrine that had nothing left to offer, back to the map. */
export function leaveLocation(step: RunStep): RunStep {
  const { phase } = step.run;
  switch (phase.kind) {
    case 'village':
      return withPhase(step, { kind: 'map' });
    case 'shrine':
      return phase.offer.length === 0 ? withPhase(step, { kind: 'map' }) : step;
    case 'map':
    case 'bossConfirm':
    case 'fight':
    case 'reward':
    case 'event':
    case 'eventResult':
    case 'levelWon':
    case 'dead':
    case 'runOver':
      return step;
  }
}

// Levels, lives and the end of a run

/**
 * Level complete → the next level's intro. Health, max health, gold, keys, the deck, blessings and
 * the events seen carry over; food is reset to the map's, and the slots are dealt (DD 4.2, 4.3).
 */
export function nextLevel(content: Content, step: RunStep): RunStep {
  const { run } = step;
  if (run.phase.kind !== 'levelWon') return step;
  const levelIndex = run.levelIndex + 1;
  const map = content.catalogue.levels[levelIndex];
  if (!map) return step;
  const level = startLevel(content, map, step.rng, run.seenEvents);
  const next: Run = {
    ...run,
    levelIndex,
    levelStart: snapshot(run),
    stats: addStats(run.stats, run.level.stats),
    level: level.value,
    phase: { kind: 'map' },
  };
  return { run: next, rng: level.rng };
}

/** Death: spend a life and play the level again from its start. */
export function retryLevel(content: Content, step: RunStep): RunStep {
  return step.run.phase.kind === 'dead' ? replayLevel(content, step) : step;
}

/** Pause menu → Restart level: works like a death, so it costs a life (DD 4.1). */
export function restartLevel(content: Content, step: RunStep): RunStep {
  const { kind } = step.run.phase;
  return kind === 'levelWon' || kind === 'runOver' ? step : replayLevel(content, step);
}

/**
 * The run as it was when the level started, one life less, and the slots dealt again by the run's
 * random generator, which keeps going. Modifiers and a bounty from the lost attempt are gone.
 */
function replayLevel(content: Content, step: RunStep): RunStep {
  const { run } = step;
  if (run.lives === 0) return step;
  const level = startLevel(content, run.level.map, step.rng, run.levelStart.seenEvents);
  const next: Run = {
    ...run,
    ...run.levelStart,
    lives: run.lives - 1,
    level: level.value,
    phase: { kind: 'map' },
  };
  return { run: next, rng: level.rng };
}

/** Health reached 0: with a life left, the Death screen offers a retry; without, the run is over. */
export function die(content: Content, step: RunStep, cause: DeathCause): RunStep {
  const dead = { ...step, run: { ...step.run, health: 0 } };
  return dead.run.lives > 0
    ? withPhase(dead, { kind: 'dead', cause })
    : endRun(content, dead, cause);
}

/** Run over, won or lost, with the score. The last level counts as cleared only when won. */
function endRun(content: Content, step: RunStep, cause: DeathCause | null): RunStep {
  const { run } = step;
  const won = cause === null;
  const ended: Run = { ...run, stats: addStats(run.stats, run.level.stats) };
  const score = scoreOf(content, ended, run.levelIndex + (won ? 1 : 0));
  return withPhase({ ...step, run: ended }, { kind: 'runOver', won, score, cause });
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

function isLastLevel({ catalogue }: Content, run: Run): boolean {
  return run.levelIndex >= catalogue.levels.length - 1;
}

/** What a retry of the level restores. */
function snapshot(run: Run): LevelStart {
  const { health, maxHealth, gold, keys, deck, blessings, seenEvents } = run;
  return { health, maxHealth, gold, keys, deck, blessings, seenEvents };
}

function addStats(a: LevelStats, b: LevelStats): LevelStats {
  return { fights: a.fights + b.fights, gold: a.gold + b.gold, cards: a.cards + b.cards };
}
