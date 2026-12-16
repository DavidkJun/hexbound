/**
 * What happened in a playthrough, worked out from the states before and after each action: fights,
 * locations entered, hazards, deaths, the boss arrival per level. The same code reads a browser run
 * and an in-memory one (`simulate`, used to pick seeds).
 */
import type { GameAction } from '../../../src/core/reducer';
import { reduce } from '../../../src/core/reducer';
import type { Hex } from '../../../src/core/hex';
import { createGame, type GameState, type Run } from '../../../src/core/state';
import { decide, newMemory, type Memory, type Plan } from './brain';
import { content } from './content';

export interface Transition {
  readonly before: GameState;
  readonly action: GameAction;
  readonly after: GameState;
}

export interface FightRecord {
  level: number;
  attempt: number;
  enemy: string;
  kind: string;
  at: string;
  healthStart: number;
  chilled: boolean;
  rested: boolean;
  energyTurn1: number;
  turns: number;
  won: boolean | null;
  healthEnd: number;
}

export interface StepRecord {
  level: number;
  at: string;
  terrain: string;
  food: number;
  health: number;
}

export interface Summary {
  fights: FightRecord[];
  /** Location types entered, with the level (1–3) and tile. */
  entered: { level: number; type: string; at: string }[];
  /** Health and food when the boss confirm showed, per level attempt. */
  bossArrivals: {
    level: number;
    attempt: number;
    health: number;
    food: number;
    fightsBefore: number;
    turnsBefore: number;
  }[];
  /** Every map step that cost health (lava, hunger) or crossed a slow tile. */
  steps: StepRecord[];
  deaths: { level: number; cause: string }[];
  levelsWon: number[];
  villageActions: string[];
  blessingsTaken: string[];
  choices: { event: string; choice: number }[];
  cardsTaken: string[];
  bossCancelled: number[];
  end: { won: boolean; score: Record<string, number>; cause: string | null } | null;
}

const runOf = (state: GameState): Run => {
  if (!state.run) throw new Error('no run');
  return state.run;
};
const key = (hex: Hex) => `${String(hex[0])},${String(hex[1])}`;

function terrainChar(run: Run, at: Hex): string {
  return run.level.map.terrain[at[1]]?.[at[0]] ?? '.';
}

export function summarize(transitions: readonly Transition[]): Summary {
  const summary: Summary = {
    fights: [],
    entered: [],
    bossArrivals: [],
    steps: [],
    deaths: [],
    levelsWon: [],
    villageActions: [],
    blessingsTaken: [],
    choices: [],
    cardsTaken: [],
    bossCancelled: [],
    end: null,
  };
  const attempts = new Map<number, number>();
  let current: FightRecord | null = null;
  let fightsThisAttempt = 0;
  let turnsThisAttempt = 0;

  for (const { before, action, after } of transitions) {
    if (!after.run) continue;
    const run = after.run;
    const prev = before.run;
    const level = run.levelIndex + 1;
    if (action.type === 'beginLevel') {
      attempts.set(level, (attempts.get(level) ?? 0) + 1);
      fightsThisAttempt = 0;
      turnsThisAttempt = 0;
    }
    const attempt = attempts.get(level) ?? 1;

    // Steps walked: their terrain, food and health.
    if (prev && (action.type === 'go' || action.type === 'confirmBoss')) {
      const from = prev.level.route;
      const walked =
        action.type === 'confirmBoss'
          ? [prev.level.map.boss.at]
          : from.slice(0, from.length - run.level.route.length);
      let health = prev.health;
      let food = prev.level.food;
      for (const at of walked) {
        const t = terrainChar(prev, at);
        const cost = t === 's' || t === 'i' ? 2 : 1;
        const paid = Math.min(food, cost);
        const hunger = (cost - paid) * content.numbers.food.healthPerMissingFood;
        const lava = t === 'l' ? content.numbers.hazards.lavaDamage : 0;
        food -= paid;
        health -= hunger + lava;
        if (t !== '.' || hunger > 0) {
          summary.steps.push({ level, at: key(at), terrain: t, food: paid, health: hunger + lava });
        }
      }
    }

    // A location entered.
    if (prev && prev.phase.kind === 'map' && action.type === 'go') {
      const p = run.phase;
      const at = key(run.level.playerAt);
      if (p.kind === 'fight') summary.entered.push({ level, type: p.source.kind, at });
      if (p.kind === 'reward') summary.entered.push({ level, type: p.reward.source, at });
      if (p.kind === 'village') summary.entered.push({ level, type: 'village', at });
      if (p.kind === 'shrine') summary.entered.push({ level, type: 'shrine', at });
      if (p.kind === 'event') summary.entered.push({ level, type: 'event', at });
    }
    if (run.phase.kind === 'bossConfirm' && prev?.phase.kind !== 'bossConfirm') {
      summary.bossArrivals.push({
        level,
        attempt,
        health: run.health,
        food: run.level.food,
        fightsBefore: fightsThisAttempt,
        turnsBefore: turnsThisAttempt,
      });
    }
    if (action.type === 'cancelBoss') summary.bossCancelled.push(level);

    // Fights.
    if (run.phase.kind === 'fight' && prev?.phase.kind !== 'fight') {
      const { fight, source } = run.phase;
      current = {
        level,
        attempt,
        enemy: fight.enemy.id,
        kind: source.kind,
        at: key(source.at),
        healthStart: run.health,
        chilled: fight.modifiers.chilled,
        rested: fight.modifiers.rested,
        energyTurn1: fight.player.energy,
        turns: 1,
        won: null,
        healthEnd: run.health,
      };
      summary.fights.push(current);
      fightsThisAttempt++;
    }
    if (current && prev?.phase.kind === 'fight') {
      current.turns = prev.phase.fight.turn;
      if (run.phase.kind === 'fight') {
        current.turns = run.phase.fight.turn;
        current.healthEnd = run.health;
      } else {
        const reward = run.phase.kind === 'reward' ? run.phase.reward.health : 0;
        current.healthEnd = run.health - reward;
        current.won =
          run.phase.kind !== 'dead' && !(run.phase.kind === 'runOver' && !run.phase.won);
        turnsThisAttempt += current.turns;
        current = null;
      }
    }

    if (run.phase.kind === 'dead' && prev?.phase.kind !== 'dead') {
      summary.deaths.push({ level, cause: JSON.stringify(run.phase.cause) });
    }
    if (run.phase.kind === 'levelWon' && prev?.phase.kind !== 'levelWon')
      summary.levelsWon.push(level);
    if (['rest', 'buyFood', 'buyCard', 'removeCard', 'takeBounty'].includes(action.type)) {
      summary.villageActions.push(`L${String(level)} ${action.type}`);
    }
    if (action.type === 'pickBlessing' && prev?.phase.kind === 'shrine') {
      summary.blessingsTaken.push(prev.phase.offer[action.index] ?? '?');
    }
    if (action.type === 'pickChoice' && prev?.phase.kind === 'event') {
      summary.choices.push({ event: prev.phase.event, choice: action.index });
    }
    if (action.type === 'pickCard' && prev?.phase.kind === 'reward') {
      summary.cardsTaken.push(prev.phase.reward.cards[action.index] ?? '?');
    }
    if (run.phase.kind === 'runOver') {
      if (prev?.phase.kind === 'dead' || prev?.phase.kind !== 'runOver') {
        if (run.phase.cause) summary.deaths.push({ level, cause: JSON.stringify(run.phase.cause) });
      }
      summary.end = {
        won: run.phase.won,
        score: { ...run.phase.score },
        cause: run.phase.cause ? JSON.stringify(run.phase.cause) : null,
      };
    }
  }
  return summary;
}

/** Keeps the memory's fight count in step with the game. */
export function observe(before: GameState, after: GameState, memory: Memory): void {
  if (after.run?.phase.kind === 'fight' && before.run?.phase.kind !== 'fight')
    memory.fightsThisAttempt++;
}

/**
 * Plays the plan in memory, with the real content, from a new game with this seed (as `?seed=`
 * does: the run starts at once). Returns every transition, up to Run over or a stop phase.
 */
export function simulate(seed: number, plan: Plan, maxActions = 5000): Transition[] {
  let state = reduce(content, createGame(seed), { type: 'startRun' });
  const memory = newMemory();
  const transitions: Transition[] = [];
  for (let i = 0; i < maxActions; i++) {
    const action = decide(state, plan, memory);
    if (!action) return transitions;
    const after = reduce(content, state, action);
    if (after === state)
      throw new Error(
        `seed ${String(seed)}: ${JSON.stringify(action)} changed nothing in ${runOf(state).phase.kind}`,
      );
    transitions.push({ before: state, action, after });
    observe(state, after, memory);
    state = after;
  }
  throw new Error(`seed ${String(seed)}: no end after ${String(maxActions)} actions`);
}
