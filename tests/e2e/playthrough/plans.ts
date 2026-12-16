/**
 * Routes for the playthroughs. Level 1's three routes are the map file's `intendedRoutes`
 * (plan/route-intent.md); the full run uses its own paths, chosen to pass every location type and
 * both hazards. Every path leaves out the start tile and ends on the boss tile.
 */
import { readFileSync } from 'node:fs';
import type { Hex } from '../../../src/core/hex';
import { REPO } from './content';

interface MapFile {
  readonly start: Hex;
  readonly boss: { readonly at: Hex };
  readonly intendedRoutes: Readonly<Record<'direct' | 'safe' | 'rich', readonly Hex[]>>;
}

export const whisperwood = JSON.parse(
  readFileSync(`${REPO}/data/levels/whisperwood.json`, 'utf8'),
) as MapFile;

export type RouteName = 'direct' | 'safe' | 'rich';

/** A level 1 route from the map file, without its start tile. */
export function level1Route(name: RouteName): Hex[] {
  return whisperwood.intendedRoutes[name].slice(1);
}

/**
 * The full run: level 1 by the elite (key), the mystery, a chest and the locked chest, over the
 * swamp; level 2 by the village, the shrine, then ice right before a monster (Chilled fight), a
 * mystery and a chest; level 3 by the rich route: a chest, the shrine, one lava tile, a mystery.
 */
export const FULL_RUN: Readonly<Record<number, readonly Hex[]>> = {
  0: [
    [1, 5],
    [2, 5],
    [3, 4],
    [4, 4],
    [4, 3],
    [5, 3],
    [6, 4],
    [7, 3],
    [8, 3],
    [8, 2],
    [8, 1],
    [8, 0],
  ],
  1: [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 3],
    [1, 4],
    [2, 4],
    [3, 3],
    [3, 4],
    [3, 5],
    [3, 6],
    [4, 6],
    [4, 5],
    [5, 5],
    [6, 5],
    [7, 5],
    [8, 6],
  ],
  2: [
    [8, 1],
    [8, 2],
    [7, 2],
    [6, 3],
    [6, 4],
    [6, 5],
    [5, 5],
    [4, 5],
    [3, 5],
    [2, 5],
    [1, 5],
    [0, 6],
  ],
};

/** Level 2's direct route (frostpeak.json → intendedRoutes.direct): a monster first, then ice and the elite. */
export const FROSTPEAK_DIRECT: readonly Hex[] = [
  [1, 0],
  [2, 1],
  [3, 1],
  [4, 2],
  [5, 2],
  [6, 3],
  [7, 3],
  [8, 4],
  [8, 5],
  [8, 6],
];
