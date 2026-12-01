import { useState } from 'preact/hooks';
import { Button } from '../../ui/Button';
import { layout, tokens } from '../../ui/design';
import { useGame } from '../../ui/game-context';
import { format, t } from '../../ui/text';

const rects = layout.FightScreen;
const GAP = tokens.space.lg;

/** Where a hint goes: its top edge, or `above` a y, with its bottom edge a gap above it. */
type Place = { left: number; top: number } | { left: number; above: number };

function placeStyle(place: Place) {
  return 'top' in place
    ? { left: `${place.left}px`, top: `${place.top}px` }
    : { left: `${place.left}px`, bottom: `${tokens.size.screen.height - place.above + GAP}px` };
}

/**
 * Each hint sits next to the element it explains, in this order (data/tutorial/tutorial.json), and
 * never over the hand or the button it points at.
 */
const HINTS: readonly { key: 'intent' | 'energy' | 'block' | 'endTurn'; place: Place }[] = [
  {
    key: 'intent',
    place: { left: rects.EnemyIntent.x + rects.EnemyIntent.w + GAP, top: rects.EnemyIntent.y },
  },
  {
    key: 'energy',
    place: { left: rects.EnergyOrb.x + rects.EnergyOrb.w + GAP, above: rects.Hand.y },
  },
  { key: 'block', place: { left: rects.Hand.x, above: rects.Hand.y } },
  { key: 'endTurn', place: { left: rects.EndTurnButton.x - 160, above: rects.EndTurnButton.y } },
];

/** Tutorial hints in the first fight, one at a time (design/screens.md → Tutorial hints). */
export function TutorialHints() {
  const { content } = useGame();
  const [index, setIndex] = useState(0);
  const hints = content.catalogue.tutorial?.hints;
  const hint = HINTS[index];
  if (!hints || !hint) return null;
  const last = index === HINTS.length - 1;
  return (
    <div id="TutorialHint" class="tutorial-hint" style={placeStyle(hint.place)}>
      <p>{hints[hint.key]}</p>
      <div class="tutorial-hint-buttons">
        <span class="muted">
          {format(t('tutorial.progress'), { hint: index + 1, hints: HINTS.length })}
        </span>
        <Button
          onClick={() => {
            setIndex(index + 1);
          }}
        >
          {last ? t('tutorial.done') : t('tutorial.next')}
        </Button>
      </div>
    </div>
  );
}
