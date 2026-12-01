import type { Reward } from '../../core/state';
import { Placeholder } from '../placeholder/Placeholder';

/**
 * Chest and Locked chest: what it held, already added. A chest's cards bonus and a locked chest's
 * rares are a card reward: take 1, or move on with skipReward ("Take").
 */
export function ChestScreen({ reward }: { reward: Reward }) {
  return (
    <Placeholder
      name={reward.source === 'lockedChest' ? 'LockedChest' : 'Chest'}
      state={reward}
      buttons={[
        ...reward.cards.map((card, index) => ({
          label: `pickCard ${String(index)}: ${card}`,
          action: { type: 'pickCard', index } as const,
        })),
        { label: 'skipReward', action: { type: 'skipReward' } },
      ]}
    />
  );
}
