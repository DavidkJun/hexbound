import { cardOf } from '../../core/content';
import type { Card } from '../../data/schema';
import { Button } from '../../ui/Button';
import { tokens } from '../../ui/design';
import { GameCard } from '../../ui/GameCard';
import { useGame } from '../../ui/game-context';
import { Icon } from '../../ui/Icon';
import { useOverlays } from '../../ui/overlays';
import { format, t } from '../../ui/text';
import '../dialogs/ConfirmDialog.css';
import './DeckView.css';

const FAMILIES: readonly Card['family'][] = ['weapon', 'spell', 'armour', 'item'];

/**
 * Deck view overlay: every card in the deck, grouped by family. In removal mode (Village → Remove a
 * card), picking a card sends removeCard with its place in `run.deck`.
 */
export function DeckView({ removing }: { removing: boolean }) {
  const { state, content, dispatch } = useGame();
  const overlays = useOverlays();
  const run = state.run;
  if (!run) return null;
  const cards = run.deck.map((id, deckIndex) => ({ id, deckIndex, card: cardOf(content, id) }));
  return (
    <div class="dialog-backdrop">
      <div id="DeckView" class="dialog deck-view" role="dialog" aria-modal="true">
        <header class="deck-view-header">
          <h2 class="dialog-title">
            {removing
              ? format(t('deck.removeTitle'), { gold: content.numbers.village.removalPrice })
              : format(t('deck.title'), { count: run.deck.length })}
          </h2>
          {removing && <p class="dialog-text">{t('deck.removeText')}</p>}
        </header>
        <div class="deck-view-families">
          {FAMILIES.map((family) => {
            const ofFamily = cards.filter(({ card }) => card.family === family);
            if (ofFamily.length === 0) return null;
            return (
              <section key={family}>
                <h3 class="deck-family">
                  <Icon
                    name={`family-${family}`}
                    size={tokens.size.icon.sm}
                    color={`var(--color-card-${family})`}
                  />
                  {family} ({ofFamily.length})
                </h3>
                <div class="deck-cards">
                  {ofFamily.map(({ id, deckIndex }) => (
                    <GameCard
                      key={deckIndex}
                      id={id}
                      {...(removing
                        ? {
                            onClick: () => {
                              dispatch({ type: 'removeCard', deckIndex });
                              overlays.close();
                            },
                          }
                        : {})}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        <div class="dialog-buttons">
          <Button id="CloseDeckButton" onClick={overlays.close}>
            {removing ? t('deck.cancel') : t('deck.close')}
          </Button>
        </div>
      </div>
    </div>
  );
}
