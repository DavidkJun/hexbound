import type { Content } from './content';
import { eventChoices, type EventChoice } from './events';
import { canPlay } from './fight';
import { hexKey, isInGrid, neighbours, sameHex, type Hex } from './hex';
import { pathTo } from './map';
import { reduce, type GameAction } from './reducer';
import { createGame, type GameState, type Phase, type Run } from './state';
import { testContent, testMap } from './test-content';
import { villageServices } from './village';

/** Helpers for the core's unit tests: playing a run with the test content, or any content. */

export function startedRun(seed = 1, content: Content = testContent): GameState {
  return reduce(content, createGame(seed), { type: 'startRun' });
}

export function dispatch(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce((next, action) => reduce(testContent, next, action), state);
}

export function runOf(state: GameState): Run {
  if (!state.run) throw new Error('no run');
  return state.run;
}

export function phaseOf(state: GameState): Phase {
  return runOf(state).phase;
}

/** The same game with some of the run changed, as if the run had got there by playing. */
export function withRun(state: GameState, change: Partial<Run>): GameState {
  return { ...state, run: { ...runOf(state), ...change } };
}

export function withLevelState(state: GameState, change: Partial<Run['level']>): GameState {
  const run = runOf(state);
  return withRun(state, { level: { ...run.level, ...change } });
}

/** Plans a route through the given tiles in turn and walks it. */
export function walk(state: GameState, ...via: Hex[]): GameState {
  let from = runOf(state).level.playerAt;
  const route = via.flatMap((to) => {
    const steps = pathTo(from, to);
    from = to;
    return steps;
  });
  return dispatch(state, { type: 'planRoute', route }, { type: 'go' });
}

/** Wins the fight in progress: the enemy at 1 health, a Strike in hand. */
export function winFight(state: GameState, content: Content = testContent): GameState {
  const run = runOf(state);
  const { phase } = run;
  if (phase.kind !== 'fight') throw new Error(`not in a fight but in ${phase.kind}`);
  const fight = {
    ...phase.fight,
    hand: ['strike'],
    player: { ...phase.fight.player, energy: 3 },
    enemy: { ...phase.fight.enemy, health: 1, block: 0 },
  };
  const ready = { ...state, run: { ...run, phase: { ...phase, fight } } };
  return reduce(content, ready, { type: 'playCard', handIndex: 0 });
}

export const notOnLocations = (hex: Hex) =>
  ![...testMap.fixed, ...testMap.slots].some(({ at }) => sameHex(at, hex)) &&
  !sameHex(hex, testMap.boss.at);

/** Puts the player on a free tile next to `at`, then steps onto it. */
export function stepOnto(state: GameState, at: Hex, content: Content = testContent): GameState {
  const run = runOf(state);
  const from = neighbours(at).find((hex) => isInGrid(hex) && notOnLocations(hex));
  if (!from) throw new Error(`no free tile next to ${hexKey(at)}`);
  const placed: GameState = { ...state, run: { ...run, level: { ...run.level, playerAt: from } } };
  const actions: GameAction[] = [{ type: 'planRoute', route: [at] }, { type: 'go' }];
  return actions.reduce<GameState>((next, action) => reduce(content, next, action), placed);
}

/**
 * What a careless player does in each phase: any card it can play, then End turn; the first card
 * offered; rest, buy a card and take a bounty in a village; the first choice it can pick; every
 * next screen. On the map it needs a target.
 */
export function nextAction(content: Content, run: Run): GameAction {
  const { phase } = run;
  switch (phase.kind) {
    case 'map':
      return run.level.started ? { type: 'go' } : { type: 'beginLevel' };
    case 'bossConfirm':
      return { type: 'confirmBoss' };
    case 'reward':
      return phase.reward.cards.length > 0
        ? { type: 'pickCard', index: 0 }
        : { type: 'skipReward' };
    case 'fight': {
      const { fight } = phase;
      const playable = fight.hand.findIndex((_, i) => canPlay(content, fight, i));
      return playable === -1 ? { type: 'endTurn' } : { type: 'playCard', handIndex: playable };
    }
    case 'village': {
      const services = villageServices(content, run, phase.at);
      if (!services.rest.unavailable) return { type: 'rest' };
      if (services.cards[0] && !services.cards[0].unavailable) return { type: 'buyCard', index: 0 };
      if (!services.bounty.unavailable) return { type: 'takeBounty' };
      return { type: 'leaveLocation' };
    }
    case 'shrine':
      return phase.offer.length > 0
        ? { type: 'pickBlessing', index: 0 }
        : { type: 'leaveLocation' };
    case 'event': {
      const choices = eventChoices(content, run, phase.event);
      const safe = choices.findIndex(
        ({ choice, unavailable }) => !unavailable && !mayKill(choice, run),
      );
      return { type: 'pickChoice', index: safe === -1 ? choices.length - 1 : safe };
    }
    case 'eventResult':
      return { type: 'continue' };
    case 'levelWon':
      return { type: 'nextLevel' };
    case 'dead':
      return { type: 'retryLevel' };
    case 'runOver':
      return { type: 'quitToMenu' };
  }
}

/** Whether an outcome of the choice could take all the player's health. */
function mayKill(choice: EventChoice['choice'], run: Run): boolean {
  return choice.outcomes.some(({ effects }) =>
    effects.some((effect) => effect.type === 'loseHealth' && effect.amount >= run.health),
  );
}

/**
 * Plays a whole run: on each level it visits every location in the map's order, then the boss,
 * like a careless player. `fromLevel` skips the levels before it, as if they were won. Returns the
 * Run over phase, every phase kind it went through, and the last level it reached (1–3).
 */
export function playRun(
  content: Content,
  seed: number,
  fromLevel = 0,
): { readonly end: Phase; readonly seen: ReadonlySet<Phase['kind']>; readonly levels: number } {
  let state = startedRun(seed, content);
  for (let i = 0; i < fromLevel; i++) {
    const won = withRun(state, { phase: { kind: 'levelWon', stats: runOf(state).level.stats } });
    state = reduce(content, won, { type: 'nextLevel' });
  }
  const seen = new Set<Phase['kind']>();
  let targets: Hex[] = [];
  for (let i = 0; i < 20_000; i++) {
    const run = runOf(state);
    const { phase, level } = run;
    seen.add(phase.kind);
    if (phase.kind === 'runOver') return { end: phase, seen, levels: run.levelIndex + 1 };
    // Every attempt at a level starts on its Level intro: every location, then the boss.
    if (phase.kind === 'map' && !level.started) {
      targets = [...level.locations.map(({ at }) => at), level.map.boss.at];
    }
    let next = reduce(content, state, nextAction(content, run));
    if (next === state && phase.kind === 'map') {
      const target = targets.shift();
      if (!target) throw new Error(`seed ${String(seed)}: nowhere left to go`);
      next = reduce(content, state, { type: 'planRoute', route: pathTo(level.playerAt, target) });
    }
    state = next;
  }
  throw new Error(`seed ${String(seed)} didn't finish the run`);
}
