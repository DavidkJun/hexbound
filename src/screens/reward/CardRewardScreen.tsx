import type { Reward } from '../../core/state';
import { Placeholder } from '../placeholder/Placeholder';

/** Card reward after a fight or an event's `cardReward`: take 1 of the cards, or skip. */
export function CardRewardScreen({ reward }: { reward: Reward }) {
  return (
    <Placeholder
      name="CardReward"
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
