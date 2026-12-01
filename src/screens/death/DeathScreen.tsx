import type { DeathCause } from '../../core/state';
import { Button } from '../../ui/Button';
import { useGame } from '../../ui/game-context';
import { ScreenPanel } from '../../ui/ScreenPanel';
import { format, t } from '../../ui/text';
import { deathCauseText } from '../run-over/death-cause';

/** Death and retry: the cause, and the lives left (at least 1; with 0 the run is over instead). */
export function DeathScreen({ cause, lives }: { cause: DeathCause; lives: number }) {
  const { content, dispatch } = useGame();
  return (
    <ScreenPanel
      id="DeathScreen"
      icon={{ type: 'elite' }}
      title={t('death.title')}
      subtitle={deathCauseText(content, cause)}
      actions={
        <Button
          id="RetryButton"
          variant="primary"
          onClick={() => {
            dispatch({ type: 'retryLevel' });
          }}
        >
          {t('death.retry')}
        </Button>
      }
    >
      <p class="screen-panel-subtitle">
        {format(lives === 1 ? t('death.livesOne') : t('death.lives'), { lives })}
      </p>
    </ScreenPanel>
  );
}
