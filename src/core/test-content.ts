import numbersJson from '../../data/numbers.json';
import {
  blessingsFileSchema,
  cardsFileSchema,
  enemiesFileSchema,
  eventsFileSchema,
  levelSchema,
  numbersSchema,
} from '../data/schema';
import type { Content } from './content';

/** A small, fixed set of content for the core's unit tests, independent of the example files. */

const effect = (type: string, amount?: number) =>
  amount === undefined ? { type } : { type, amount };

const cards = cardsFileSchema.parse([
  card('strike', 'starter', 1, [effect('dealDamage', 6)], 4),
  card('defend', 'starter', 1, [effect('gainBlock', 5)], 4),
  card('ice-shard', 'starter', 1, [effect('dealDamage', 4), effect('applyChill', 1)], 1),
  card('ration', 'starter', 0, [effect('gainFood', 2), effect('exhaust')], 1),
  card('flurry', 'common', 1, [effect('dealDamage', 3), effect('draw', 1)]),
  card('surge', 'common', 0, [effect('gainEnergy', 2)]),
  card('war-cry', 'common', 1, [effect('gainStrength', 2)]),
  card('bash', 'common', 2, [effect('dealDamage', 12)]),
  card('deep-freeze', 'rare', 1, [effect('applyFreeze'), effect('exhaust')]),
  card('inferno', 'rare', 2, [effect('dealDamage', 20)]),
  card('aegis', 'rare', 1, [effect('gainBlock', 15)]),
]);

const blessings = blessingsFileSchema.parse([
  blessing('iron-skin', 'fightStart', [effect('gainBlock', 3)]),
  blessing('full-pack', 'onPickup', [effect('gainFood', 3)]),
  blessing('heart', 'onPickup', [effect('gainMaxHealth', 5)]),
  blessing('sharp', 'turnStart', [effect('gainStrength', 1)]),
  blessing('forager', 'levelStart', [effect('gainFood', 2)]),
  blessing('scholar', 'onPickup', [{ type: 'cardReward', rarity: 'common' }]),
]);

const events = eventsFileSchema.parse([
  {
    id: 'well',
    name: 'Well',
    text: 'A well.',
    choices: [
      {
        label: 'Reach in',
        cost: { health: 5 },
        outcomes: [
          { chance: 50, text: 'Gold.', effects: [effect('gainGold', 30)] },
          {
            chance: 50,
            text: 'A key and cards.',
            effects: [effect('gainKey', 1), { type: 'cardReward', rarity: 'rare' }],
          },
        ],
      },
      {
        label: 'Pay',
        cost: { gold: 30 },
        outcomes: [{ chance: 100, text: 'A blessing.', effects: [{ type: 'gainBlessing' }] }],
      },
      { label: 'Leave', outcomes: [{ chance: 100, text: 'Nothing.', effects: [] }] },
    ],
  },
  {
    id: 'trap',
    name: 'Trap',
    text: 'A trap.',
    choices: [
      {
        label: 'Step in',
        outcomes: [{ chance: 100, text: 'Ouch.', effects: [effect('loseHealth', 100)] }],
      },
      { label: 'Leave', outcomes: [{ chance: 100, text: 'Nothing.', effects: [] }] },
    ],
  },
]);

const enemies = enemiesFileSchema.parse([
  enemy('rat', 'normal', 20, [move('bite', 'attack', 8), move('burrow', 'block', 0)], {
    type: 'cycle',
    order: ['bite', 'bite', 'burrow'],
  }),
  enemy('wisp', 'normal', 15, [move('touch', 'attack', 5), move('numb', 'debuff', 0)], {
    type: 'random',
    weights: { touch: 3, numb: 1 },
  }),
  enemy('brute', 'elite', 40, [move('roar', 'buff', 0), move('smash', 'attack', 10)], {
    type: 'cycle',
    order: ['roar', 'smash'],
  }),
  {
    ...enemy('chief', 'boss', 60, [move('cleave', 'attack', 12)], {
      type: 'cycle',
      order: ['cleave'],
    }),
    signature: { move: 'cleave', text: 'Cleaves.' },
  },
]);

/**
 * A small level 1 map: start bottom-left, boss top-right, one swamp tile next to the start, and a
 * location of every kind.
 */
export const testMap = levelSchema.parse({
  id: 'test-wood',
  name: 'Test wood',
  land: 'whisperwood',
  hazard: 'swamp',
  startFood: 12,
  terrain: [
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.s.......',
  ],
  start: [0, 6],
  boss: { at: [8, 0], enemy: 'chief' },
  fixed: [
    { at: [2, 6], type: 'monster' },
    { at: [0, 4], type: 'chest' },
    { at: [4, 6], type: 'locked-chest' },
    { at: [6, 6], type: 'elite' },
    { at: [0, 2], type: 'village' },
    { at: [2, 2], type: 'shrine' },
    { at: [4, 1], type: 'mystery' },
  ],
  slots: [{ at: [4, 3], allow: ['monster', 'chest'] }],
  intendedRoutes: {
    direct: [
      [0, 6],
      [1, 6],
    ],
    safe: [
      [0, 6],
      [1, 6],
    ],
    rich: [
      [0, 6],
      [1, 6],
    ],
  },
});

/**
 * Level 2 for the tests: the test map with ice on the way to the first monster. Its land is
 * Whisperwood's, so it deals the same enemies.
 */
export const iceMap = levelSchema.parse({
  ...testMap,
  id: 'test-ice',
  name: 'Test ice',
  hazard: 'ice',
  terrain: [
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.ii......',
  ],
});

/** Level 3 for the tests: the test map with lava next to the start, the chest on lava. */
export const lavaMap = levelSchema.parse({
  ...testMap,
  id: 'test-lava',
  name: 'Test lava',
  hazard: 'lava',
  terrain: [
    '.........',
    '.........',
    '.........',
    '.........',
    'l........',
    'l........',
    '.l.......',
  ],
});

export const testContent: Content = {
  catalogue: {
    cards: new Map(cards.map((entry) => [entry.id, entry])),
    enemies: new Map(enemies.map((entry) => [entry.id, entry])),
    blessings: new Map(blessings.map((entry) => [entry.id, entry])),
    events: new Map(events.map((entry) => [entry.id, entry])),
    levels: [testMap, iceMap, lavaMap],
    tutorial: undefined,
  },
  numbers: numbersSchema.parse(numbersJson),
};

/** The starter deck of the test content: 4 strike, 4 defend, 1 ice-shard, 1 ration. */
export const starterDeck: readonly string[] = cards.flatMap(({ id, copies }) =>
  Array<string>(copies ?? 0).fill(id),
);

function card(id: string, rarity: string, cost: number, effects: object[], copies?: number) {
  return { id, name: id, family: 'weapon', rarity, copies, cost, effects, text: id };
}

function blessing(id: string, trigger: string, effects: object[]) {
  return { id, name: id, text: id, trigger, effects };
}

function move(id: string, intent: string, amount: number) {
  const effects = {
    attack: [effect('dealDamage', amount)],
    block: [effect('gainBlock', 5)],
    buff: [effect('gainStrength', 2)],
    debuff: [effect('applyChill', 1)],
  }[intent];
  return { id, name: id, intent, effects };
}

function enemy(id: string, kind: string, health: number, moves: object[], pattern: object) {
  return { id, name: id, kind, land: 'whisperwood', health, moves, pattern };
}
