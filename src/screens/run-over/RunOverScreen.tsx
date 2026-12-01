import type { Phase, Run } from '../../core/state';
import { Placeholder } from '../placeholder/Placeholder';

type RunOverPhase = Extract<Phase, { kind: 'runOver' }>;

/** Run over / score: won or lost, the score breakdown, the run's stats. */
export function RunOverScreen({ phase, run }: { phase: RunOverPhase; run: Run }) {
  return (
    <Placeholder
      name="RunOver"
      state={{ won: phase.won, cause: phase.cause, score: phase.score, stats: run.stats }}
      buttons={[
        { label: 'startRun', action: { type: 'startRun' } },
        { label: 'quitToMenu', action: { type: 'quitToMenu' } },
      ]}
    />
  );
}
