import type { Reward, Run } from '../../core/state';
import { Button } from '../../ui/Button';
import { GameCard } from '../../ui/GameCard';
import { useGame } from '../../ui/game-context';
import { ChangeRows, ScreenPanel } from '../../ui/ScreenPanel';
import { t } from '../../ui/text';

/**
 * Chest and Locked chest: what it held, already added. A chest's cards bonus and a locked chest's
 * rares are a card reward: take 1, or move on with skipReward ("Take").
 */
export function ChestScreen({ run, reward }: { run: Run; reward: Reward }) {
  const { dispatch } = useGame();
  const locked = reward.source === 'lockedChest';
  const hasCards = reward.cards.length > 0;
  return (
    <ScreenPanel
      id={locked ? 'LockedChest' : 'Chest'}
      run={run}
      icon={{ type: locked ? 'locked-chest' : 'chest' }}
      title={locked ? t('chest.lockedTitle') : t('chest.title')}
      subtitle={locked ? t('chest.lockedSubtitle') : t('chest.subtitle')}
      wide={hasCards}
      actions={
        <Button
          id="TakeButton"
          variant={hasCards ? 'secondary' : 'primary'}
          onClick={() => {
            dispatch({ type: 'skipReward' });
          }}
        >
          {hasCards ? t('chest.skipCards') : t('chest.take')}
        </Button>
      }
    >
      <ChangeRows changes={reward} />
      {hasCards && (
        <>
          <p class="screen-panel-subtitle">{t('reward.pick')}</p>
          <div class="card-row">
            {reward.cards.map((id, index) => (
              <GameCard
                key={id}
                id={id}
                domId={`RewardCard${String(index + 1)}`}
                onClick={() => {
                  dispatch({ type: 'pickCard', index });
                }}
              />
            ))}
          </div>
        </>
      )}
    </ScreenPanel>
  );
}
