import { useMemo, useState } from 'preact/hooks';
import type { Run } from './core/state';
import { ChestScreen } from './screens/chest/ChestScreen';
import { DeathScreen } from './screens/death/DeathScreen';
import { DeckView } from './screens/deck/DeckView';
import { ConfirmDialog } from './screens/dialogs/ConfirmDialog';
import { EventResultScreen } from './screens/event/EventResultScreen';
import { MysteryEventScreen } from './screens/event/MysteryEventScreen';
import { FightScreen } from './screens/fight/FightScreen';
import { LevelCompleteScreen } from './screens/level-complete/LevelCompleteScreen';
import { LevelIntroScreen } from './screens/level-intro/LevelIntroScreen';
import { MapScreen } from './screens/map/MapScreen';
import { MainMenu } from './screens/menu/MainMenu';
import { PauseMenu } from './screens/pause/PauseMenu';
import { MapPlaceholder } from './screens/placeholder/MapPlaceholder';
import { CardRewardScreen } from './screens/reward/CardRewardScreen';
import { RunOverScreen } from './screens/run-over/RunOverScreen';
import { ShrineScreen } from './screens/shrine/ShrineScreen';
import { VillageScreen } from './screens/village/VillageScreen';
import { BuildInfo } from './ui/BuildInfo';
import { useGame } from './ui/game-context';
import { OverlayContext, type Overlay, type Overlays } from './ui/overlays';

/**
 * Picks the screen for the current game state: the Main menu before a run, then the screen of the
 * run's phase (README → Screens and their state). `exampleMap`: the game plays the example files,
 * because there is no real level file yet.
 */
export function App({ exampleMap }: { exampleMap: boolean }) {
  const { state } = useGame();
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const overlays = useMemo<Overlays>(
    () => ({
      current: overlay,
      open: setOverlay,
      close: () => {
        setOverlay(null);
      },
    }),
    [overlay],
  );
  const { run } = state;
  return (
    <OverlayContext.Provider value={overlays}>
      {run ? <RunScreen run={run} /> : <MainMenu />}
      {run && (overlay === 'deck' || overlay === 'removal') && (
        <DeckView removing={overlay === 'removal'} />
      )}
      {run && overlay === 'pause' && <PauseMenu />}
      <BuildInfo seed={state.seed} exampleMap={exampleMap} />
    </OverlayContext.Provider>
  );
}

/** The screen for each phase of a run. */
function RunScreen({ run }: { run: Run }) {
  const { phase, level } = run;
  switch (phase.kind) {
    case 'map':
      return level.started ? (
        <>
          <MapScreen level={level} />
          <MapPlaceholder run={run} />
        </>
      ) : (
        <LevelIntroScreen map={level.map} />
      );
    case 'bossConfirm':
      return (
        <>
          <MapScreen level={level} />
          <ConfirmDialog
            name="BossConfirm"
            cancel={{ label: 'cancelBoss', action: { type: 'cancelBoss' } }}
            confirm={{ label: 'confirmBoss', action: { type: 'confirmBoss' } }}
          />
        </>
      );
    case 'fight':
      return <FightScreen fight={phase.fight} source={phase.source} />;
    case 'reward':
      return phase.reward.source === 'chest' || phase.reward.source === 'lockedChest' ? (
        <ChestScreen reward={phase.reward} />
      ) : (
        <CardRewardScreen reward={phase.reward} />
      );
    case 'village':
      return <VillageScreen at={phase.at} />;
    case 'shrine':
      return <ShrineScreen phase={phase} />;
    case 'event':
      return <MysteryEventScreen event={phase.event} />;
    case 'eventResult':
      return <EventResultScreen result={phase.result} />;
    case 'levelWon':
      return <LevelCompleteScreen stats={phase.stats} />;
    case 'dead':
      return <DeathScreen cause={phase.cause} lives={run.lives} />;
    case 'runOver':
      return <RunOverScreen phase={phase} run={run} />;
  }
}
