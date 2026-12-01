import type { ComponentChildren } from 'preact';
import type { Changes, Run } from '../core/state';
import { useGame } from './game-context';
import { t } from './text';
import { Icon } from './Icon';
import { TopBar } from './TopBar';
import './ScreenPanel.css';

/**
 * The one layout every location and run-flow screen shares (Finish brief, D2): a centred panel with
 * an icon, a title, a line under it, the content and the actions. `run` adds the TopBar, for the
 * screens design/screens.md lists under "Always on screen".
 */
export function ScreenPanel({
  id,
  run,
  icon,
  title,
  subtitle,
  wide = false,
  actions,
  children,
}: {
  id: string;
  run?: Run;
  icon?: { type: string };
  title: string;
  subtitle?: string;
  wide?: boolean;
  actions?: ComponentChildren;
  children?: ComponentChildren;
}) {
  return (
    <div id={id} class="screen">
      {run && <TopBar run={run} />}
      <div class={run ? 'panel-area panel-area-below-bar' : 'panel-area'}>
        <section class={wide ? 'screen-panel screen-panel-wide' : 'screen-panel'}>
          <header class="screen-panel-header">
            {icon && <LocationBadge type={icon.type} />}
            <h1 class="screen-panel-title">{title}</h1>
            {subtitle && <p class="screen-panel-subtitle">{subtitle}</p>}
          </header>
          {children}
          {actions && <footer class="screen-panel-actions">{actions}</footer>}
        </section>
      </div>
    </div>
  );
}

/** The map's location icon outside the map: a circle in `color.location.<type>` with its icon. */
export function LocationBadge({ type, size = 56 }: { type: string; size?: number }) {
  const light = type === 'start' || type === 'locked-chest';
  return (
    <span
      class="location-badge"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        background: `var(--color-location-${type})`,
      }}
    >
      <Icon
        name={`loc-${type}`}
        size={size * 0.6}
        color={light ? 'var(--color-text-inverse)' : 'var(--color-text-primary)'}
      />
    </span>
  );
}

/** A label and a value on one line, for stats, rewards and the score. */
export function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: ComponentChildren;
  tone?: 'gain' | 'loss' | 'total';
}) {
  return (
    <div class={tone ? `stat-row stat-${tone}` : 'stat-row'}>
      <span>{label}</span>
      <span class="stat-value">{value}</span>
    </div>
  );
}

/** What a reward or an event changed, one row per resource that moved. */
export function ChangeRows({ changes }: { changes: Changes }) {
  const { content } = useGame();
  const rows: { label: string; amount: number }[] = [
    { label: t('change.gold'), amount: changes.gold },
    { label: t('change.food'), amount: changes.food },
    { label: t('change.health'), amount: changes.health },
    { label: t('change.maxHealth'), amount: changes.maxHealth },
    { label: t('change.keys'), amount: changes.keys },
  ].filter(({ amount }) => amount !== 0);
  const blessings = changes.blessings.map((id) => content.catalogue.blessings.get(id)?.name ?? id);
  if (rows.length === 0 && blessings.length === 0) return null;
  return (
    <div class="stats">
      {rows.map(({ label, amount }) => (
        <Row
          key={label}
          label={label}
          value={amount > 0 ? `+${String(amount)}` : String(amount)}
          tone={amount > 0 ? 'gain' : 'loss'}
        />
      ))}
      {blessings.map((name) => (
        <Row key={name} label={t('change.blessing')} value={name} tone="gain" />
      ))}
    </div>
  );
}
