import type { ComponentChildren } from 'preact';
import './Button.css';

/** The `Button` component in Figma → Foundations: primary for the screen's main action. */
export function Button({
  id,
  variant = 'secondary',
  disabled = false,
  onClick,
  children,
}: {
  id?: string;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  onClick: () => void;
  children: ComponentChildren;
}) {
  return (
    <button
      {...(id === undefined ? {} : { id })}
      type="button"
      class={`button button-${variant}`}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
