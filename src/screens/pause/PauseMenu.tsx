import { useState } from 'preact/hooks';
import { useGame } from '../../ui/game-context';
import { useOverlays } from '../../ui/overlays';
import { ConfirmDialog } from '../dialogs/ConfirmDialog';
import { Placeholder } from '../placeholder/Placeholder';

/** Pause menu overlay: resume, Restart level (confirm first; not with 0 lives), quit to the menu. */
export function PauseMenu() {
  const { state } = useGame();
  const overlays = useOverlays();
  const [confirming, setConfirming] = useState(false);
  const lives = state.run?.lives ?? 0;
  if (confirming) {
    return (
      <ConfirmDialog
        name="RestartConfirm"
        cancel={{
          label: 'Cancel',
          onClick: () => {
            setConfirming(false);
          },
        }}
        confirm={{
          label: 'restartLevel',
          action: { type: 'restartLevel' },
          onClick: overlays.close,
        }}
      />
    );
  }
  return (
    <div class="placeholder-overlay">
      <Placeholder
        name="PauseMenu"
        state={{ lives }}
        buttons={[
          { label: 'Resume', onClick: overlays.close },
          {
            label: 'Restart level',
            onClick: () => {
              setConfirming(true);
            },
            disabled: lives === 0,
          },
          { label: 'quitToMenu', action: { type: 'quitToMenu' }, onClick: overlays.close },
        ]}
      />
    </div>
  );
}
