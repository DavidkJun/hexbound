/**
 * Fight length (rule FIGHT-90, DD 4.6) with the real content in data/ and the real combat core in
 * src/core/fight.ts: how many player turns a fight lasts, how often the player dies, how much health
 * it costs. Tester-owned; it never changes game code or data.
 *
 *   npx tsx tests/tools/fight-length.ts                      (from the repository root)
 *   FL_SEEDS=500 FL_BOSS_HEALTH=goblin-chief:65 npx tsx tests/tools/fight-length.ts
 *   FL_MOVE_DAMAGE=ember-dragon.inferno:18 npx tsx tests/tools/fight-length.ts
 *
 * FL_SEEDS: fights per enemy and deck (default 200). To try numbers without touching data/ (in memory
 * only): FL_BOSS_HEALTH=`id:health,…` sets an enemy's health; FL_MOVE_DAMAGE=`id.move:damage,…` sets
 * every dealDamage of that move.
 *
 * Two scripted players, every turn until nothing is playable, then End turn:
 *   careful  1. 0-cost cards first. 2. If the enemy's move will hit harder than the current block,
 *            block cards (most block first) until it is covered. 3. Attacks, most damage first.
 *            4. Anything else playable.
 *   all-out  The same without step 2: never blocks. The fastest fight the deck allows.
 * A real player sits between the two. Every fight starts at 60 / 60 health (DD 4.9).
 *
 * Decks: the starter deck (DD 4.8) plus random cards per seed, through the game's own generator:
 *   level 1   starter (normal fights) · starter + 3 commons (elite, boss)
 *   level 2   starter + 4 commons + 1 rare
 *   level 3   starter + 6 commons + 2 rares
 * Targets (DD 4.6): 2–4 turns for a normal fight, 6–10 for a boss. No target for elites.
 */
import type { Content } from '../../src/core/content';
import { cardOf, enemyOf } from '../../src/core/content';
import { endTurn, playCard, startFight, type Battle } from '../../src/core/fight';
import { sample, seedRng } from '../../src/core/rng';
import { starterDeck } from '../../src/core/run';
import { readDataFiles } from '../../src/data/disk-files';
import { isExampleFile, loadCatalogue, loadNumbers } from '../../src/data/load';

const SEEDS = Number(process.env.FL_SEEDS ?? 200);
const HEALTH = 60;

const files = readDataFiles();
const base: Content = {
  catalogue: loadCatalogue(files.filter((f) => !isExampleFile(f.path))),
  numbers: loadNumbers(files),
};

/** FL_BOSS_HEALTH=id:health,… changes enemy health in memory only. */
function withHealthOverrides(content: Content): Content {
  const spec = process.env.FL_BOSS_HEALTH;
  if (!spec) return content;
  const enemies = new Map(content.catalogue.enemies);
  for (const pair of spec.split(',')) {
    const [id = '', health = ''] = pair.split(':');
    const enemy = enemies.get(id);
    if (!enemy) throw new Error(`FL_BOSS_HEALTH: no enemy "${id}"`);
    enemies.set(id, { ...enemy, health: Number(health) });
  }
  return { ...content, catalogue: { ...content.catalogue, enemies } };
}
/** FL_MOVE_DAMAGE=id.move:damage,… changes the damage of enemy moves in memory only. */
function withMoveOverrides(content: Content): Content {
  const spec = process.env.FL_MOVE_DAMAGE;
  if (!spec) return content;
  const enemies = new Map(content.catalogue.enemies);
  for (const pair of spec.split(',')) {
    const [path = '', damage = ''] = pair.split(':');
    const [id = '', moveId = ''] = path.split('.');
    const enemy = enemies.get(id);
    if (!enemy?.moves.some((m) => m.id === moveId)) throw new Error(`FL_MOVE_DAMAGE: no move "${path}"`);
    const moves = enemy.moves.map((m) =>
      m.id !== moveId
        ? m
        : { ...m, effects: m.effects.map((e) => (e.type === 'dealDamage' ? { ...e, amount: Number(damage) } : e)) },
    );
    enemies.set(id, { ...enemy, moves });
  }
  return { ...content, catalogue: { ...content.catalogue, enemies } };
}
const content = withMoveOverrides(withHealthOverrides(base));

type Policy = 'careful' | 'all-out';

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const amountOf = (id: string, type: string) =>
  sum(cardOf(content, id).effects.map((e) => (e.type === type && 'amount' in e ? (e.amount ?? 0) : 0)));

/** Damage the enemy's shown move will deal this turn: each dealDamage + strength − Chill (DD 4.6). */
function incoming(b: Battle): number {
  const { enemy } = b.fight;
  if (enemy.frozen) return 0;
  const move = enemyOf(content, enemy.id).moves.find((m) => m.id === enemy.intent);
  return sum(
    (move?.effects ?? []).map((e) =>
      e.type === 'dealDamage' ? Math.max(0, e.amount + enemy.strength - enemy.chill) : 0,
    ),
  );
}

function choose(b: Battle, policy: Policy): number | undefined {
  const { hand, player } = b.fight;
  const options = hand.map((_, i) => i).filter((i) => cardOf(content, hand[i] ?? '').cost <= player.energy);
  if (options.length === 0) return undefined;
  const free = options.find((i) => cardOf(content, hand[i] ?? '').cost === 0);
  if (free !== undefined) return free;
  const best = (type: string) =>
    options
      .filter((i) => amountOf(hand[i] ?? '', type) > 0)
      .sort((x, y) => amountOf(hand[y] ?? '', type) - amountOf(hand[x] ?? '', type))[0];
  if (policy === 'careful' && incoming(b) > player.block) {
    const block = best('gainBlock');
    if (block !== undefined) return block;
  }
  return best('dealDamage') ?? options[0];
}

function fight(enemy: string, deck: string[], seed: number, policy: Policy) {
  let b = startFight(content, {
    enemy,
    deck,
    resources: { health: HEALTH, maxHealth: HEALTH, gold: 0, food: 10 },
    rng: seedRng(seed),
  });
  while (b.fight.outcome === 'ongoing' && b.fight.turn < 60) {
    for (let i = choose(b, policy); i !== undefined && b.fight.outcome === 'ongoing'; i = choose(b, policy)) {
      b = playCard(content, b, i);
    }
    if (b.fight.outcome === 'ongoing') b = endTurn(content, b);
  }
  return { turns: b.fight.turn, won: b.fight.outcome === 'won', lost: HEALTH - b.resources.health };
}

const cards = [...content.catalogue.cards.values()];
const commons = cards.filter((c) => c.rarity === 'common').map((c) => c.id);
const rares = cards.filter((c) => c.rarity === 'rare').map((c) => c.id);
const starter = starterDeck(content);

/** The starter deck plus `c` commons and `r` rares, different cards, drawn from the seed. */
function deck(seed: number, c: number, r: number): string[] {
  const rng = seedRng(seed * 7919 + 13);
  const pickedCommons = sample(rng, commons, c);
  const pickedRares = sample(pickedCommons.rng, rares, r);
  return [...starter, ...pickedCommons.value, ...pickedRares.value];
}

const DECKS: Record<string, { label: string; c: number; r: number }> = {
  starter: { label: 'starter', c: 0, r: 0 },
  l1: { label: 'starter + 3 commons', c: 3, r: 0 },
  l2: { label: 'starter + 4 commons + 1 rare', c: 4, r: 1 },
  l3: { label: 'starter + 6 commons + 2 rares', c: 6, r: 2 },
};

const LANDS = ['whisperwood', 'frostpeak', 'ashen'] as const;
const TARGET: Record<string, string> = { normal: '2–4', elite: '—', boss: '6–10' };
const deckFor = (level: number, kind: string) =>
  level === 0 ? (kind === 'normal' ? 'starter' : 'l1') : level === 1 ? 'l2' : 'l3';

const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) * p)] ?? 0;
const percent = (n: number) => `${Math.round((n / SEEDS) * 1000) / 10}%`;

function row(enemy: string, deckKey: string) {
  const d = DECKS[deckKey];
  if (!d) throw new Error(deckKey);
  const results = (policy: Policy) =>
    Array.from({ length: SEEDS }, (_, s) => fight(enemy, deck(s + 1, d.c, d.r), s + 1, policy));
  const careful = results('careful');
  const allOut = results('all-out');
  const turns = (rs: typeof careful) => rs.map((r) => r.turns);
  const e = enemyOf(content, enemy);
  return (
    `| ${e.id} | ${e.kind} | ${e.health} | ${d.label} | ${TARGET[e.kind]} ` +
    `| ${pct(turns(careful), 0.5)} · ${pct(turns(careful), 0.9)} | ${pct(turns(allOut), 0.5)} · ${pct(turns(allOut), 0.9)} ` +
    `| ${percent(careful.filter((r) => !r.won).length)} / ${percent(allOut.filter((r) => !r.won).length)} ` +
    `| ${pct(careful.map((r) => r.lost), 0.5)} / ${pct(allOut.map((r) => r.lost), 0.5)} |`
  );
}

console.log(`Fight length: ${SEEDS} seeds per row, player at ${HEALTH} / ${HEALTH} health at the start of each fight.`);
if (process.env.FL_BOSS_HEALTH) console.log(`Health changed in memory only: ${process.env.FL_BOSS_HEALTH}`);
if (process.env.FL_MOVE_DAMAGE) console.log(`Move damage changed in memory only: ${process.env.FL_MOVE_DAMAGE}`);
console.log(`Starter deck (${starter.length}): ${starter.join(', ')}. Commons: ${commons.length}, rares: ${rares.length}.\n`);
LANDS.forEach((land, level) => {
  const enemies = [...content.catalogue.enemies.values()].filter((e) => e.land === land);
  if (enemies.length === 0) return;
  console.log(`### Level ${level + 1}: ${land}\n`);
  console.log('| Enemy | Kind | Health | Deck | Target | Turns careful (median · p90) | Turns all-out (median · p90) | Player dies (careful / all-out) | Health lost, median (careful / all-out) |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  for (const kind of ['normal', 'elite', 'boss']) {
    for (const e of enemies.filter((x) => x.kind === kind)) console.log(row(e.id, deckFor(level, kind)));
  }
  if (level === 0) console.log(row('goblin-chief', 'starter'));
  console.log('');
});
