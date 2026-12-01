import { useState } from 'preact/hooks';
import { enemyOf } from '../../core/content';
import { areNeighbours, distance, sameHex, type Hex } from '../../core/hex';
import { locationAt, routeCost, type StepCost } from '../../core/map';
import type { LevelState, Run } from '../../core/state';
import { terrainAt } from '../../core/terrain';
import type { LocationType } from '../../data/schema';
import { Button } from '../../ui/Button';
import { layout, rectStyle, tokens } from '../../ui/design';
import { useGame } from '../../ui/game-context';
import { format, t } from '../../ui/text';
import { TopBar } from '../../ui/TopBar';
import { HEX_HALF_HEIGHT, tileCentre } from './hex-layout';
import { HexGrid, LocationIcon } from './HexGrid';
import { detailText, locationName } from './map-text';
import './MapScreen.css';

/** TileTooltip sits at `(tx + 84, ty + 4)` (map.md); it is at most 280 wide. */
const TOOLTIP = { x: 84, y: 4, maxWidth: 280 };

const LEGEND: readonly (LocationType | 'boss')[] = [
  'monster',
  'elite',
  'chest',
  'locked-chest',
  'village',
  'shrine',
  'mystery',
  'boss',
];

/**
 * The route the click makes (map.md → Route planning): a tile next to the player or the last step
 * is added, the last step again removes it, anything else is ignored.
 */
function clickRoute(level: LevelState, hex: Hex): readonly Hex[] | null {
  const { route } = level;
  const last = route.at(-1) ?? level.playerAt;
  if (route.length > 0 && sameHex(hex, last)) return route.slice(0, -1);
  return areNeighbours(hex, last) ? [...route, hex] : null;
}

/** The tooltip shows only on tiles with something on them: a location, the start, the boss or a hazard. */
function hasSomething(level: LevelState, hex: Hex): boolean {
  return (
    locationAt(level, hex) !== undefined ||
    sameHex(hex, level.map.start) ||
    sameHex(hex, level.map.boss.at) ||
    terrainAt(level.map, hex) !== 'normal'
  );
}

/** The map screen, design/screens/map.md. */
export function MapScreen({ run }: { run: Run }) {
  const { content, dispatch } = useGame();
  const { level } = run;
  const [selected, setSelected] = useState<Hex | null>(null);
  const [hovered, setHovered] = useState<Hex | null>(null);
  const cost = routeCost(content, level);

  return (
    <div id="MapScreen" class="screen">
      <TopBar run={run} />
      <div id="MapArea" style={rectStyle(layout.MapScreen.MapArea)} />
      <HexGrid
        level={level}
        steps={cost.steps}
        onTile={(hex) => {
          setSelected(hex);
          const route = clickRoute(level, hex);
          if (route) dispatch({ type: 'planRoute', route });
        }}
        onHover={setHovered}
      />
      {hovered && hasSomething(level, hovered) && <TileTooltip level={level} hex={hovered} />}
      <aside id="SidePanel" class="side-panel" style={rectStyle(layout.MapScreen.SidePanel)}>
        <BossPanel level={level} />
        <RouteSummary level={level} steps={cost.steps} food={cost.food} health={cost.health} />
        <TileDetails level={level} hex={selected} />
        <Legend />
      </aside>
    </div>
  );
}

function BossPanel({ level }: { level: LevelState }) {
  const { content } = useGame();
  const boss = enemyOf(content, level.map.boss.enemy);
  return (
    <section id="BossPanel" class="panel">
      <h2 class="boss-name">{format(t('map.boss'), { name: boss.name })}</h2>
      {boss.signature && <p class="muted">{boss.signature.text}</p>}
    </section>
  );
}

function RouteSummary({
  level,
  steps,
  food,
  health,
}: {
  level: LevelState;
  steps: readonly StepCost[];
  food: number;
  health: number;
}) {
  const { dispatch } = useGame();
  const planned = steps.length > 0;
  const slow = steps.some((step) => step.food > 1);
  const runsOut = steps.findIndex((step) => step.health > 0);
  const passes = level.route.flatMap((hex) => {
    if (sameHex(hex, level.map.boss.at)) return [locationName('boss')];
    const location = locationAt(level, hex);
    return location && !location.resolved ? [locationName(location.type)] : [];
  });

  return (
    <section id="RouteSummary" class="panel">
      <h3 class="panel-title">{t('route.title')}</h3>
      {planned ? (
        <>
          <p>
            {format(steps.length === 1 ? t('route.costOne') : t('route.cost'), {
              steps: steps.length,
              food,
            })}
            {slow && ` ${t('route.slowNote')}`}
          </p>
          <p class="route-food">
            {format(t('route.foodAfter'), {
              left: Math.max(0, level.food - food),
              food: level.food,
            })}
          </p>
          {runsOut !== -1 && (
            <p class="danger">{format(t('route.foodRunsOut'), { step: runsOut + 1, health })}</p>
          )}
          {passes.length > 0 && (
            <p class="muted">{format(t('route.passes'), { list: passes.join(', ') })}</p>
          )}
        </>
      ) : (
        <p class="muted">{t('route.empty')}</p>
      )}
      <div class="route-actions">
        <Button
          id="GoButton"
          variant="primary"
          disabled={!planned}
          onClick={() => {
            dispatch({ type: 'go' });
          }}
        >
          {t('route.go')}
        </Button>
        <Button
          id="ClearRouteButton"
          disabled={!planned}
          onClick={() => {
            dispatch({ type: 'planRoute', route: [] });
          }}
        >
          {t('route.clear')}
        </Button>
      </div>
    </section>
  );
}

/** The type, distance, terrain and seen details of a tile, for TileDetails and TileTooltip. */
function useTileFacts(level: LevelState, hex: Hex) {
  const { content } = useGame();
  const location = locationAt(level, hex);
  const isBoss = sameHex(hex, level.map.boss.at);
  const terrain = terrainAt(level.map, hex);
  const title = isBoss
    ? locationName('boss')
    : location
      ? locationName(location.type)
      : terrain === 'normal'
        ? t('tile.empty')
        : t(`terrainName.${terrain}`);
  const step = level.route.findIndex((at) => sameHex(at, hex));
  const away = distance(level.playerAt, hex);
  const where =
    away === 0
      ? t('tile.here')
      : step === -1
        ? format(away === 1 ? t('tile.awayOne') : t('tile.away'), { steps: away })
        : format(t('tile.step'), { step: step + 1, steps: level.route.length });
  let detail: string | null = null;
  if (isBoss) detail = enemyOf(content, level.map.boss.enemy).name;
  else if (location?.resolved) detail = t('tile.resolved');
  else if (location) detail = location.seen ? detailText(content, location) : t('tile.hidden');
  return {
    title,
    where,
    detail,
    terrain: terrain === 'normal' ? null : t(`terrainInfo.${terrain}`),
  };
}

function TileDetails({ level, hex }: { level: LevelState; hex: Hex | null }) {
  const { modifiers } = level;
  return (
    <section id="TileDetails" class="panel">
      {hex ? <TileFacts level={level} hex={hex} /> : <p class="muted">{t('tile.hint')}</p>}
      {modifiers.chilled && <p class="chilled">{t('map.chilled')}</p>}
      {modifiers.rested && <p class="rested">{t('map.rested')}</p>}
    </section>
  );
}

function TileFacts({ level, hex }: { level: LevelState; hex: Hex }) {
  const facts = useTileFacts(level, hex);
  return (
    <>
      <h3 class="panel-title">
        {facts.title} ({hex.join(',')})
      </h3>
      <p>{facts.where}</p>
      {facts.detail && <p>{facts.detail}</p>}
      {facts.terrain && <p class="muted">{facts.terrain}</p>}
    </>
  );
}

/** Next to the hovered tile; on the left when it would leave MapArea (map.md → TileTooltip). */
function TileTooltip({ level, hex }: { level: LevelState; hex: Hex }) {
  const facts = useTileFacts(level, hex);
  const grid = layout.MapScreen.HexGrid;
  const area = layout.MapScreen.MapArea;
  const { x, y } = tileCentre(hex);
  const tileLeft = grid.x + x - tokens.size.hex.radius;
  const top = grid.y + y - HEX_HALF_HEIGHT + TOOLTIP.y;
  const flip = tileLeft + TOOLTIP.x + TOOLTIP.maxWidth > area.x + area.w;
  const style = flip
    ? { right: `${tokens.size.screen.width - tileLeft + TOOLTIP.y}px`, top: `${top}px` }
    : { left: `${tileLeft + TOOLTIP.x}px`, top: `${top}px` };
  return (
    <div id="TileTooltip" class="tile-tooltip" style={style}>
      <strong>
        {facts.title} · {facts.where}
      </strong>
      {facts.detail && <span>{facts.detail}</span>}
      {facts.terrain && <span class="muted">{facts.terrain}</span>}
    </div>
  );
}

function Legend() {
  return (
    <section id="Legend" class="panel">
      <h3 class="panel-title">{t('map.legend')}</h3>
      <div class="legend-items">
        {LEGEND.map((type) => (
          <span key={type} class="legend-item">
            <svg width={24} height={24} viewBox="0 0 36 36">
              <LocationIcon type={type} x={-28} y={-16} />
            </svg>
            {locationName(type)}
          </span>
        ))}
      </div>
    </section>
  );
}
