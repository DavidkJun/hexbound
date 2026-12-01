import { describe, expect, it } from 'vitest';
import type { Content } from './content';
import { routeCost } from './map';
import type { GameState, Run } from './state';
import { iceMap, lavaMap, testContent as content, testMap } from './test-content';
import {
  dispatch,
  phaseOf,
  playRun,
  runOf,
  startedRun,
  stepOnto,
  walk,
  winFight,
  withLevelState,
  withRun,
} from './test-run';
import { readDataFiles } from '../data/disk-files';
import { isExampleFile, loadCatalogue, loadNumbers } from '../data/load';

/** Level `index` (0–2) of the test content, started, after the levels before it were won. */
function onLevel(index: number, seed = 1, change: Partial<Run> = {}): GameState {
  let state = withRun(startedRun(seed), change);
  for (let i = 0; i < index; i++) {
    state = dispatch(
      withRun(state, { phase: { kind: 'levelWon', stats: runOf(state).level.stats } }),
      {
        type: 'nextLevel',
      },
    );
  }
  return dispatch(state, { type: 'beginLevel' });
}

function fightOf(state: GameState) {
  const phase = phaseOf(state);
  if (phase.kind !== 'fight') throw new Error(`expected a fight, got ${phase.kind}`);
  return phase.fight;
}

describe('hazards', () => {
  it('ice gives Chilled: Chill 1 at the next fight start, so 1 less energy, then it is gone', () => {
    const iced = walk(onLevel(1), [1, 6]);
    expect(runOf(iced).level.modifiers).toEqual({ chilled: true, rested: false });
    const fighting = walk(iced, [2, 6]);
    const fight = fightOf(fighting);
    expect(fight.modifiers).toEqual({ chilled: true, rested: false });
    expect(fight.player.energy).toBe(2);
    expect(runOf(fighting).level.modifiers).toEqual({ chilled: false, rested: false });
  });

  it('crossing more ice still gives Chill 1', () => {
    const fighting = walk(onLevel(1), [1, 6], [2, 6]);
    expect(fightOf(fighting).player.energy).toBe(2);
  });

  it('Rested from a village rest gives 5 block at the next fight start', () => {
    const rested = dispatch(
      stepOnto(withRun(startedRun(), { health: 40 }), [0, 2]),
      { type: 'rest' },
      { type: 'leaveLocation' },
    );
    const fight = fightOf(walk(rested, [2, 6]));
    expect(fight.modifiers).toEqual({ chilled: false, rested: true });
    expect(fight.player.block).toBe(5);
  });

  it('lava deals 4 damage on entering, shown in the route cost before Go', () => {
    const level = onLevel(2);
    const planned = dispatch(level, { type: 'planRoute', route: [[1, 6]] });
    expect(routeCost(content, runOf(planned).level)).toMatchObject({ food: 1, health: 4 });
    const burned = dispatch(planned, { type: 'go' });
    expect(runOf(burned).health).toBe(56);
    expect(runOf(burned).level.food).toBe(lavaMap.startFood - 1);
  });

  it('lava can kill: "Burned by lava"', () => {
    const burned = walk(withRun(onLevel(2), { health: 4 }), [1, 6]);
    expect(phaseOf(burned)).toEqual({ kind: 'dead', cause: { kind: 'lava' } });
  });

  it('hunger is applied first, and the death is whichever brings health to 0', () => {
    const hungry = (health: number) =>
      walk(withLevelState(withRun(onLevel(2), { health }), { food: 0 }), [1, 6]);
    expect(phaseOf(hungry(3))).toEqual({ kind: 'dead', cause: { kind: 'starved' } });
    expect(phaseOf(hungry(5))).toEqual({ kind: 'dead', cause: { kind: 'lava' } });
    expect(runOf(hungry(8)).health).toBe(1);
  });
});

describe('the next level', () => {
  const won = () => {
    const state = withRun(startedRun(), {
      health: 33,
      maxHealth: 65,
      gold: 77,
      keys: 2,
      deck: ['strike', 'bash', 'defend', 'defend', 'strike', 'aegis', 'strike', 'strike'],
      blessings: ['heart'],
      seenEvents: ['well'],
    });
    const stats = { fights: 4, gold: 60, cards: 3 };
    return withRun(withLevelState(state, { stats, food: 2 }), {
      phase: { kind: 'levelWon', stats },
    });
  };

  it('carries over health, gold, keys, the deck, blessings and the events seen; food resets', () => {
    const before = runOf(won());
    const next = runOf(dispatch(won(), { type: 'nextLevel' }));
    expect(next).toMatchObject({
      levelIndex: 1,
      health: 33,
      maxHealth: 65,
      gold: 77,
      keys: 2,
      deck: before.deck,
      blessings: ['heart'],
      seenEvents: ['well'],
      lives: 3,
      phase: { kind: 'map' },
    });
    expect(next.level).toMatchObject({
      map: iceMap,
      started: false,
      food: iceMap.startFood,
      playerAt: iceMap.start,
      bounty: null,
      stats: { fights: 0, gold: 0, cards: 0 },
    });
    expect(next.stats).toEqual({ fights: 4, gold: 60, cards: 3 });
    expect(next.levelStart).toEqual({
      health: 33,
      maxHealth: 65,
      gold: 77,
      keys: 2,
      deck: before.deck,
      blessings: ['heart'],
      seenEvents: ['well'],
    });
  });

  it('never deals an event seen earlier in the run', () => {
    for (let seed = 0; seed < 10; seed++) {
      const state = won();
      const next = runOf(dispatch({ ...state, rng: state.rng + seed }, { type: 'nextLevel' }));
      const events = next.level.locations.flatMap(({ detail }) =>
        detail.kind === 'event' ? [detail.event] : [],
      );
      expect(events).toEqual(['trap']);
    }
  });

  it('only follows Level complete', () => {
    const state = startedRun();
    expect(dispatch(state, { type: 'nextLevel' })).toBe(state);
  });

  it('wins the run when the last boss dies: no reward, Run over with the score', () => {
    const atDoor = withLevelState(onLevel(2, 1, { gold: 50 }), { playerAt: [7, 0] });
    const fighting = dispatch(
      atDoor,
      { type: 'planRoute', route: [testMap.boss.at] },
      { type: 'go' },
      { type: 'confirmBoss' },
    );
    const over = winFight(fighting);
    const { health, gold, lives } = runOf(over);
    expect(phaseOf(over)).toEqual({
      kind: 'runOver',
      won: true,
      cause: null,
      score: {
        levels: 3000,
        health: health * 10,
        gold,
        lives: lives * 300,
        total: 3000 + health * 10 + gold + lives * 300,
      },
    });
    expect(gold).toBe(50);
    expect(runOf(over).stats.fights).toBe(1);
  });
});

describe('lives', () => {
  /** Level 2 after picking things up and dying on it. */
  const diedOnLevel2 = (lives = 3) => {
    const level = onLevel(1, 4, { lives });
    const changed = withRun(level, {
      gold: 5,
      health: 0,
      keys: 0,
      deck: ['strike'],
      blessings: ['sharp'],
      seenEvents: ['trap'],
      tutorialDone: true,
    });
    const messy = withLevelState(changed, {
      modifiers: { chilled: true, rested: true },
      bounty: [2, 6],
      food: 1,
    });
    return withRun(messy, { phase: { kind: 'dead', cause: { kind: 'starved' } } });
  };

  it('a retry spends a life and restores the run as the level started', () => {
    const dead = diedOnLevel2();
    const start = runOf(dead).levelStart;
    const retried = runOf(dispatch(dead, { type: 'retryLevel' }));
    expect(retried).toMatchObject({ ...start, lives: 2, levelIndex: 1, tutorialDone: true });
    expect(retried.phase).toEqual({ kind: 'map' });
    expect(retried.level).toMatchObject({
      map: iceMap,
      started: false,
      food: iceMap.startFood,
      playerAt: iceMap.start,
      visited: [iceMap.start],
      bounty: null,
      modifiers: { chilled: false, rested: false },
    });
  });

  it('a retry deals the slots again with the run’s generator, the same for the same seed', () => {
    const deals = [0, 1, 2, 3, 4, 5].map((seed) => {
      const dead = withRun(diedOnLevel2(), {});
      const state = { ...dead, rng: dead.rng + seed };
      return runOf(dispatch(state, { type: 'retryLevel' })).level.locations.at(-1)?.type;
    });
    expect(new Set(deals).size).toBeGreaterThan(1);
    const again = dispatch(diedOnLevel2(), { type: 'retryLevel' });
    expect(again).toEqual(dispatch(diedOnLevel2(), { type: 'retryLevel' }));
  });

  it('Restart level works like a death: it costs a life, and needs one', () => {
    const playing = walk(onLevel(1), [1, 6]);
    const restarted = runOf(dispatch(playing, { type: 'restartLevel' }));
    expect(restarted.lives).toBe(2);
    expect(restarted.level).toMatchObject({ started: false, playerAt: iceMap.start });

    const noLives = withRun(playing, { lives: 0 });
    expect(dispatch(noLives, { type: 'restartLevel' })).toBe(noLives);
    const done = withRun(playing, {
      phase: { kind: 'levelWon', stats: runOf(playing).level.stats },
    });
    expect(dispatch(done, { type: 'restartLevel' })).toBe(done);
  });

  it('a retry only follows a death', () => {
    const playing = onLevel(1);
    expect(dispatch(playing, { type: 'retryLevel' })).toBe(playing);
  });

  it('dying with no life left ends the run: the levels before this one count', () => {
    const starving = withLevelState(withRun(onLevel(1, 1, { lives: 0 }), { health: 3, gold: 40 }), {
      food: 0,
    });
    const over = walk(starving, [0, 5]);
    expect(phaseOf(over)).toEqual({
      kind: 'runOver',
      won: false,
      cause: { kind: 'starved' },
      score: { levels: 1000, health: 0, gold: 40, lives: 0, total: 1040 },
    });
  });
});

describe('visited tiles', () => {
  it('are every tile the player has stood on this attempt, the start first, each once', () => {
    const walked = walk(onLevel(0), [0, 5], [1, 5], [0, 5]);
    expect(runOf(walked).level.visited).toEqual([testMap.start, [0, 5], [1, 5]]);
  });
});

describe('a whole run', () => {
  it('always ends on Run over, never stuck, through every screen', () => {
    const runs = [...Array(30).keys()].map((seed) => playRun(content, seed));
    const seen = new Set(runs.flatMap((run) => [...run.seen]));
    for (const kind of ['village', 'shrine', 'event', 'eventResult', 'reward', 'levelWon', 'dead'])
      expect(seen).toContain(kind);
    expect(runs.some(({ end }) => end.kind === 'runOver' && end.won)).toBe(true);
    expect(runs.some(({ end }) => end.kind === 'runOver' && !end.won)).toBe(true);
  });

  it('works with the real levels, cards and enemies, and the example blessings and events', () => {
    const files = readDataFiles();
    const real = loadCatalogue(files.filter((file) => !isExampleFile(file.path)));
    const examples = loadCatalogue(files.filter((file) => isExampleFile(file.path)));
    const withReal: Content = {
      catalogue: { ...real, blessings: examples.blessings, events: examples.events },
      numbers: loadNumbers(files),
    };
    // A careless player rarely gets far on the real levels, so it also starts on levels 2 and 3.
    for (const fromLevel of [0, 1, 2]) {
      for (let seed = 0; seed < 8; seed++) {
        const { end, levels } = playRun(withReal, seed, fromLevel);
        expect(end.kind).toBe('runOver');
        expect(levels).toBeGreaterThan(fromLevel);
      }
    }
  });
});
