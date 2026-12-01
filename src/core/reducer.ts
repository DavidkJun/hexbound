import type { Content } from './content';
import { continueEvent, pickChoice } from './events';
import { endTurn, playCard } from './fight';
import type { Hex } from './hex';
import {
  beginLevel,
  cancelBoss,
  confirmBoss,
  go,
  inFight,
  leaveLocation,
  nextLevel,
  pickBlessing,
  pickCard,
  planRoute,
  restartLevel,
  retryLevel,
  skipReward,
  startRun,
  type RunStep,
} from './run';
import type { GameState } from './state';
import { buyCard, buyFood, removeCard, rest, takeBounty } from './village';

/**
 * Everything a screen can ask the game to do. An action that doesn't fit the current phase (see
 * `Phase` in state.ts) changes nothing.
 */
export type GameAction =
  /** Main menu or Run over: a new run on the first level. */
  | { readonly type: 'startRun' }
  /** Pause menu or Run over: back to the Main menu; the run is gone. */
  | { readonly type: 'quitToMenu' }
  /** Level intro: start the level. */
  | { readonly type: 'beginLevel' }
  /** Map: the steps to walk, each a neighbour of the one before, starting next to the player. */
  | { readonly type: 'planRoute'; readonly route: readonly Hex[] }
  /** Map: walk the planned route. */
  | { readonly type: 'go' }
  /** Boss confirm: fight the boss now, or stay. */
  | { readonly type: 'confirmBoss' }
  | { readonly type: 'cancelBoss' }
  /** Fight: play the card at this place in the hand, or end the turn. */
  | { readonly type: 'playCard'; readonly handIndex: number }
  | { readonly type: 'endTurn' }
  /** Reward (card reward, chest, locked chest): take one of the offered cards, or move on. */
  | { readonly type: 'pickCard'; readonly index: number }
  | { readonly type: 'skipReward' }
  /** Village: buy food, rest, buy the card at this place in the offer, remove the deck's card at
   * this place, take a bounty. */
  | { readonly type: 'buyFood' }
  | { readonly type: 'rest' }
  | { readonly type: 'buyCard'; readonly index: number }
  | { readonly type: 'removeCard'; readonly deckIndex: number }
  | { readonly type: 'takeBounty' }
  /** Village, or a shrine with nothing to offer: back to the map. */
  | { readonly type: 'leaveLocation' }
  /** Shrine: take the blessing at this place in the offer. */
  | { readonly type: 'pickBlessing'; readonly index: number }
  /** Mystery event: pick the choice at this place. Event result: move on. */
  | { readonly type: 'pickChoice'; readonly index: number }
  | { readonly type: 'continue' }
  /** Level complete: on to the next level's intro. */
  | { readonly type: 'nextLevel' }
  /** Death: spend a life and play the level again from its start. */
  | { readonly type: 'retryLevel' }
  /** Pause menu, after the confirm dialog: the same as a death, without dying. */
  | { readonly type: 'restartLevel' };

/** The whole game logic in one call: content + current state + player action = new state. */
export function reduce(content: Content, state: GameState, action: GameAction): GameState {
  if (action.type === 'startRun') return startRun(content, state);
  if (action.type === 'quitToMenu') return state.run ? { ...state, run: null } : state;
  if (!state.run) return state;

  const step: RunStep = { run: state.run, rng: state.rng };
  const next = act(content, step, action);
  return next === step ? state : { ...state, run: next.run, rng: next.rng };
}

function act(
  content: Content,
  step: RunStep,
  action: Exclude<GameAction, { type: 'startRun' | 'quitToMenu' }>,
): RunStep {
  switch (action.type) {
    case 'beginLevel':
      return beginLevel(content, step);
    case 'planRoute':
      return planRoute(step, action.route);
    case 'go':
      return go(content, step);
    case 'confirmBoss':
      return confirmBoss(content, step);
    case 'cancelBoss':
      return cancelBoss(step);
    case 'playCard':
      return inFight(content, step, (battle) => playCard(content, battle, action.handIndex));
    case 'endTurn':
      return inFight(content, step, (battle) => endTurn(content, battle));
    case 'pickCard':
      return pickCard(step, action.index);
    case 'skipReward':
      return skipReward(step);
    case 'leaveLocation':
      return leaveLocation(step);
    case 'pickBlessing':
      return pickBlessing(content, step, action.index);
    case 'buyFood':
      return buyFood(content, step);
    case 'rest':
      return rest(content, step);
    case 'buyCard':
      return buyCard(content, step, action.index);
    case 'removeCard':
      return removeCard(content, step, action.deckIndex);
    case 'takeBounty':
      return takeBounty(content, step);
    case 'pickChoice':
      return pickChoice(content, step, action.index);
    case 'continue':
      return continueEvent(content, step);
    case 'nextLevel':
      return nextLevel(content, step);
    case 'retryLevel':
      return retryLevel(content, step);
    case 'restartLevel':
      return restartLevel(content, step);
  }
}
