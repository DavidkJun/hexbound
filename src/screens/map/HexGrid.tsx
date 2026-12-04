import type { StepCost } from '../../core/map';
import { allHexes, distance, hexKey, sameHex, type Hex } from '../../core/hex';
import type { LevelState } from '../../core/state';
import { terrainAt } from '../../core/terrain';
import { layout, rectStyle, tokens } from '../../ui/design';
import { useGame } from '../../ui/game-context';
import { Icon } from '../../ui/Icon';
import { t } from '../../ui/text';
import { HEX_CORNERS, HEX_HALF_HEIGHT, tileCentre } from './hex-layout';
import { detailText } from './map-text';
import './HexGrid.css';

const RADIUS = tokens.size.hex.radius;
const LOCATION = tokens.size.icon.location;
const GLYPH = tokens.size.icon.glyph;
const TOKEN = tokens.size.token.player;
const BADGE = tokens.size.badge.step;
const LABEL_HEIGHT = tokens.size.label.height;
/** Details show within 2 steps of the player (DD 4.3); farther tiles are drawn dimmed. */
const SIGHT = 2;

/** Offsets inside a tile's bounding box, from map.md → Dynamic elements. */
const AT = {
  location: { x: 28, y: 16 },
  label: { y: 54 },
  token: { x: 32, y: 26 },
  badge: { x: 64, y: 6 },
};

/**
 * All 63 tiles of the map (design/screens/map.md): terrain, location icons, the planned route, the
 * player. `onTile` gets the clicks; `onHover` the tile under the pointer, for the tooltip.
 */
export function HexGrid({
  level,
  steps,
  onTile,
  onHover,
}: {
  level: LevelState;
  steps: readonly StepCost[];
  onTile: (hex: Hex) => void;
  onHover: (hex: Hex | null) => void;
}) {
  const rect = layout.MapScreen.HexGrid;
  const { map, playerAt } = level;
  const firstShort = steps.findIndex((step) => step.health > 0);
  return (
    <svg
      id="HexGrid"
      class="hex-grid"
      style={rectStyle(rect)}
      viewBox={`0 0 ${rect.w} ${rect.h}`}
      data-land={map.land}
      onMouseLeave={() => {
        onHover(null);
      }}
    >
      {allHexes().map((hex) => (
        <Tile
          key={hexKey(hex)}
          hex={hex}
          level={level}
          far={distance(hex, playerAt) > SIGHT}
          onTile={onTile}
          onHover={onHover}
        />
      ))}
      <g id="TileLabels" class="tile-labels">
        {allHexes().map((hex) => (
          <TileLabel
            key={hexKey(hex)}
            hex={hex}
            level={level}
            far={distance(hex, playerAt) > SIGHT}
          />
        ))}
      </g>
      <g id="RoutePreview" class="route-preview">
        {steps.map((step, i) => (
          <RouteStep
            key={`${hexKey(step.at)}-${i}`}
            at={step.at}
            number={i + 1}
            short={firstShort !== -1 && i >= firstShort}
          />
        ))}
      </g>
      <PlayerToken at={playerAt} chilled={level.modifiers.chilled} />
    </svg>
  );
}

function Tile({
  hex,
  level,
  far,
  onTile,
  onHover,
}: {
  hex: Hex;
  level: LevelState;
  far: boolean;
  onTile: (hex: Hex) => void;
  onHover: (hex: Hex | null) => void;
}) {
  const { map } = level;
  const { x, y } = tileCentre(hex);
  const top = { x: x - RADIUS, y: y - HEX_HALF_HEIGHT };
  const terrain = terrainAt(map, hex);
  const colours = tokens.color.land[map.land];
  const location = level.locations.find((l) => sameHex(l.at, hex));
  const isBoss = sameHex(map.boss.at, hex);
  const isStart = sameHex(map.start, hex);
  const visited = location?.resolved === true || level.visited.some((v) => sameHex(v, hex));

  return (
    <g
      class="hex"
      data-hex={hexKey(hex)}
      opacity={far ? tokens.opacity['far-tile'] : 1}
      onClick={() => {
        onTile(hex);
      }}
      onMouseEnter={() => {
        onHover(hex);
      }}
    >
      <polygon
        class="hex-tile"
        transform={`translate(${x} ${y})`}
        points={HEX_CORNERS}
        fill={terrain === 'normal' ? colours.ground : colours.hazard}
      />
      {visited && <VisitedDot x={x} y={y} />}
      {isBoss && <LocationIcon type="boss" x={top.x} y={top.y} />}
      {isStart && !location && <LocationIcon type="start" x={top.x} y={top.y} />}
      {location && !location.resolved && <LocationIcon type={location.type} x={top.x} y={top.y} />}
      {level.bounty && sameHex(level.bounty, hex) && <BountyRing x={top.x} y={top.y} />}
    </g>
  );
}

/** The `LocationIcon` component: a circle in `color.location.<type>` with a 22 px icon. */
export function LocationIcon({
  type,
  x,
  y,
  size = LOCATION,
}: {
  type: string;
  x: number;
  y: number;
  size?: number;
}) {
  const light = type === 'start' || type === 'locked-chest';
  const scale = size / LOCATION;
  const left = x + AT.location.x;
  const top = y + AT.location.y;
  const glyph = GLYPH * scale;
  return (
    <g class="location-icon">
      <circle
        cx={left + size / 2}
        cy={top + size / 2}
        r={size / 2 - 1}
        fill={`var(--color-location-${type})`}
        stroke="var(--color-text-primary)"
        stroke-width={2}
      />
      <Icon
        name={`loc-${type}`}
        size={glyph}
        x={left + (size - glyph) / 2}
        y={top + (size - glyph) / 2}
        color={light ? 'var(--color-text-inverse)' : 'var(--color-text-primary)'}
      />
    </g>
  );
}

/**
 * A dark pill under the icon: the terrain marker or the detail label (map.md → Tile label). Drawn
 * above every tile and as wide as 2 tiles, so a long name is never cut off by its tile's edge.
 */
function TileLabel({ hex, level, far }: { hex: Hex; level: LevelState; far: boolean }) {
  const { content } = useGame();
  const terrain = terrainAt(level.map, hex);
  const location = level.locations.find((l) => sameHex(l.at, hex));
  const marker = terrain === 'normal' ? null : t(`terrain.${terrain}`);
  const detail =
    !marker && location?.seen && !location.resolved ? detailText(content, location) : null;
  const text = marker ?? detail;
  if (text === null) return null;
  const { x, y } = tileCentre(hex);
  return (
    <foreignObject
      x={x - 2 * RADIUS}
      y={y - HEX_HALF_HEIGHT + AT.label.y}
      width={4 * RADIUS}
      height={LABEL_HEIGHT}
      opacity={far ? tokens.opacity['far-tile'] : 1}
    >
      <div class="tile-label-row">
        <span class="tile-label">{text}</span>
      </div>
    </foreignObject>
  );
}

/** The tile a village's bounty marked (G-29): a gold ring around its location icon. */
function BountyRing({ x, y }: { x: number; y: number }) {
  return (
    <circle
      class="bounty-ring"
      cx={x + AT.location.x + LOCATION / 2}
      cy={y + AT.location.y + LOCATION / 2}
      r={LOCATION / 2 + tokens.stroke.route}
      stroke-width={tokens.stroke.token}
    />
  );
}

function VisitedDot({ x, y }: { x: number; y: number }) {
  return <circle class="visited-dot" cx={x} cy={y} r={tokens.size.dot.visited / 2} />;
}

function RouteStep({ at, number, short }: { at: Hex; number: number; short: boolean }) {
  const { x, y } = tileCentre(at);
  const inset = (RADIUS - tokens.size.route.inset) / RADIUS;
  const colour = short ? 'var(--color-accent-danger)' : 'var(--color-accent-primary)';
  const badgeX = x - RADIUS + AT.badge.x + BADGE / 2;
  const badgeY = y - HEX_HALF_HEIGHT + AT.badge.y + BADGE / 2;
  return (
    <g class="route-step">
      <polygon
        transform={`translate(${x} ${y}) scale(${inset})`}
        points={HEX_CORNERS}
        fill="none"
        stroke={colour}
        stroke-width={tokens.stroke.route / inset}
      />
      <circle cx={badgeX} cy={badgeY} r={BADGE / 2} fill={colour} />
      <text class="route-step-number" x={badgeX} y={badgeY}>
        {number}
      </text>
    </g>
  );
}

function PlayerToken({ at, chilled }: { at: Hex; chilled: boolean }) {
  const { x, y } = tileCentre(at);
  const left = x - RADIUS + AT.token.x;
  const top = y - HEX_HALF_HEIGHT + AT.token.y;
  const badge = tokens.size.icon.badge;
  const xs = tokens.size.icon.xs;
  /** The badge overlaps the token's top-right corner by 4 px (map.md → Chilled badge). */
  const badgeX = left + TOKEN - 4 + badge / 2;
  const badgeY = top + 4 - badge / 2;
  return (
    <g id="PlayerToken" class="player-token">
      <circle
        cx={left + TOKEN / 2}
        cy={top + TOKEN / 2}
        r={TOKEN / 2}
        fill="var(--color-accent-primary)"
        stroke="var(--color-text-primary)"
        stroke-width={tokens.stroke.token}
      />
      {chilled && (
        <g class="chilled-badge">
          <circle cx={badgeX} cy={badgeY} r={badge / 2} fill="var(--color-label-bg)" />
          <Icon
            name="kw-chill"
            size={xs}
            x={badgeX - xs / 2}
            y={badgeY - xs / 2}
            color="var(--color-keyword-chill)"
          />
        </g>
      )}
    </g>
  );
}
