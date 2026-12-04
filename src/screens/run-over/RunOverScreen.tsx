import type { Phase, Run } from '../../core/state';
import { Button } from '../../ui/Button';
import { useGame } from '../../ui/game-context';
import { Row, ScreenPanel } from '../../ui/ScreenPanel';
import { format, t } from '../../ui/text';
import { deathCauseText } from './death-cause';

type RunOverPhase = Extract<Phase, { kind: 'runOver' }>;

/** Run over / score: won or lost, the score breakdown (DD 4.1), the run's stats. */
export function RunOverScreen({ phase, run }: { phase: RunOverPhase; run: Run }) {
  const { content, dispatch } = useGame();
  const { score } = phase;
  const per = content.numbers.score;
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
        <ScoreRow text={t('score.levels')} points={score.levels} per={per.perLevelCleared} />
        <ScoreRow text={t('score.health')} points={score.health} per={per.perHealth} />
        <ScoreRow text={t('score.gold')} points={score.gold} per={per.perGold} />
        <ScoreRow text={t('score.lives')} points={score.lives} per={per.perLifeLeft} />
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

/** A score part: how many, times the points each (DD 4.1), and the points it adds. */
function ScoreRow({ text, points, per }: { text: string; points: number; per: number }) {
  return <Row label={format(text, { count: points / per, per })} value={points} />;
}
