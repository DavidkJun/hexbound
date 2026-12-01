import type { Hex } from '../../core/hex';
import { villageServices } from '../../core/village';
import { useGame } from '../../ui/game-context';
import { useOverlays } from '../../ui/overlays';
import { Placeholder } from '../placeholder/Placeholder';
import { topBarButtons } from '../placeholder/RunButtons';

/**
 * Village. `villageServices` gives each service's price and why it is unavailable. Removing a card
 * opens the Deck view in removal mode, which sends removeCard with the card's place in the deck.
 */
export function VillageScreen({ at }: { at: Hex }) {
  const { state, content } = useGame();
  const overlays = useOverlays();
  if (!state.run) return null;
  const services = villageServices(content, state.run, at);
  return (
    <Placeholder
      name="VillageScreen"
      state={services}
      buttons={[
        {
          label: 'buyFood',
          action: { type: 'buyFood' },
          disabled: services.food.unavailable !== null,
        },
        { label: 'rest', action: { type: 'rest' }, disabled: services.rest.unavailable !== null },
        ...services.cards.map(({ card, unavailable }, index) => ({
          label: `buyCard ${String(index)}: ${card}`,
          action: { type: 'buyCard', index } as const,
          disabled: unavailable !== null,
        })),
        {
          label: 'removeCard (DeckView)',
          onClick: () => {
            overlays.open('removal');
          },
          disabled: services.removal.unavailable !== null,
        },
        {
          label: 'takeBounty',
          action: { type: 'takeBounty' },
          disabled: services.bounty.unavailable !== null,
        },
        { label: 'leaveLocation', action: { type: 'leaveLocation' } },
        ...topBarButtons(overlays),
      ]}
    />
  );
}
