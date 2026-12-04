import type { AnyEffect } from '../../data/schema';
import { format, t } from '../../ui/text';

/** What one event effect gives, e.g. "+30 gold" (DD 4.5 → Mystery). Fight effects never occur. */
function effectText(effect: AnyEffect): string | null {
  switch (effect.type) {
    case 'heal':
      return format(t('effect.heal'), { amount: effect.amount });
    case 'loseHealth':
      return format(t('effect.loseHealth'), { amount: effect.amount });
    case 'gainFood':
      return format(t('effect.gainFood'), { amount: effect.amount });
    case 'loseFood':
      return format(t('effect.loseFood'), { amount: effect.amount });
    case 'gainGold':
      return format(t('effect.gainGold'), { amount: effect.amount });
    case 'loseGold':
      return format(t('effect.loseGold'), { amount: effect.amount });
    case 'gainKey':
      return format(t(effect.amount === 1 ? 'effect.gainKeyOne' : 'effect.gainKey'), {
        amount: effect.amount,
      });
    case 'gainMaxHealth':
      return format(t('effect.gainMaxHealth'), { amount: effect.amount });
    case 'cardReward':
      return t(effect.rarity === 'rare' ? 'effect.cardRare' : 'effect.cardCommon');
    case 'gainBlessing':
      return t('effect.gainBlessing');
    case 'dealDamage':
    case 'gainBlock':
    case 'gainEnergy':
    case 'draw':
    case 'gainStrength':
    case 'applyFreeze':
    case 'applyChill':
    case 'exhaust':
      return null;
  }
}

/** All of an outcome's effects in a few words, or "Nothing" when it has none. */
export function outcomeText(effects: readonly AnyEffect[]): string {
  const parts = effects.map(effectText).filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(', ') : t('effect.nothing');
}
