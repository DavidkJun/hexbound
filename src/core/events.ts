import type { GameEvent } from '../data/schema';
import type { Content } from './content';
import type { Run } from './state';

/** Mystery events (DD 4.5 → Mystery), for the Mystery event screen. */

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
