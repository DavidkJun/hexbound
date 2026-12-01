import { cardOf } from '../../core/content';
import { useGame } from '../../ui/game-context';
import { useOverlays } from '../../ui/overlays';
import { Placeholder } from '../placeholder/Placeholder';

/**
 * Deck view overlay: every card in the deck, grouped by family. In removal mode (Village → Remove a
 * card), picking a card sends removeCard with its place in `run.deck`.
 */
export function DeckView({ removing }: { removing: boolean }) {
  const { state, content } = useGame();
  const overlays = useOverlays();
  const run = state.run;
  if (!run) return null;
  return (
    <div class="placeholder-overlay">
      <Placeholder
        name="DeckView"
        state={run.deck.map((id) => `${id} (${cardOf(content, id).family})`)}
        buttons={[
          ...(removing
            ? run.deck.map((id, deckIndex) => ({
                label: `removeCard ${String(deckIndex)}: ${id}`,
                action: { type: 'removeCard', deckIndex } as const,
                onClick: overlays.close,
              }))
            : []),
          { label: 'Close', onClick: overlays.close },
        ]}
      />
    </div>
  );
}
