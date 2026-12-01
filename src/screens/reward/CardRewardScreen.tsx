import type { Reward, Run } from '../../core/state';
import { Button } from '../../ui/Button';
import { GameCard } from '../../ui/GameCard';
import { useGame } from '../../ui/game-context';
import { format, t } from '../../ui/text';
import { TopBar } from '../../ui/TopBar';
import './CardRewardScreen.css';

/**
 * Card reward after a fight or an event's `cardReward` (design/screens.md → Card reward): what was
 * won, then take 1 of the cards or skip.
 */
export function CardRewardScreen({ run, reward }: { run: Run; reward: Reward }) {
  const { dispatch } = useGame();
  const won = [
    reward.gold > 0 && format(t('reward.gold'), { gold: reward.gold }),
    reward.bounty > 0 && format(t('reward.bounty'), { gold: reward.bounty }),
    reward.keys > 0 && format(t('reward.keys'), { keys: reward.keys }),
    reward.health > 0 && format(t('reward.health'), { health: reward.health }),
  ].filter((line) => line !== false);

  return (
    <div id="CardReward" class="screen reward-screen">
      <TopBar run={run} />
      <div class="reward-body">
        <h1 class="reward-title">
          {reward.source === 'event' || reward.source === 'blessing'
            ? t('reward.titleEvent')
            : t('reward.titleFight')}
        </h1>
        {won.length > 0 && <p class="reward-won">{won.join(' · ')}</p>}
        {reward.cards.length > 0 ? (
          <>
            <p class="muted">{t('reward.pick')}</p>
            <div class="reward-cards">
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
        ) : (
          <p class="muted">{t('reward.noCards')}</p>
        )}
        <Button
          id="SkipRewardButton"
          onClick={() => {
            dispatch({ type: 'skipReward' });
          }}
        >
          {reward.cards.length > 0 ? t('reward.skip') : t('reward.continue')}
        </Button>
      </div>
    </div>
  );
}
