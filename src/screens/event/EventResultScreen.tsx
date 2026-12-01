import { eventOf } from '../../core/events';
import type { EventResult, Run } from '../../core/state';
import { Button } from '../../ui/Button';
import { useGame } from '../../ui/game-context';
import { ChangeRows, ScreenPanel } from '../../ui/ScreenPanel';
import { format, t } from '../../ui/text';

/** Event result: the outcome picked by `roll`, and what changed. Continue goes on. */
export function EventResultScreen({ run, result }: { run: Run; result: EventResult }) {
  const { content, dispatch } = useGame();
  const event = eventOf(content, result.event);
  const choice = event.choices[result.choice];
  const outcome = choice?.outcomes[result.outcome];
  return (
    <ScreenPanel
      id="EventResult"
      run={run}
      icon={{ type: 'mystery' }}
      title={event.name}
      subtitle={choice?.label ?? ''}
      actions={
        <Button
          id="ContinueButton"
          variant="primary"
          onClick={() => {
            dispatch({ type: 'continue' });
          }}
        >
          {t('event.continue')}
        </Button>
      }
    >
      {outcome && <p class="event-text">{outcome.text}</p>}
      {choice && choice.outcomes.length > 1 && (
        <p class="muted">{format(t('event.roll'), { roll: result.roll })}</p>
      )}
      <ChangeRows changes={result.changes} />
      {result.cards.length > 0 && <p class="muted">{t('event.cardsNext')}</p>}
    </ScreenPanel>
  );
}
