import type { AnyEffect } from '../data/schema';
import { blessingOf, type Content } from './content';
import { offerCards } from './rewards';
import { pick } from './rng';
import type { CardOffers, Run } from './state';
import { withLevel, type RunStep } from './step';

/**
 * Blessings, and the effects that change the run outside a fight: a blessing's `onPickup` and
 * `levelStart` effects, and event outcomes (DD 4.5, data/README.md → Effects). The `fightStart`
 * and `turnStart` blessings are applied by the fight.
 */

/** A run step, and the card rewards its effects offered that are still to be shown. */
export interface Gained extends RunStep {
  readonly offers: CardOffers;
}

export function gainedFrom(step: RunStep): Gained {
  return { ...step, offers: [] };
}

/**
 * Applies the effects in order. Once health reaches 0 the rest are skipped. Effects that need a
 * fight do nothing here; the data check keeps them out of these lists.
 */
export function applyRunEffects(
  content: Content,
  gained: Gained,
  effects: readonly AnyEffect[],
): Gained {
  let next = gained;
  for (const effect of effects) {
    if (next.run.health === 0) break;
    next = applyRunEffect(content, next, effect);
  }
  return next;
}

function applyRunEffect(content: Content, gained: Gained, effect: AnyEffect): Gained {
  const { run } = gained;
  const set = (changed: Run): Gained => ({ ...gained, run: changed });
  switch (effect.type) {
    case 'heal':
      return set(healed(run, effect.amount));
    case 'loseHealth':
      return set({ ...run, health: Math.max(0, run.health - effect.amount) });
    case 'gainFood':
      return set(withLevel(run, { food: run.level.food + effect.amount }));
    case 'loseFood':
      return set(withLevel(run, { food: Math.max(0, run.level.food - effect.amount) }));
    case 'gainGold':
      return set({ ...run, gold: run.gold + effect.amount });
    case 'loseGold':
      return set({ ...run, gold: Math.max(0, run.gold - effect.amount) });
    case 'gainKey':
      return set({ ...run, keys: run.keys + effect.amount });
    case 'gainMaxHealth':
      // Health goes up by the same amount: 40 of 60 becomes 45 of 65 (DD 4.2).
      return set({
        ...run,
        maxHealth: run.maxHealth + effect.amount,
        health: run.health + effect.amount,
      });
    case 'cardReward': {
      const cards = offerCards(content, effect.rarity, gained.rng);
      const offers = cards.value.length > 0 ? [...gained.offers, cards.value] : gained.offers;
      return { ...gained, rng: cards.rng, offers };
    }
    case 'gainBlessing':
      return gainRandomBlessing(content, gained);
    case 'dealDamage':
    case 'gainBlock':
    case 'gainEnergy':
    case 'draw':
    case 'gainStrength':
    case 'applyFreeze':
    case 'applyChill':
    case 'exhaust':
      return gained;
  }
}

/** The blessings the player doesn't own yet, in the catalogue's order. */
export function unownedBlessings({ catalogue }: Content, run: Run): string[] {
  return [...catalogue.blessings.keys()].filter((id) => !run.blessings.includes(id));
}

/**
 * A random blessing the player doesn't own yet (a locked chest, `gainBlessing`). With every one
 * owned, it heals instead, like an empty shrine (DD 4.5 → Random blessing).
 */
export function gainRandomBlessing(content: Content, gained: Gained): Gained {
  const left = unownedBlessings(content, gained.run);
  if (left.length === 0) {
    return { ...gained, run: healed(gained.run, content.numbers.shrine.healWhenEmpty) };
  }
  const chosen = pick(gained.rng, left);
  return gainBlessing(content, { ...gained, rng: chosen.rng }, chosen.value);
}

/** Adds the blessing to the run. Its `onPickup` effects happen at once. */
export function gainBlessing(content: Content, gained: Gained, id: string): Gained {
  const blessing = blessingOf(content, id);
  const run = { ...gained.run, blessings: [...gained.run.blessings, id] };
  if (blessing.trigger !== 'onPickup') return { ...gained, run };
  return applyRunEffects(content, { ...gained, run }, blessing.effects);
}

/** The `levelStart` effects of the player's blessings, in the order they were gained. */
export function levelStartBlessings(content: Content, gained: Gained): Gained {
  let next = gained;
  for (const id of gained.run.blessings) {
    const blessing = blessingOf(content, id);
    if (blessing.trigger === 'levelStart') next = applyRunEffects(content, next, blessing.effects);
  }
  return next;
}

/** Health back, never above max health. */
export function healed(run: Run, amount: number): Run {
  return { ...run, health: Math.min(run.maxHealth, run.health + amount) };
}
