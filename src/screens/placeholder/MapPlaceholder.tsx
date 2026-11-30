import { locationAt, pathTo, routeCost } from '../../core/map';
import type { Hex } from '../../core/hex';
import type { Run } from '../../core/state';
import { useGame } from '../../ui/game-context';
import { useOverlays } from '../../ui/overlays';
import { Placeholder } from './Placeholder';
import { topBarButtons } from './RunButtons';

/**
 * Until the map screen plans routes by clicking tiles (#55): one button per location and the boss,
 * which plans a shortest route there and walks it. Drawn right of the hex grid.
 */
export function MapPlaceholder({ run }: { run: Run }) {
  const { content, dispatch } = useGame();
  const { level } = run;
  const targets: { label: string; at: Hex }[] = [
    ...level.locations
      .filter(({ resolved }) => !resolved)
      .map(({ at, type }) => ({ label: `${type} ${at.join(',')}`, at })),
    { label: `boss ${level.map.boss.at.join(',')}`, at: level.map.boss.at },
  ];
  return (
    <div class="map-placeholder">
      <Placeholder
        name="MapPlaceholder"
        state={{
          health: `${String(run.health)}/${String(run.maxHealth)}`,
          food: level.food,
          gold: run.gold,
          keys: run.keys,
          lives: run.lives,
          blessings: run.blessings,
          bounty: level.bounty,
          modifiers: level.modifiers,
          route: routeCost(content, level),
          here: locationAt(level, level.playerAt)?.type ?? null,
        }}
        buttons={[
          ...targets.map(({ label, at }) => ({
            label,
            onClick: () => {
              dispatch({ type: 'planRoute', route: pathTo(level.playerAt, at) });
              dispatch({ type: 'go' });
            },
          })),
          ...topBarButtons(useOverlays()),
        ]}
      />
    </div>
  );
}
