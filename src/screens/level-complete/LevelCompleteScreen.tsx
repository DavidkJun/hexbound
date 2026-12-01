import type { LevelStats } from '../../core/state';
import { Placeholder } from '../placeholder/Placeholder';

/** Level complete: the level's fights, gold and cards taken. On to the next level's intro. */
export function LevelCompleteScreen({ stats }: { stats: LevelStats }) {
  return (
    <Placeholder
      name="LevelComplete"
      state={stats}
      buttons={[{ label: 'nextLevel', action: { type: 'nextLevel' } }]}
    />
  );
}
