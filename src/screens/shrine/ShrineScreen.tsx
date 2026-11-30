import type { Phase } from '../../core/state';
import { useGame } from '../../ui/game-context';
import { Placeholder } from '../placeholder/Placeholder';

type ShrinePhase = Extract<Phase, { kind: 'shrine' }>;

/** Shrine: pick 1 of the offered blessings, no skip. An empty offer healed `heal`: Continue. */
export function ShrineScreen({ phase }: { phase: ShrinePhase }) {
  const { content } = useGame();
  const offer = phase.offer.map((id) => content.catalogue.blessings.get(id));
  return (
    <Placeholder
      name="ShrineScreen"
      state={{ offer, heal: phase.heal }}
      buttons={
        phase.offer.length === 0
          ? [{ label: 'leaveLocation', action: { type: 'leaveLocation' } }]
          : phase.offer.map((id, index) => ({
              label: `pickBlessing ${String(index)}: ${id}`,
              action: { type: 'pickBlessing', index } as const,
            }))
      }
    />
  );
}
