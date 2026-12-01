import type { GameEvent } from '../data/schema';
import { applyRunEffects, gainedFrom } from './blessings';
import type { Content } from './content';
import { rollInt } from './rng';
import { die } from './run';
import { NO_CHANGES, type EventResult, type Run } from './state';
import {
  changesBetween,
  offerThenMap,
  resolveAt,
  withLevel,
  withPhase,
  type RunStep,
} from './step';

/**
 * Mystery events (DD 4.5 → Mystery): each choice and whether it can be picked, for the Mystery
 * event screen, and playing it.
 */

/** Why a choice can't be picked: its cost can't be paid, or its health cost would kill. */
export type ChoiceBlock = 'cost' | 'wouldKill';

export interface EventChoice {
  readonly choice: GameEvent['choices'][number];
  /** Null when the player can pick it. */
  readonly unavailable: ChoiceBlock | null;
}

export function eventOf({ catalogue }: Content, id: string): GameEvent {
  const event = catalogue.events.get(id);
  if (!event) throw new Error(`no event "${id}"`);
  return event;
}

/** Each choice of the event, with whether the player can pick it now. */
export function eventChoices(content: Content, run: Run, id: string): EventChoice[] {
  return eventOf(content, id).choices.map((choice) => {
    const { gold = 0, food = 0, health = 0 } = choice.cost ?? {};
    const unavailable: ChoiceBlock | null =
      health >= run.health && health > 0
        ? 'wouldKill'
        : gold > run.gold || food > run.level.food
          ? 'cost'
          : null;
    return { choice, unavailable };
  });
}

/**
 * Picks a choice: its cost is paid, a roll of 1–100 picks the outcome by its chance, and the
 * outcome's effects happen. The tile is used up. The Event result screen shows what happened.
 */
export function pickChoice(content: Content, step: RunStep, index: number): RunStep {
  const { run } = step;
  const { phase } = run;
  if (phase.kind !== 'event') return step;
  const picked = eventChoices(content, run, phase.event)[index];
  if (!picked || picked.unavailable) return step;

  const { gold = 0, food = 0, health = 0 } = picked.choice.cost ?? {};
  const paid = withLevel(
    resolveAt({ ...run, gold: run.gold - gold, health: run.health - health }, phase.at),
    { food: run.level.food - food },
  );
  const roll = rollInt(step.rng, 1, 100);
  const outcome = outcomeFor(picked.choice.outcomes, roll.value);
  const after = applyRunEffects(
    content,
    gainedFrom({ run: paid, rng: roll.rng }),
    picked.choice.outcomes[outcome]?.effects ?? [],
  );
  const [cards = [], ...queued] = after.offers;
  const result: EventResult = {
    event: phase.event,
    choice: index,
    outcome,
    roll: roll.value,
    changes: changesBetween(run, after.run),
    cards,
    queued,
  };
  return withPhase(after, { kind: 'eventResult', result });
}

/**
 * Event result → Continue: the card rewards the outcome gave, else the map. If the outcome brought
 * health to 0, it is a death: "Event: <name>" (DD 4.1).
 */
export function continueEvent(content: Content, step: RunStep): RunStep {
  const { phase } = step.run;
  if (phase.kind !== 'eventResult') return step;
  const { result } = phase;
  if (step.run.health === 0) return die(content, step, { kind: 'event', event: result.event });
  return offerThenMap(
    step,
    [result.cards, ...result.queued].filter((cards) => cards.length > 0),
    'event',
    NO_CHANGES,
  );
}

/** The outcome a roll of 1–100 picks: each takes as many numbers as its chance, in order. */
function outcomeFor(outcomes: GameEvent['choices'][number]['outcomes'], roll: number): number {
  let top = 0;
  const index = outcomes.findIndex(({ chance }) => {
    top += chance;
    return roll <= top;
  });
  return index === -1 ? outcomes.length - 1 : index;
}
