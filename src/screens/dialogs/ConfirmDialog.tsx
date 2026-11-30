import { Placeholder, type PlaceholderButton } from '../placeholder/Placeholder';

/**
 * Confirm dialog (design/screens.md → Confirm dialog), drawn over the screen below it. The boss
 * tile uses it with confirmBoss / cancelBoss, Restart level with restartLevel.
 */
export function ConfirmDialog({
  name,
  confirm,
  cancel,
}: {
  name: string;
  confirm: PlaceholderButton;
  cancel: PlaceholderButton;
}) {
  return (
    <div class="placeholder-overlay">
      <Placeholder name={name} buttons={[cancel, confirm]} />
    </div>
  );
}
