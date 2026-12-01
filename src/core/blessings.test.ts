import { describe, expect, it } from 'vitest';
import type { Hex } from './hex';
import { locationAt } from './map';
import type { GameState, Phase, Run } from './state';
import { testContent as content } from './test-content';
import { dispatch, phaseOf, runOf, startedRun, stepOnto, walk, withRun } from './test-run';

const shrine: Hex = [2, 2];
const lockedChest: Hex = [4, 6];
const allBlessings = [...content.catalogue.blessings.keys()];

/** At the shrine, offered exactly these blessings. */
function offered(blessings: string[], change: Partial<Run> = {}): GameState {
  const state = withRun(startedRun(), { health: 40, ...change });
  return withRun(state, { phase: { kind: 'shrine', at: shrine, offer: blessings, heal: 0 } });
}

function fightPhase(state: GameState) {
  const phase = phaseOf(state);
  if (phase.kind !== 'fight') throw new Error(`expected a fight, got ${phase.kind}`);
  return phase.fight;
}

function rewardOf(phase: Phase) {
  if (phase.kind !== 'reward') throw new Error(`expected a reward, got ${phase.kind}`);
  return phase.reward;
}

describe('blessings', () => {
  it('apply their onPickup effects when taken', () => {
    const pack = dispatch(offered(['full-pack']), { type: 'pickBlessing', index: 0 });
    expect(runOf(pack).level.food).toBe(runOf(offered([])).level.food + 3);
    expect(runOf(pack).blessings).toEqual(['full-pack']);
    expect(phaseOf(pack)).toEqual({ kind: 'map' });

    const heart = dispatch(offered(['heart']), { type: 'pickBlessing', index: 0 });
    expect(runOf(heart)).toMatchObject({ health: 45, maxHealth: 65 });
  });

  it('show a card reward an onPickup effect offers, then go back to the map', () => {
    const picked = dispatch(offered(['scholar']), { type: 'pickBlessing', index: 0 });
    const reward = rewardOf(phaseOf(picked));
    expect(reward).toMatchObject({ source: 'blessing', blessings: ['scholar'], queued: [] });
    expect(reward.cards).toHaveLength(3);
    for (const id of reward.cards) expect(content.catalogue.cards.get(id)?.rarity).toBe('common');
    expect(locationAt(runOf(picked).level, shrine)?.resolved).toBe(true);
    expect(phaseOf(dispatch(picked, { type: 'skipReward' }))).toEqual({ kind: 'map' });
  });

  it('give block at fightStart, kept on the first turn', () => {
    const fight = fightPhase(walk(withRun(startedRun(), { blessings: ['iron-skin'] }), [2, 6]));
    expect(fight.player.block).toBe(3);
    expect(fight.blessings).toEqual(['iron-skin']);
  });

  it('apply their turnStart effects every turn', () => {
    const fighting = walk(withRun(startedRun(), { blessings: ['sharp'] }), [2, 6]);
    expect(fightPhase(fighting).player.strength).toBe(1);
    expect(fightPhase(dispatch(fighting, { type: 'endTurn' })).player.strength).toBe(2);
  });

  it('apply their levelStart effects when each attempt at a level starts', () => {
    const start = startedRun();
    const owned = { blessings: ['forager'] };
    const intro = withRun(start, {
      ...owned,
      levelStart: { ...runOf(start).levelStart, ...owned },
    });
    const started = dispatch(intro, { type: 'beginLevel' });
    expect(runOf(started).level.food).toBe(14);
    expect(phaseOf(started)).toEqual({ kind: 'map' });

    const dead = withRun(started, { phase: { kind: 'dead', cause: { kind: 'starved' } } });
    const retried = dispatch(dead, { type: 'retryLevel' }, { type: 'beginLevel' });
    expect(runOf(retried).level.food).toBe(14);
  });
});

describe('the locked chest', () => {
  const withKey = (change: Partial<Run> = {}) =>
    withRun(startedRun(), { keys: 1, health: 40, ...change });

  it('gives a random blessing the player does not own, and rares', () => {
    const blessings = new Set<string>();
    for (let seed = 0; seed < 20; seed++) {
      const opened = stepOnto(
        withRun(startedRun(seed), { keys: 1, blessings: ['heart'] }),
        lockedChest,
      );
      const reward = rewardOf(phaseOf(opened));
      expect(reward.keys).toBe(-1);
      expect(reward.blessings).toHaveLength(1);
      expect(reward.blessings[0]).not.toBe('heart');
      expect(runOf(opened).blessings).toEqual(['heart', ...reward.blessings]);
      for (const id of reward.cards) expect(content.catalogue.cards.get(id)?.rarity).toBe('rare');
      blessings.add(reward.blessings[0] ?? '');
    }
    expect(blessings.size).toBeGreaterThan(1);
  });

  it('heals 10 instead when the player owns every blessing', () => {
    const opened = stepOnto(withKey({ blessings: allBlessings }), lockedChest);
    expect(rewardOf(phaseOf(opened))).toMatchObject({ health: 10, blessings: [] });
    expect(runOf(opened).health).toBe(50);
  });

  it("offers a blessing's card reward after its own rares", () => {
    const opened = stepOnto(
      withKey({ blessings: allBlessings.filter((id) => id !== 'scholar') }),
      lockedChest,
    );
    const reward = rewardOf(phaseOf(opened));
    expect(reward.blessings).toEqual(['scholar']);
    expect(reward.queued).toHaveLength(1);

    const next = dispatch(opened, { type: 'pickCard', index: 0 });
    const second = rewardOf(phaseOf(next));
    expect(second).toMatchObject({ source: 'lockedChest', gold: 0, keys: 0, blessings: [] });
    expect(second.cards).toEqual(reward.queued[0]);
    expect(phaseOf(dispatch(next, { type: 'skipReward' }))).toEqual({ kind: 'map' });
  });
});
