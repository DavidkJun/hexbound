import type { Content } from './content';
import { locationAt } from './map';
import type { Hex } from './hex';
import type { Run } from './state';

/** What a village offers and what is available now (DD 4.5 → Village), for the Village screen. */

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
  const target = run.level.locations.some(
    ({ type, resolved }) => (type === 'monster' || type === 'elite') && !resolved,
  );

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
