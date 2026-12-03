import type { Content } from './content';
import { sameHex, type Hex } from './hex';
import { locationAt } from './map';
import { pick } from './rng';
import type { Run, VillageUse } from './state';
import { counted, withLevel, type RunStep } from './step';

/**
 * The village (DD 4.5 → Village): what it offers and what is available now, for the Village
 * screen, and the actions that use it.
 */

/** Why a service can't be used now. */
export type Unavailable =
  'gold' | 'used' | 'fullHealth' | 'smallestDeck' | 'bountyActive' | 'noBountyTarget';

export interface Service {
  readonly price: number;
  /** Null when the player can use it now. */
  readonly unavailable: Unavailable | null;
}

export interface VillageServices {
  /** `amount` food per purchase, as often as the player likes. */
  readonly food: Service & { readonly amount: number };
  /** `health` back (never above max), and Rested for the next fight. Once per village per level. */
  readonly rest: Service & { readonly health: number };
  /** The commons for sale. One of them, once per village per level. */
  readonly cards: readonly (Service & { readonly card: string })[];
  /** Remove a card from the deck. Once per village per level. */
  readonly removal: Service;
  /** Free. Marks an unresolved monster or elite tile; winning it before the boss pays `gold`. */
  readonly bounty: Service & { readonly gold: number };
}

export function villageServices(content: Content, run: Run, at: Hex): VillageServices {
  const { village, bountyGold } = content.numbers;
  const detail = locationAt(run.level, at)?.detail;
  const used = detail?.kind === 'village' ? detail.used : { rest: true, card: true, removal: true };
  const forSale = detail?.kind === 'village' ? detail.cards : [];
  const afford = (price: number) => (run.gold < price ? 'gold' : null);
  const target = bountyTargets(run).length > 0;

  return {
    food: {
      price: village.foodPrice,
      amount: village.foodAmount,
      unavailable: afford(village.foodPrice),
    },
    rest: {
      price: village.restPrice,
      health: village.restHealth,
      unavailable: used.rest
        ? 'used'
        : run.health >= run.maxHealth
          ? 'fullHealth'
          : afford(village.restPrice),
    },
    cards: forSale.map((card) => ({
      card,
      price: village.cardPrice,
      unavailable: used.card ? 'used' : afford(village.cardPrice),
    })),
    removal: {
      price: village.removalPrice,
      unavailable: used.removal
        ? 'used'
        : run.deck.length <= village.smallestDeck
          ? 'smallestDeck'
          : afford(village.removalPrice),
    },
    bounty: {
      price: 0,
      gold: bountyGold,
      unavailable: run.level.bounty ? 'bountyActive' : target ? null : 'noBountyTarget',
    },
  };
}

/** Buy food: `foodAmount` food for `foodPrice` gold, as often as the player likes. */
export function buyFood(content: Content, step: RunStep): RunStep {
  return useService(content, step, ({ food }, run) =>
    food.unavailable
      ? null
      : withLevel({ ...run, gold: run.gold - food.price }, { food: run.level.food + food.amount }),
  );
}

/** Rest: health back, never above max, and Rested for the next fight. Once per village per level. */
export function rest(content: Content, step: RunStep): RunStep {
  return useService(content, step, ({ rest: service }, run, at) => {
    if (service.unavailable) return null;
    const rested = withLevel(run, { modifiers: { ...run.level.modifiers, rested: true } });
    return markUsed(
      {
        ...rested,
        gold: run.gold - service.price,
        health: Math.min(run.maxHealth, run.health + service.health),
      },
      at,
      'rest',
    );
  });
}

/** Buy the card at this place in the offer. Once per village per level. */
export function buyCard(content: Content, step: RunStep, index: number): RunStep {
  return useService(content, step, ({ cards }, run, at) => {
    const offer = cards[index];
    if (!offer || offer.unavailable) return null;
    const bought = counted({ ...run, deck: [...run.deck, offer.card] }, { cards: 1 });
    return markUsed({ ...bought, gold: run.gold - offer.price }, at, 'card');
  });
}

/** Remove the deck's card at this place. Once per village per level, never below the smallest deck. */
export function removeCard(content: Content, step: RunStep, deckIndex: number): RunStep {
  return useService(content, step, ({ removal }, run, at) => {
    if (removal.unavailable || run.deck[deckIndex] === undefined) return null;
    const deck = run.deck.filter((_, i) => i !== deckIndex);
    return markUsed({ ...run, deck, gold: run.gold - removal.price }, at, 'removal');
  });
}

/**
 * Take a bounty: one unresolved monster or elite tile on this level, chosen at random. Winning that
 * fight before the boss fight pays `bountyGold` (DD 4.5 → Bounty).
 */
export function takeBounty(content: Content, step: RunStep): RunStep {
  const { run } = step;
  if (run.phase.kind !== 'village') return step;
  if (villageServices(content, run, run.phase.at).bounty.unavailable) return step;
  const targets = bountyTargets(run);
  if (targets.length === 0) return step;
  const marked = pick(step.rng, targets);
  return { run: withLevel(run, { bounty: marked.value }), rng: marked.rng };
}

/** In the village, the service's change to the run, or null if it can't be used now. */
function useService(
  content: Content,
  step: RunStep,
  use: (services: VillageServices, run: Run, at: Hex) => Run | null,
): RunStep {
  const { run } = step;
  if (run.phase.kind !== 'village') return step;
  const { at } = run.phase;
  const used = use(villageServices(content, run, at), run, at);
  return used ? { ...step, run: used } : step;
}

function markUsed(run: Run, at: Hex, service: keyof VillageUse): Run {
  const locations = run.level.locations.map((location) =>
    sameHex(location.at, at) && location.detail.kind === 'village'
      ? {
          ...location,
          detail: { ...location.detail, used: { ...location.detail.used, [service]: true } },
        }
      : location,
  );
  return withLevel(run, { locations });
}

function bountyTargets(run: Run): Hex[] {
  return run.level.locations
    .filter(({ type, resolved }) => (type === 'monster' || type === 'elite') && !resolved)
    .map(({ at }) => at);
}
