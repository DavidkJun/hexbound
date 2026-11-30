import type { ComponentChildren } from 'preact';
import type { GameAction } from '../../core/reducer';
import { useGame } from '../../ui/game-context';
import './Placeholder.css';

/** A button of a placeholder screen: the action it sends, or a click for UI-only buttons. */
export interface PlaceholderButton {
  readonly label: string;
  readonly action?: GameAction;
  readonly onClick?: () => void;
  readonly disabled?: boolean;
}

/**
 * A stand-in until the UI / Level designer builds the real screen (#55, #56): the screen's name,
 * the state it reads, and a button per action. Labels are identifiers, not player text.
 */
export function Placeholder({
  name,
  state,
  buttons,
  children,
}: {
  name: string;
  state?: unknown;
  buttons: readonly PlaceholderButton[];
  children?: ComponentChildren;
}) {
  const { dispatch } = useGame();
  return (
    <section id={name} class="placeholder">
      <h2 class="placeholder-name">{name}</h2>
      {children}
      {state !== undefined && <pre class="placeholder-state">{JSON.stringify(state, null, 2)}</pre>}
      <div class="placeholder-buttons">
        {buttons.map(({ label, action, onClick, disabled = false }) => (
          <button
            key={label}
            type="button"
            class="placeholder-button"
            disabled={disabled}
            onClick={() => {
              if (action) dispatch(action);
              onClick?.();
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
