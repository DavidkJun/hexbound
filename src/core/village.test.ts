import { describe, expect, it } from 'vitest';
import { hexKey, sameHex, type Hex } from './hex';
import { locationAt } from './map';
import type { GameAction } from './reducer';
import type { GameState, Run, VillageUse } from './state';
import { testContent as content } from './test-content';
import {
  dispatch,
  phaseOf,
  runOf,
  startedRun,
  stepOnto,
  winFight,
  withLevelState,
  withRun,
} from './test-run';
import { villageServices } from './village';

const village: Hex = [0, 2];

/** In the test map's village with 100 gold and 40 of 60 health, unless the change says else. */
function inVillage(seed = 1, change: Partial<Run> = {}): GameState {
  return stepOnto(withRun(startedRun(seed), { gold: 100, health: 40, ...change }), village);
}

function villageOf(state: GameState): { cards: readonly string[]; used: VillageUse } {
  const detail = locationAt(runOf(state).level, village)?.detail;
  if (detail?.kind !== 'village') throw new Error('expected a village');
  return detail;
}

const services: GameAction[] = [
  { type: 'buyFood' },
  { type: 'rest' },
  { type: 'buyCard', index: 0 },
  { type: 'removeCard', deckIndex: 0 },
  { type: 'takeBounty' },
];

describe('village services', () => {
  it('sell 3 food for 10 gold, as often as the player likes', () => {
    const inside = inVillage();
    const bought = dispatch(inside, { type: 'buyFood' }, { type: 'buyFood' });
    expect(runOf(bought).gold).toBe(80);
    expect(runOf(bought).level.food).toBe(runOf(inside).level.food + 6);
    expect(phaseOf(bought)).toEqual({ kind: 'village', at: village });
  });

  it('rest once: 15 health for 20 gold, never above max, and Rested for the next fight', () => {
    const rested = dispatch(inVillage(), { type: 'rest' });
    expect(runOf(rested)).toMatchObject({ health: 55, gold: 80 });
    expect(runOf(rested).level.modifiers).toEqual({ chilled: false, rested: true });
    expect(villageOf(rested).used).toEqual({ rest: true, card: false, removal: false });
    expect(dispatch(rested, { type: 'rest' })).toBe(rested);

    expect(runOf(dispatch(inVillage(1, { health: 52 }), { type: 'rest' })).health).toBe(60);
    const full = inVillage(1, { health: 60 });
    expect(dispatch(full, { type: 'rest' })).toBe(full);
  });

  it('sell one of the village commons for 25 gold, once', () => {
    const inside = inVillage();
    const { cards } = villageOf(inside);
    const bought = dispatch(inside, { type: 'buyCard', index: 2 });
    expect(runOf(bought).deck).toEqual([...runOf(inside).deck, cards[2]]);
    expect(runOf(bought).gold).toBe(75);
    expect(runOf(bought).level.stats.cards).toBe(1);
    expect(dispatch(bought, { type: 'buyCard', index: 0 })).toBe(bought);
    expect(dispatch(inside, { type: 'buyCard', index: 3 })).toBe(inside);
  });

  it('remove a card for 30 gold, once, never below 8 cards', () => {
    const inside = inVillage();
    const { deck } = runOf(inside);
    const removed = dispatch(inside, { type: 'removeCard', deckIndex: 9 });
    expect(runOf(removed).deck).toEqual(deck.slice(0, 9));
    expect(runOf(removed).gold).toBe(70);
    expect(dispatch(removed, { type: 'removeCard', deckIndex: 0 })).toBe(removed);
    expect(dispatch(inside, { type: 'removeCard', deckIndex: 10 })).toBe(inside);

    const small = inVillage(1, { deck: deck.slice(0, 8) });
    expect(dispatch(small, { type: 'removeCard', deckIndex: 0 })).toBe(small);
  });

  it('keep what was used when the player leaves and comes back', () => {
    const used = dispatch(inVillage(), { type: 'rest' }, { type: 'buyCard', index: 0 });
    const back = stepOnto(dispatch(used, { type: 'leaveLocation' }), village);
    expect(phaseOf(back)).toEqual({ kind: 'village', at: village });
    const offer = villageServices(content, runOf(back), village);
    expect([offer.rest.unavailable, offer.cards[1]?.unavailable]).toEqual(['used', 'used']);
    expect(offer.removal.unavailable).toBeNull();
  });

  it('refuse what the player cannot pay', () => {
    const poor = inVillage(1, { gold: 5 });
    for (const action of services.slice(0, 4)) expect(dispatch(poor, action)).toBe(poor);
  });

  it('do nothing outside a village', () => {
    const state = withRun(startedRun(), { gold: 100, health: 40 });
    for (const action of services) expect(dispatch(state, action)).toBe(state);
  });
});

describe('bounties', () => {
  const targetOf = (state: GameState) => {
    const { bounty } = runOf(state).level;
    if (!bounty) throw new Error('no bounty');
    return bounty;
  };

  it('mark a random unresolved monster or elite tile, one at a time', () => {
    const marked = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      const taken = dispatch(inVillage(seed), { type: 'takeBounty' });
      const target = targetOf(taken);
      const location = locationAt(runOf(taken).level, target);
      expect(['monster', 'elite']).toContain(location?.type);
      expect(location?.resolved).toBe(false);
      expect(villageServices(content, runOf(taken), village).bounty.unavailable).toBe(
        'bountyActive',
      );
      expect(dispatch(taken, { type: 'takeBounty' })).toBe(taken);
      marked.add(hexKey(target));
    }
    expect(marked.size).toBeGreaterThan(1);
  });

  it('pay 40 gold for winning the marked fight before the boss', () => {
    const taken = dispatch(inVillage(), { type: 'takeBounty' }, { type: 'leaveLocation' });
    const target = targetOf(taken);
    const won = winFight(stepOnto(taken, target));
    const phase = phaseOf(won);
    if (phase.kind !== 'reward') throw new Error('expected a reward');
    expect(phase.reward.bounty).toBe(40);
    expect(phase.reward.gold).toBeGreaterThanOrEqual(50);
    expect(runOf(won).gold).toBe(runOf(taken).gold + phase.reward.gold);
    expect(runOf(won).level.bounty).toBeNull();
  });

  it('pay nothing for another fight', () => {
    const taken = dispatch(inVillage(), { type: 'takeBounty' }, { type: 'leaveLocation' });
    const other = runOf(taken).level.locations.find(
      ({ type, at }) => (type === 'monster' || type === 'elite') && !sameHex(at, targetOf(taken)),
    );
    if (!other) throw new Error('no other fight');
    const won = winFight(stepOnto(taken, other.at));
    expect(phaseOf(won)).toMatchObject({ kind: 'reward', reward: { bounty: 0 } });
    expect(runOf(won).level.bounty).toEqual(targetOf(taken));
  });

  it('fail when the boss fight starts', () => {
    const taken = dispatch(inVillage(), { type: 'takeBounty' }, { type: 'leaveLocation' });
    const atDoor = withLevelState(taken, { playerAt: [7, 0] });
    const boss = dispatch(atDoor, { type: 'planRoute', route: [[8, 0]] }, { type: 'go' });
    const fighting = dispatch(boss, { type: 'confirmBoss' });
    expect(phaseOf(fighting).kind).toBe('fight');
    expect(runOf(fighting).level.bounty).toBeNull();
  });

  it('are unavailable when no monster or elite tile is left', () => {
    const inside = inVillage();
    const locations = runOf(inside).level.locations.map((location) =>
      location.type === 'monster' || location.type === 'elite'
        ? { ...location, resolved: true }
        : location,
    );
    const cleared = withLevelState(inside, { locations });
    expect(villageServices(content, runOf(cleared), village).bounty.unavailable).toBe(
      'noBountyTarget',
    );
    expect(dispatch(cleared, { type: 'takeBounty' })).toBe(cleared);
  });
});
