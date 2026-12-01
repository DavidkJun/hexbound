import { describe, expect, it } from 'vitest';
import { sameHex, type Hex } from './hex';
import { dealLocations, locationAt } from './map';
import { seedRng } from './rng';
import type { EventResult, GameState, Run } from './state';
import { testContent as content, testMap as map } from './test-content';
import {
  dispatch,
  phaseOf,
  runOf,
  startedRun,
  stepOnto,
  withLevelState,
  withRun,
} from './test-run';

const mystery: Hex = [4, 1];

/** On the mystery tile with this event, after the change to the run. */
function atEvent(event: string, seed = 1, change: Partial<Run> = {}): GameState {
  const start = withRun(startedRun(seed), change);
  const locations = runOf(start).level.locations.map((location) =>
    sameHex(location.at, mystery)
      ? { ...location, detail: { kind: 'event' as const, event } }
      : location,
  );
  return stepOnto(withLevelState(start, { locations }), mystery);
}

function resultOf(state: GameState): EventResult {
  const phase = phaseOf(state);
  if (phase.kind !== 'eventResult') throw new Error(`expected an event result, got ${phase.kind}`);
  return phase.result;
}

describe('mystery events', () => {
  it('have come up once opened, so no mystery deals them again this run', () => {
    const opened = atEvent('well');
    expect(phaseOf(opened)).toEqual({ kind: 'event', at: mystery, event: 'well' });
    expect(runOf(opened).seenEvents).toEqual(['well']);
    const next = dealLocations(content, map, seedRng(3), runOf(opened).seenEvents).value;
    expect(locationAt({ ...runOf(opened).level, locations: next }, mystery)?.detail).toEqual({
      kind: 'event',
      event: 'trap',
    });
  });

  it('can no longer be left without a choice', () => {
    const opened = atEvent('well');
    expect(dispatch(opened, { type: 'leaveLocation' })).toBe(opened);
  });

  it('pay the cost, then roll 1–100 for the outcome by its chances', () => {
    const outcomes = new Set<number>();
    for (let seed = 0; seed < 40; seed++) {
      const picked = dispatch(atEvent('well', seed), { type: 'pickChoice', index: 0 });
      const result = resultOf(picked);
      expect(result.roll).toBeGreaterThanOrEqual(1);
      expect(result.roll).toBeLessThanOrEqual(100);
      expect(result.outcome).toBe(result.roll <= 50 ? 0 : 1);
      expect(result.changes.health).toBe(-5);
      if (result.outcome === 0) {
        expect(result.changes).toMatchObject({ gold: 30, keys: 0 });
        expect(result.cards).toEqual([]);
      } else {
        expect(result.changes).toMatchObject({ gold: 0, keys: 1 });
        expect(result.cards).toHaveLength(3);
      }
      expect(runOf(picked).health).toBe(55);
      expect(locationAt(runOf(picked).level, mystery)?.resolved).toBe(true);
      outcomes.add(result.outcome);
    }
    expect(outcomes).toEqual(new Set([0, 1]));
  });

  it('offer the cards of the outcome after the result, then the map', () => {
    for (let seed = 0; seed < 40; seed++) {
      const picked = dispatch(atEvent('well', seed), { type: 'pickChoice', index: 0 });
      const { cards } = resultOf(picked);
      const next = dispatch(picked, { type: 'continue' });
      if (cards.length === 0) {
        expect(phaseOf(next)).toEqual({ kind: 'map' });
        continue;
      }
      expect(phaseOf(next)).toMatchObject({ kind: 'reward', reward: { source: 'event', cards } });
      const taken = dispatch(next, { type: 'pickCard', index: 1 });
      expect(runOf(taken).deck.at(-1)).toBe(cards[1]);
      expect(phaseOf(taken)).toEqual({ kind: 'map' });
      return;
    }
    throw new Error('no seed gave the card outcome');
  });

  it('give a random blessing with gainBlessing, its onPickup effects too', () => {
    const picked = dispatch(atEvent('well', 1, { gold: 50, blessings: ['iron-skin', 'sharp'] }), {
      type: 'pickChoice',
      index: 1,
    });
    const result = resultOf(picked);
    expect(result.changes.gold).toBe(-30);
    expect(result.changes.blessings).toHaveLength(1);
    expect(runOf(picked).blessings).toEqual(['iron-skin', 'sharp', ...result.changes.blessings]);
  });

  it('refuse a choice the player cannot pick', () => {
    const weak = atEvent('well', 1, { health: 5, gold: 10 });
    expect(dispatch(weak, { type: 'pickChoice', index: 0 })).toBe(weak);
    expect(dispatch(weak, { type: 'pickChoice', index: 1 })).toBe(weak);
    expect(dispatch(weak, { type: 'pickChoice', index: 3 })).toBe(weak);
    expect(resultOf(dispatch(weak, { type: 'pickChoice', index: 2 })).changes.health).toBe(0);
  });

  it('kill when an outcome brings health to 0: the result first, then the Death screen', () => {
    const hurt = dispatch(atEvent('trap'), { type: 'pickChoice', index: 0 });
    expect(resultOf(hurt).changes.health).toBe(-60);
    expect(runOf(hurt).health).toBe(0);
    expect(phaseOf(dispatch(hurt, { type: 'continue' }))).toEqual({
      kind: 'dead',
      cause: { kind: 'event', event: 'trap' },
    });

    const last = dispatch(atEvent('trap', 1, { lives: 0 }), { type: 'pickChoice', index: 0 });
    expect(phaseOf(dispatch(last, { type: 'continue' }))).toMatchObject({
      kind: 'runOver',
      won: false,
      cause: { kind: 'event', event: 'trap' },
    });
  });
});
