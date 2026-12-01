import type { Phase, Run } from '../../core/state';
import { Button } from '../../ui/Button';
import { useGame } from '../../ui/game-context';
import { Row, ScreenPanel } from '../../ui/ScreenPanel';
import { t } from '../../ui/text';
import { deathCauseText } from './death-cause';

type RunOverPhase = Extract<Phase, { kind: 'runOver' }>;

/** Run over / score: won or lost, the score breakdown (DD 4.1), the run's stats. */
export function RunOverScreen({ phase, run }: { phase: RunOverPhase; run: Run }) {
  const { content, dispatch } = useGame();
  const { score } = phase;
  return (
    <ScreenPanel
      id="RunOver"
      icon={{ type: phase.won ? 'boss' : 'elite' }}
      title={phase.won ? t('runOver.won') : t('runOver.lost')}
      subtitle={
        phase.cause ? deathCauseText(content, phase.cause) : phase.won ? t('runOver.wonText') : ''
      }
      actions={
        <>
          <Button
            id="QuitToMenuButton"
            onClick={() => {
              dispatch({ type: 'quitToMenu' });
            }}
          >
            {t('runOver.menu')}
          </Button>
          <Button
            id="NewRunButton"
            variant="primary"
            onClick={() => {
              dispatch({ type: 'startRun' });
            }}
          >
            {t('runOver.newRun')}
          </Button>
        </>
      }
    >
      <div class="stats">
        <Row label={t('score.levels')} value={score.levels} />
        <Row label={t('score.health')} value={score.health} />
        <Row label={t('score.gold')} value={score.gold} />
        <Row label={t('score.lives')} value={score.lives} />
        <Row label={t('score.total')} value={score.total} tone="total" />
      </div>
      <div class="stats">
        <Row label={t('stats.fights')} value={run.stats.fights} />
        <Row label={t('stats.gold')} value={run.stats.gold} />
        <Row label={t('stats.cards')} value={run.stats.cards} />
      </div>
    </ScreenPanel>
  );
}
