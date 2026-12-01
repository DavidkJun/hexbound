import { canPlay, intentOf, type FightState } from '../../core/fight';
import type { FightSource } from '../../core/state';
import { useGame } from '../../ui/game-context';
import { useOverlays } from '../../ui/overlays';
import { Placeholder } from '../placeholder/Placeholder';
import { topBarButtons } from '../placeholder/RunButtons';

/**
 * Fight (design/screens/fight.md). `fight.tutorial` is the tutorial fight, whose hints are
 * `content.catalogue.tutorial.hints`; showing them one at a time is UI-only.
 */
export function FightScreen({ fight, source }: { fight: FightState; source: FightSource }) {
  const { content } = useGame();
  const intent = intentOf(content, fight);
  return (
    <Placeholder
      name="FightScreen"
      state={{
        source,
        enemy: fight.enemy,
        intent: { ...intent, move: intent.move.id },
        player: fight.player,
        turn: fight.turn,
        modifiers: fight.modifiers,
        tutorial: fight.tutorial,
        piles: {
          draw: fight.drawPile.length,
          discard: fight.discard.length,
          exhausted: fight.exhausted.length,
        },
      }}
      buttons={[
        ...fight.hand.map((card, handIndex) => ({
          label: `playCard ${String(handIndex)}: ${card}`,
          action: { type: 'playCard', handIndex } as const,
          disabled: !canPlay(content, fight, handIndex),
        })),
        { label: 'endTurn', action: { type: 'endTurn' } },
        ...topBarButtons(useOverlays()),
      ]}
    />
  );
}
