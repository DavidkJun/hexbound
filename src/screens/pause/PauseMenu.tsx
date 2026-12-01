import { useState } from 'preact/hooks';
import { Button } from '../../ui/Button';
import { useGame } from '../../ui/game-context';
import { useOverlays } from '../../ui/overlays';
import { ConfirmDialog } from '../dialogs/ConfirmDialog';
import { t } from '../../ui/text';
import '../dialogs/ConfirmDialog.css';
import './PauseMenu.css';

/** Pause menu overlay: resume, Restart level (confirm first; not with 0 lives, G-06), quit. */
export function PauseMenu() {
  const { state, dispatch } = useGame();
  const overlays = useOverlays();
  const [confirming, setConfirming] = useState(false);
  const lives = state.run?.lives ?? 0;
  if (confirming) {
    return (
      <ConfirmDialog
        name="RestartConfirm"
        title={t('pause.restartTitle')}
        text={t('pause.restartText')}
        cancel={{
          label: t('pause.cancel'),
          onClick: () => {
            setConfirming(false);
          },
        }}
        confirm={{
          label: t('pause.restart'),
          action: { type: 'restartLevel' },
          onClick: overlays.close,
        }}
      />
    );
  }
  return (
    <div class="dialog-backdrop">
      <div id="PauseMenu" class="dialog pause-menu" role="dialog" aria-modal="true">
        <h2 class="dialog-title">{t('pause.title')}</h2>
        <Button id="ResumeButton" variant="primary" onClick={overlays.close}>
          {t('pause.resume')}
        </Button>
        <Button
          id="RestartButton"
          disabled={lives === 0}
          onClick={() => {
            setConfirming(true);
          }}
        >
          {t('pause.restartLevel')}
        </Button>
        {lives === 0 && <span class="reason">{t('pause.noLives')}</span>}
        <Button
          id="QuitButton"
          onClick={() => {
            dispatch({ type: 'quitToMenu' });
            overlays.close();
          }}
        >
          {t('pause.quit')}
        </Button>
      </div>
    </div>
  );
}
