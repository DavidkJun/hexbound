import type { LevelStats } from '../../core/state';
import { Button } from '../../ui/Button';
import { useGame } from '../../ui/game-context';
import { Row, ScreenPanel } from '../../ui/ScreenPanel';
import { t } from '../../ui/text';

/** Level complete: the level's fights, gold and cards taken. On to the next level's intro. */
export function LevelCompleteScreen({ stats }: { stats: LevelStats }) {
  const { state, dispatch } = useGame();
  return (
    <ScreenPanel
      id="LevelComplete"
      icon={{ type: 'boss' }}
      title={t('levelWon.title')}
      subtitle={state.run?.level.map.name ?? ''}
      actions={
        <Button
          id="NextLevelButton"
          variant="primary"
          onClick={() => {
            dispatch({ type: 'nextLevel' });
          }}
        >
          {t('levelWon.next')}
        </Button>
      }
    >
      <div class="stats">
        <Row label={t('stats.fights')} value={stats.fights} />
        <Row label={t('stats.gold')} value={stats.gold} />
        <Row label={t('stats.cards')} value={stats.cards} />
      </div>
    </ScreenPanel>
  );
}
