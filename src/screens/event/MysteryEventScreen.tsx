import { eventChoices, eventOf } from '../../core/events';
import { useGame } from '../../ui/game-context';
import { Placeholder } from '../placeholder/Placeholder';

/**
 * Mystery event: its text and choices. `eventChoices` says why a choice is unavailable: "cost" or
 * "wouldKill" ("Would kill you").
 */
export function MysteryEventScreen({ event }: { event: string }) {
  const { state, content } = useGame();
  if (!state.run) return null;
  const { name, text } = eventOf(content, event);
  const choices = eventChoices(content, state.run, event);
  return (
    <Placeholder
      name="MysteryEvent"
      state={{ name, text, choices }}
      buttons={[
        ...choices.map(({ choice, unavailable }, index) => ({
          label: `pickChoice ${String(index)}: ${choice.label}`,
          action: { type: 'pickChoice', index } as const,
          disabled: unavailable !== null,
        })),
        // TODO(P2, #53): only until pickChoice works, so a run never gets stuck here.
        { label: 'leaveLocation', action: { type: 'leaveLocation' } },
      ]}
    />
  );
}
