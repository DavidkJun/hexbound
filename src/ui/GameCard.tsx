import { cardOf } from '../core/content';
import { tokens } from './design';
import { useGame } from './game-context';
import { Icon } from './Icon';
import './GameCard.css';

/**
 * The `Card` component in Figma → Foundations (140 × 196): cost, name, art box in the family colour,
 * rules text, and the family icon and label (colour is never the only signal).
 */
export function GameCard({
  id,
  domId,
  playable = true,
  onClick,
}: {
  id: string;
  domId?: string;
  playable?: boolean;
  onClick?: () => void;
}) {
  const { content } = useGame();
  const card = cardOf(content, id);
  const family = `var(--color-card-${card.family})`;
  return (
    <button
      {...(domId === undefined ? {} : { id: domId })}
      type="button"
      class={playable ? 'game-card' : 'game-card game-card-unplayable'}
      style={{ borderColor: family }}
      disabled={!playable || onClick === undefined}
      onClick={onClick}
    >
      <span class="game-card-header">
        <span class="game-card-cost">{card.cost}</span>
        <span class="game-card-name">{card.name}</span>
      </span>
      <span class="game-card-art" style={{ background: family }} />
      <span class="game-card-rules">{card.text}</span>
      <span class="game-card-family">
        <Icon name={`family-${card.family}`} size={tokens.size.icon.xs} color={family} />
        {card.family}
      </span>
    </button>
  );
}
