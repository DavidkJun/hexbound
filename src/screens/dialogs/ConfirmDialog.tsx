import { useEffect } from 'preact/hooks';
import { Button } from '../../ui/Button';
import { useGame } from '../../ui/game-context';
import type { PlaceholderButton } from '../placeholder/Placeholder';
import './ConfirmDialog.css';

/**
 * Confirm dialog (design/screens.md → Confirm dialog), drawn over the screen below it. The boss
 * tile uses it with confirmBoss / cancelBoss, Restart level with restartLevel. Esc cancels, Enter
 * confirms.
 */
export function ConfirmDialog({
  name,
  title,
  text,
  confirm,
  cancel,
}: {
  name: string;
  title?: string;
  text?: string;
  confirm: PlaceholderButton;
  cancel: PlaceholderButton;
}) {
  const { dispatch } = useGame();
  const press = (button: PlaceholderButton) => {
    if (button.action) dispatch(button.action);
    button.onClick?.();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') press(cancel);
      if (event.key === 'Enter') press(confirm);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  });

  return (
    <div class="dialog-backdrop">
      <div id={name} class="dialog" role="dialog" aria-modal="true">
        {title && <h2 class="dialog-title">{title}</h2>}
        {text && <p class="dialog-text">{text}</p>}
        <div class="dialog-buttons">
          <Button
            onClick={() => {
              press(cancel);
            }}
          >
            {cancel.label}
          </Button>
          <Button
            variant="primary"
            disabled={confirm.disabled ?? false}
            onClick={() => {
              press(confirm);
            }}
          >
            {confirm.label}
          </Button>
        </div>
      </div>
    </div>
  );
}
