import type { ComponentChildren } from 'preact';
import { enemyOf } from '../../core/content';
import { canPlay, intentOf, type FightState, type Side } from '../../core/fight';
import type { FightSource, Run } from '../../core/state';
import type { Effect } from '../../data/schema';
import { Button } from '../../ui/Button';
import { layout, rectStyle, tokens } from '../../ui/design';
import { GameCard } from '../../ui/GameCard';
import { useGame } from '../../ui/game-context';
import { Icon } from '../../ui/Icon';
import { format, t } from '../../ui/text';
import { TopBar } from '../../ui/TopBar';
import { TutorialHints } from './TutorialHints';
import './FightScreen.css';
import { HitNumbers, useHits } from './HitFeedback';

const rects = layout.FightScreen;

/** The icon for an effect, for an intent's extra effects. */
const EFFECT_ICONS: Partial<Record<Effect['type'], string>> = {
  dealDamage: 'intent-attack',
  gainBlock: 'intent-block',
  gainStrength: 'intent-buff',
  applyChill: 'kw-chill',
  applyFreeze: 'kw-freeze',
  draw: 'kw-draw',
  exhaust: 'kw-exhaust',
  gainEnergy: 'res-energy',
  heal: 'res-health',
  loseHealth: 'res-health',
};

/** Fight, design/screens/fight.md. Every element sits at its layout.json rect. */
export function FightScreen({
  run,
  fight,
  source,
}: {
  run: Run;
  fight: FightState;
  source: FightSource;
}) {
  const { content, dispatch } = useGame();
  const enemy = enemyOf(content, fight.enemy.id);
  const playable = fight.hand.map((_, i) => canPlay(content, fight, i));
  const stuck = fight.outcome === 'ongoing' && !playable.some(Boolean);
  const enemyHits = useHits(fight.enemy.health);
  const playerHits = useHits(run.health);

  return (
    <div id="FightScreen" class="screen">
      <TopBar run={run} />
      <Modifiers fight={fight} />
      <div id="TurnCounter" class="turn-counter" style={rectStyle(rects.TurnCounter)}>
        {format(t('fight.turn'), { turn: fight.turn })}
      </div>

      <EnemyIntent fight={fight} />
      <div
        key={`enemy-${String(enemyHits.damage)}`}
        id="EnemySprite"
        class={enemyHits.damage > 0 ? 'sprite sprite-hit' : 'sprite'}
        style={rectStyle(rects.EnemySprite)}
      >
        <Icon
          name={`loc-${enemy.kind === 'normal' ? 'monster' : enemy.kind}`}
          size={120}
          color="var(--color-text-muted)"
        />
      </div>
      <HitNumbers id="EnemyHits" hits={enemyHits.hits} rect={rects.EnemySprite} />
      <div
        id="EnemyName"
        class="enemy-name"
        style={{
          left: `${rects.EnemyName.x + rects.EnemyName.w / 2}px`,
          top: `${rects.EnemyName.y}px`,
        }}
      >
        {enemy.name}
      </div>
      <HealthBar
        id="EnemyHealthBar"
        textId="EnemyHealthText"
        health={fight.enemy.health}
        max={fight.enemy.maxHealth}
      />
      {fight.enemy.block > 0 && (
        <BlockChip id="EnemyBlock" block={fight.enemy.block} align="right" />
      )}
      <StatusRow id="EnemyStatus" side={fight.enemy} frozen={fight.enemy.frozen} centred />
      {source.kind === 'boss' && enemy.signature && (
        <div id="BossSignature" class="boss-signature" style={rectStyle(rects.BossSignature)}>
          {enemy.signature.text}
        </div>
      )}

      <div
        key={`player-${String(playerHits.damage)}`}
        id="PlayerSprite"
        class={playerHits.damage > 0 ? 'sprite sprite-hit' : 'sprite'}
        style={rectStyle(rects.PlayerSprite)}
      >
        <span class="muted">{t('fight.wayfarer')}</span>
      </div>
      <HitNumbers id="PlayerHits" hits={playerHits.hits} rect={rects.PlayerSprite} />
      <HealthBar
        id="PlayerHealthBar"
        textId="PlayerHealthText"
        health={run.health}
        max={run.maxHealth}
      />
      {fight.player.block > 0 && <BlockChip id="PlayerBlock" block={fight.player.block} />}
      <StatusRow id="PlayerStatus" side={fight.player} frozen={false} />

      <div id="EnergyOrb" class="energy-orb" style={rectStyle(rects.EnergyOrb)}>
        <span class="energy-value">
          {fight.player.energy}/{content.numbers.fight.energyPerTurn}
        </span>
        <span class="muted">{t('fight.energy')}</span>
      </div>
      <Hand
        hand={fight.hand}
        playable={playable}
        onPlay={(handIndex) => {
          dispatch({ type: 'playCard', handIndex });
        }}
      />
      <Pile id="DrawPile" count={fight.drawPile.length} label={t('fight.draw')} />
      <Pile id="ExhaustPile" count={fight.exhausted.length} label={t('fight.exhaust')} />
      <Pile id="DiscardPile" count={fight.discard.length} label={t('fight.discard')} />
      <div
        class={stuck ? 'end-turn end-turn-highlight' : 'end-turn'}
        style={rectStyle(rects.EndTurnButton)}
      >
        <Button
          id="EndTurnButton"
          variant="primary"
          disabled={fight.outcome !== 'ongoing'}
          onClick={() => {
            dispatch({ type: 'endTurn' });
          }}
        >
          {t('fight.endTurn')}
        </Button>
      </div>
      {fight.tutorial && <TutorialHints />}
    </div>
  );
}

/** What the map gave this fight (G-19): Chilled from ice, Rested from a village rest. */
function Modifiers({ fight }: { fight: FightState }) {
  const { chilled, rested } = fight.modifiers;
  return (
    <div
      id="FightModifiers"
      class="modifiers"
      style={{ left: `${rects.FightModifiers.x}px`, top: `${rects.FightModifiers.y}px` }}
    >
      {chilled && (
        <Pill icon="kw-chill" colour="var(--color-keyword-chill)">
          {t('fight.chilled')}
        </Pill>
      )}
      {rested && (
        <Pill icon="res-block" colour="var(--color-resource-block)">
          {t('fight.rested')}
        </Pill>
      )}
    </div>
  );
}

/** The enemy's next move (fight.md → EnemyIntent), centred on x 640; frozen shows "Skips". */
function EnemyIntent({ fight }: { fight: FightState }) {
  const { content } = useGame();
  const intent = intentOf(content, fight);
  const kind = intent.frozen ? 'frozen' : intent.move.intent;
  const colour = intent.frozen ? 'var(--color-keyword-freeze)' : `var(--color-intent-${kind})`;
  const centre = rects.EnemyIntent.x + rects.EnemyIntent.w / 2;
  return (
    <div
      id="EnemyIntent"
      class="intent"
      title={intent.move.name}
      style={{
        left: `${centre}px`,
        top: `${rects.EnemyIntent.y}px`,
        minWidth: `${rects.EnemyIntent.w}px`,
        height: `${rects.EnemyIntent.h}px`,
        borderColor: colour,
      }}
    >
      <Icon
        name={intent.frozen ? 'kw-freeze' : `intent-${intent.move.intent}`}
        size={tokens.size.icon.sm}
        color={colour}
      />
      {intent.frozen ? (
        <span>{t('fight.skips')}</span>
      ) : (
        <>
          {intent.value !== undefined && (
            <span>{intent.move.intent === 'buff' ? `+${String(intent.value)}` : intent.value}</span>
          )}
          {intent.extras.map((effect, i) => (
            <Icon
              key={i}
              name={EFFECT_ICONS[effect.type] ?? 'intent-debuff'}
              size={tokens.size.icon.xs}
              color="var(--color-text-muted)"
            />
          ))}
        </>
      )}
    </div>
  );
}

function HealthBar({
  id,
  textId,
  health,
  max,
}: {
  id: 'EnemyHealthBar' | 'PlayerHealthBar';
  textId: string;
  health: number;
  max: number;
}) {
  const rect = rects[id];
  return (
    <div id={id} class="health-bar" style={rectStyle(rect)}>
      <div class="health-fill" style={{ width: `${(100 * Math.max(0, health)) / max}%` }} />
      <span id={textId} class="health-text">
        {health} / {max}
      </span>
    </div>
  );
}

/** The block `ResourceChip`. The enemy's sits right next to its health bar (fight.md). */
function BlockChip({
  id,
  block,
  align = 'left',
}: {
  id: 'EnemyBlock' | 'PlayerBlock';
  block: number;
  align?: 'left' | 'right';
}) {
  const rect = rects[id];
  const place =
    align === 'right'
      ? { right: `${tokens.size.screen.width - (rect.x + rect.w)}px`, top: `${rect.y}px` }
      : { left: `${rect.x}px`, top: `${rect.y}px` };
  return (
    <div id={id} class="chip fight-chip" style={place}>
      <Icon name="res-block" size={tokens.size.icon.sm} color="var(--color-resource-block)" />
      <span class="chip-value">{block}</span>
    </div>
  );
}

/** Status pills: Chill, Freeze (the enemy only, G-39) and Strength. */
function StatusRow({
  id,
  side,
  frozen,
  centred = false,
}: {
  id: 'EnemyStatus' | 'PlayerStatus';
  side: Side;
  frozen: boolean;
  centred?: boolean;
}) {
  const rect = rects[id];
  const pills: ComponentChildren[] = [];
  if (side.chill > 0) {
    pills.push(
      <Pill key="chill" icon="kw-chill" colour="var(--color-keyword-chill)">
        {format(t('status.chill'), { amount: side.chill })}
      </Pill>,
    );
  }
  if (frozen) {
    pills.push(
      <Pill key="freeze" icon="kw-freeze" colour="var(--color-keyword-freeze)">
        {t('status.freeze')}
      </Pill>,
    );
  }
  if (side.strength > 0) {
    pills.push(
      <Pill key="strength" icon="intent-buff" colour="var(--color-intent-buff)">
        {format(t('status.strength'), { amount: side.strength })}
      </Pill>,
    );
  }
  if (pills.length === 0) return null;
  const left = centred ? rect.x + rect.w / 2 : rect.x;
  return (
    <div
      id={id}
      class={centred ? 'status-row status-row-centred' : 'status-row'}
      style={{ left: `${left}px`, top: `${rect.y}px` }}
    >
      {pills}
    </div>
  );
}

function Pill({
  icon,
  colour,
  children,
}: {
  icon: string;
  colour: string;
  children: ComponentChildren;
}) {
  return (
    <span class="pill" style={{ borderColor: colour, color: colour }}>
      <Icon name={icon} size={tokens.size.icon.xs} color={colour} />
      {children}
    </span>
  );
}

/**
 * Cards centred on x 640 with a 12 px gap; from 6 cards the gap shrinks, down to overlapping, so
 * the row stays inside the Hand rect (fight.md → Hand).
 */
function Hand({
  hand,
  playable,
  onPlay,
}: {
  hand: readonly string[];
  playable: readonly boolean[];
  onPlay: (handIndex: number) => void;
}) {
  const rect = rects.Hand;
  const card = tokens.size.card.width;
  const gap = tokens.space.md;
  const step =
    hand.length > 1 ? Math.min(card + gap, (rect.w - card) / (hand.length - 1)) : card + gap;
  const width = card + step * (hand.length - 1);
  const start = (rect.w - width) / 2;
  return (
    <div id="Hand" class="hand" style={rectStyle(rect)}>
      {hand.map((id, i) => (
        <div key={`${id}-${i}`} class="hand-slot" style={{ left: `${start + step * i}px` }}>
          <GameCard
            id={id}
            domId={`HandCard${String(i + 1)}`}
            playable={playable[i] ?? false}
            onClick={() => {
              onPlay(i);
            }}
          />
        </div>
      ))}
    </div>
  );
}

function Pile({
  id,
  count,
  label,
}: {
  id: 'DrawPile' | 'ExhaustPile' | 'DiscardPile';
  count: number;
  label: string;
}) {
  return (
    <div id={id} class="pile" style={rectStyle(rects[id])}>
      <span class="pile-count">{count}</span>
      <span class="muted">{label}</span>
    </div>
  );
}
