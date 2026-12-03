import type { LevelMap, LocationType } from '../data/schema';
import type { FightModifiers, FightState } from './fight';
import type { Hex } from './hex';
import type { FightKind } from './rewards';
import { seedRng, type RngState } from './rng';

/** What a chest gives besides its gold, one of three, equally likely (DD 4.5). */
export type ChestBonus = 'cards' | 'food' | 'health';

/** The village services that work once per village per level (DD 4.3). Food has no limit. */
export interface VillageUse {
  readonly rest: boolean;
  readonly card: boolean;
  readonly removal: boolean;
}

/** What a location holds, chosen when the level is dealt (DD 4.3 → Dealing). */
export type LocationDetail =
  | { readonly kind: 'enemy'; readonly enemy: string }
  | { readonly kind: 'chest'; readonly gold: number; readonly bonus: ChestBonus }
  /** The commons for sale, and what has been used here this level. */
  | { readonly kind: 'village'; readonly cards: readonly string[]; readonly used: VillageUse }
  | { readonly kind: 'event'; readonly event: string }
  | { readonly kind: 'none' };

export interface Location {
  readonly at: Hex;
  readonly type: LocationType;
  readonly detail: LocationDetail;
  /** A resolved tile shows as visited and does nothing. A village never resolves. */
  readonly resolved: boolean;
  /** The detail has been within 2 steps of the player, so it is shown for the rest of the level. */
  readonly seen: boolean;
}

/** What the player did on a level, for the Level complete and Run over screens. */
export interface LevelStats {
  readonly fights: number;
  readonly gold: number;
  readonly cards: number;
}

export interface LevelState {
  readonly map: LevelMap;
  /** False until the player presses Start on the Level intro. */
  readonly started: boolean;
  readonly food: number;
  readonly playerAt: Hex;
  /** The planned steps still to walk, not counting the tile the player is on. */
  readonly route: readonly Hex[];
  /** Every tile the player has stood on this attempt, the start tile first, each once. */
  readonly visited: readonly Hex[];
  /** Fixed locations plus this attempt's deal into the map's slots. The boss is `map.boss`. */
  readonly locations: readonly Location[];
  /** The tile a village marked: winning its fight before the boss pays `bountyGold`. */
  readonly bounty: Hex | null;
  readonly modifiers: FightModifiers;
  readonly stats: LevelStats;
}

/** Where a fight came from: which rewards it gives, and which tile it resolves. */
export interface FightSource {
  readonly kind: FightKind;
  readonly at: Hex;
}

/** Signed changes to the run, already applied, for a screen to show. */
export interface Changes {
  readonly gold: number;
  readonly keys: number;
  readonly health: number;
  readonly maxHealth: number;
  readonly food: number;
  /** Blessings gained, by id. */
  readonly blessings: readonly string[];
}

/**
 * Which screen shows a reward: the card reward after a fight, a chest, or the cards an event or a
 * blessing offers with `cardReward`.
 */
export type RewardSource = FightKind | 'chest' | 'lockedChest' | 'event' | 'blessing';

/** Card rewards, each its own pick of 1 or skip. */
export type CardOffers = readonly (readonly string[])[];

/** What the player got. The changes are already applied; the cards are offered. */
export interface Reward extends Changes {
  readonly source: RewardSource;
  /** Gold from a bounty on this fight, included in `gold`. */
  readonly bounty: number;
  /** Take 1 or skip. Empty when there is no card to pick. */
  readonly cards: readonly string[];
  /** More card rewards from the same source, offered one after the other once this one is done. */
  readonly queued: CardOffers;
  /** Where the game goes once the player takes a card or moves on. */
  readonly then: 'map' | 'levelWon';
}

export type DeathCause =
  | { readonly kind: 'fight'; readonly enemy: string }
  | { readonly kind: 'starved' }
  | { readonly kind: 'lava' }
  | { readonly kind: 'event'; readonly event: string };

/** The score at the end of a run (DD 4.1): each part and the total. */
export interface Score {
  readonly levels: number;
  readonly health: number;
  readonly gold: number;
  readonly lives: number;
  readonly total: number;
}

/** An event's outcome after the player picked a choice (Event result screen). */
export interface EventResult {
  readonly event: string;
  readonly choice: number;
  readonly outcome: number;
  /** The roll, 1–100, that picked the outcome by its chance. */
  readonly roll: number;
  /** The cost paid and the outcome's effects together. */
  readonly changes: Changes;
  /** Cards a `cardReward` effect offers next; empty when there are none. */
  readonly cards: readonly string[];
  /** More card rewards after those, if the outcome gave more than one. */
  readonly queued: CardOffers;
}

/**
 * What the player is doing now. Each phase allows its own actions; see reducer.ts. The README's
 * "Screens and their state" says which screen shows each phase.
 */
export type Phase =
  | { readonly kind: 'map' }
  | { readonly kind: 'bossConfirm' }
  | { readonly kind: 'fight'; readonly fight: FightState; readonly source: FightSource }
  | { readonly kind: 'reward'; readonly reward: Reward }
  | { readonly kind: 'village'; readonly at: Hex }
  /** Pick 1 of `offer`. An empty offer means the player owns every blessing and got `heal`. */
  | {
      readonly kind: 'shrine';
      readonly at: Hex;
      readonly offer: readonly string[];
      readonly heal: number;
    }
  | { readonly kind: 'event'; readonly at: Hex; readonly event: string }
  | { readonly kind: 'eventResult'; readonly result: EventResult }
  | { readonly kind: 'levelWon'; readonly stats: LevelStats }
  /** Died with at least 1 life left: spend one to retry the level. */
  | { readonly kind: 'dead'; readonly cause: DeathCause }
  | {
      readonly kind: 'runOver';
      readonly won: boolean;
      readonly score: Score;
      /** How the run ended, when it was lost. */
      readonly cause: DeathCause | null;
    };

/** The run when the current level started, which a retry restores (DD 4.1). */
export interface LevelStart {
  readonly health: number;
  readonly maxHealth: number;
  readonly gold: number;
  readonly keys: number;
  readonly deck: readonly string[];
  readonly blessings: readonly string[];
  readonly seenEvents: readonly string[];
}

export interface Run {
  readonly health: number;
  readonly maxHealth: number;
  readonly gold: number;
  readonly keys: number;
  readonly lives: number;
  /** Card ids, one per card. */
  readonly deck: readonly string[];
  /** Blessing ids, in the order they were gained. */
  readonly blessings: readonly string[];
  /** Events the player has opened this run; a mystery never deals them again (DD 4.5). */
  readonly seenEvents: readonly string[];
  /** Index into the catalogue's levels. */
  readonly levelIndex: number;
  /** The first monster fight of a new run is the tutorial, once. */
  readonly tutorialDone: boolean;
  readonly levelStart: LevelStart;
  /** The levels cleared so far, added up. */
  readonly stats: LevelStats;
  readonly level: LevelState;
  readonly phase: Phase;
}

/** Everything that changes in a game. Screens read this and send actions; they never change it. */
export interface GameState {
  readonly seed: number;
  readonly rng: RngState;
  /** Null on the Main menu, before a run starts. */
  readonly run: Run | null;
}

export function createGame(seed: number): GameState {
  return { seed, rng: seedRng(seed), run: null };
}

export const NO_CHANGES: Changes = {
  gold: 0,
  keys: 0,
  health: 0,
  maxHealth: 0,
  food: 0,
  blessings: [],
};

export const NO_STATS: LevelStats = { fights: 0, gold: 0, cards: 0 };
