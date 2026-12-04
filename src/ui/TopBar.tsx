import type { ComponentChildren } from 'preact';
import type { Run } from '../core/state';
import { Button } from './Button';
import { layout, rectStyle, tokens } from './design';
import { useGame } from './game-context';
import { hasIcon, Icon } from './Icon';
import { useOverlays } from './overlays';
import { format, t } from './text';
import './TopBar.css';

/** A blessing slot's hover text: its name and what it does. */
function blessingTitle(name: string, text: string): string {
  return text ? `${name}: ${text}` : name;
}

/** At most 4 blessing slots; from 5 blessings the 4th is "+N" (design/screens.md → TopBar). */
const BLESSING_SLOTS = 4;

/**
 * Always on screen during a run (design/screens.md → TopBar): the Figma auto-layout, so a chip grows
 * with its number and LevelName stays centred between BlessingsRow and DeckButton.
 */
export function TopBar({ run }: { run: Run }) {
  const { content } = useGame();
  const overlays = useOverlays();
  const blessings = run.blessings.map((id) => {
    const blessing = content.catalogue.blessings.get(id);
    return { id, name: blessing?.name ?? id, text: blessing?.text ?? '' };
  });
  const shown =
    blessings.length > BLESSING_SLOTS ? blessings.slice(0, BLESSING_SLOTS - 1) : blessings;
  const hidden = blessings.slice(shown.length);

  return (
    <div id="TopBar" class="top-bar" style={rectStyle(layout.MapScreen.TopBar)}>
      <Chip id="HealthChip" icon="res-health" color="var(--color-resource-health)">
        {run.health}/{run.maxHealth}
      </Chip>
      <Chip
        id="FoodChip"
        icon="res-food"
        color="var(--color-resource-food)"
        danger={run.level.food === 0}
      >
        {run.level.food}
      </Chip>
      <Chip id="GoldChip" icon="res-gold" color="var(--color-resource-gold)">
        {run.gold}
      </Chip>
      <Chip id="LivesChip" icon="res-lives" color="var(--color-resource-lives)">
        {run.lives}
      </Chip>
      <Chip id="KeysChip" icon="res-key" color="var(--color-resource-key)">
        {run.keys}
      </Chip>
      <div id="BlessingsRow" class="blessings-row">
        {shown.map(({ id, name, text }) => (
          <span key={id} class="blessing-slot" title={blessingTitle(name, text)}>
            {hasIcon(`blessing-${id}`) ? (
              <Icon name={`blessing-${id}`} size={tokens.size.icon.badge} />
            ) : (
              name.charAt(0)
            )}
          </span>
        ))}
        {hidden.length > 0 && (
          <span
            class="blessing-slot blessing-more"
            title={hidden.map(({ name, text }) => blessingTitle(name, text)).join('\n')}
          >
            +{hidden.length}
          </span>
        )}
      </div>
      <div class="top-bar-spacer" />
      <div id="LevelName" class="level-name">
        {run.level.map.name}
      </div>
      <div class="top-bar-spacer" />
      <Button
        id="DeckButton"
        onClick={() => {
          overlays.open('deck');
        }}
      >
        {format(t('topBar.deck'), { count: run.deck.length })}
      </Button>
      <Button
        id="MenuButton"
        onClick={() => {
          overlays.open('pause');
        }}
      >
        {t('topBar.menu')}
      </Button>
    </div>
  );
}

function Chip({
  id,
  icon,
  color,
  danger = false,
  children,
}: {
  id: string;
  icon: string;
  color: string;
  danger?: boolean;
  children: ComponentChildren;
}) {
  return (
    <div id={id} class="chip">
      <Icon name={icon} size={tokens.size.icon.sm} color={color} />
      <span class={danger ? 'chip-value chip-danger' : 'chip-value'}>{children}</span>
    </div>
  );
}
