/**
 * Rules of plan/HexBound_DD.md §4 checked on every action of a playthrough, from the numbers in
 * data/numbers.json and the map files, not from the game's code. Each failed rule is a soft
 * failure with the step, so one run reports every broken rule.
 */
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { cardOf } from '../../../src/core/content';
import { areNeighbours, sameHex, type Hex } from '../../../src/core/hex';
import type { GameState, Run } from '../../../src/core/state';
import { content, REPO } from './content';
import type { Transition } from './record';

const N = content.numbers;
const texts = JSON.parse(readFileSync(`${REPO}/data/text.json`, 'utf8')) as Record<string, string>;

/** A UI text from data/text.json, with `{name}` filled in. */
export function text(key: string, values: Record<string, string | number> = {}): string {
  const node = texts[key];
  if (typeof node !== 'string') throw new Error(`no text ${key}`);
  return node.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? `{${name}}`));
}

const runOf = (state: GameState): Run => {
  if (!state.run) throw new Error('no run');
  return state.run;
};
const terrainAt = (run: Run, [col, row]: Hex) => run.level.map.terrain[row]?.[col] ?? '.';

export class RuleChecker {
  /** Ice crossed since the last fight of this attempt: the next fight must be Chilled. */
  private iceSinceFight = false;
  private restedSinceFight = false;
  readonly checked = new Map<string, number>();

  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  private count(rule: string) {
    this.checked.set(rule, (this.checked.get(rule) ?? 0) + 1);
  }

  async check({ before, action, after }: Transition, step: number): Promise<void> {
    if (!after.run || !before.run) return;
    const prev = runOf(before);
    const run = runOf(after);
    const at = `step ${String(step)} ${JSON.stringify(action)}`;
    const phase = run.phase;

    if (
      action.type === 'beginLevel' ||
      action.type === 'retryLevel' ||
      action.type === 'nextLevel'
    ) {
      this.iceSinceFight = false;
      this.restedSinceFight = false;
    }

    // DD 4.2, 4.4: 1 food a step, 2 on a slow tile; 3 health per food missing; lava 4 damage.
    if (action.type === 'go' || action.type === 'confirmBoss') {
      const walked =
        action.type === 'confirmBoss'
          ? [prev.level.map.boss.at]
          : prev.level.route.slice(0, prev.level.route.length - run.level.route.length);
      let food = prev.level.food;
      let health = prev.health;
      for (const hex of walked) {
        const t = terrainAt(prev, hex);
        const cost = t === 's' || t === 'i' ? 2 : 1;
        const paid = Math.min(food, cost);
        food -= paid;
        health -=
          (cost - paid) * N.food.healthPerMissingFood + (t === 'l' ? N.hazards.lavaDamage : 0);
        if (t === 'i') this.iceSinceFight = true;
      }
      // A chest, a locked chest or an empty shrine change food or health themselves.
      const plain =
        phase.kind !== 'reward' && !(phase.kind === 'shrine' && phase.offer.length === 0);
      if (plain) {
        this.count('walk cost');
        expect.soft(run.level.food, `${at}: food after the walk (DD 4.2)`).toBe(food);
        expect
          .soft(run.health, `${at}: health after the walk (DD 4.2, 4.4)`)
          .toBe(Math.max(0, health));
      }
    }

    // DD 4.3: stepping onto the boss asks first; the player is still next to it.
    if (phase.kind === 'bossConfirm') {
      this.count('boss confirm');
      expect
        .soft(
          sameHex(run.level.playerAt, run.level.map.boss.at),
          `${at}: on the boss tile before confirming`,
        )
        .toBe(false);
      expect
        .soft(
          areNeighbours(run.level.playerAt, run.level.map.boss.at),
          `${at}: next to the boss tile`,
        )
        .toBe(true);
      const boss = content.catalogue.enemies.get(run.level.map.boss.enemy);
      await expect
        .soft(this.page.locator('#BossConfirm .dialog-title'))
        .toHaveText(text('boss.confirmTitle', { name: boss?.name ?? '' }));
    }
    if (phase.kind === 'fight' && prev.phase.kind !== 'fight') {
      const { fight, source } = phase;
      if (source.kind === 'boss') {
        this.count('boss fight after confirm');
        expect
          .soft(action.type, `${at}: the boss fight starts only from the confirm`)
          .toBe('confirmBoss');
        expect.soft(fight.enemy.id).toBe(run.level.map.boss.enemy);
        await expect.soft(this.page.locator('#BossSignature')).toBeVisible();
      }
      // DD 4.4: Chilled after ice (−1 energy on turn 1); Rested after a village rest (+5 block).
      this.count('fight modifiers');
      expect
        .soft(
          fight.modifiers.chilled,
          `${at}: Chilled exactly when ice was crossed since the last fight`,
        )
        .toBe(this.iceSinceFight);
      if (fight.modifiers.chilled) {
        expect
          .soft(fight.player.energy, `${at}: energy on a Chilled turn 1`)
          .toBe(N.fight.energyPerTurn - N.hazards.iceChill);
        await expect
          .soft(this.page.locator('#FightModifiers'))
          .toContainText(text('fight.chilled'));
        await expect
          .soft(this.page.locator('#EnergyOrb .energy-value'))
          .toHaveText(
            `${String(N.fight.energyPerTurn - N.hazards.iceChill)}/${String(N.fight.energyPerTurn)}`,
          );
      } else {
        expect.soft(fight.player.energy, `${at}: energy on turn 1`).toBe(N.fight.energyPerTurn);
      }
      expect
        .soft(fight.modifiers.rested, `${at}: Rested exactly after a rest since the last fight`)
        .toBe(this.restedSinceFight);
      if (fight.modifiers.rested) {
        expect
          .soft(fight.player.block, `${at}: block on a Rested turn 1`)
          .toBeGreaterThanOrEqual(N.village.restedBlock);
        await expect.soft(this.page.locator('#FightModifiers')).toContainText(text('fight.rested'));
      }
      expect
        .soft(run.level.modifiers, `${at}: the modifiers are used up by the fight`)
        .toEqual({ chilled: false, rested: false });
      this.iceSinceFight = false;
      this.restedSinceFight = false;
    }
    if (action.type === 'rest') {
      this.count('village rest');
      this.restedSinceFight = true;
      expect.soft(run.gold, `${at}: rest price`).toBe(prev.gold - N.village.restPrice);
      expect
        .soft(run.health, `${at}: rest heals`)
        .toBe(Math.min(prev.maxHealth, prev.health + N.village.restHealth));
    }
    if (action.type === 'buyFood') {
      this.count('village food');
      expect.soft(run.gold, `${at}: food price`).toBe(prev.gold - N.village.foodPrice);
      expect
        .soft(run.level.food, `${at}: food bought`)
        .toBe(prev.level.food + N.village.foodAmount);
    }
    if (action.type === 'removeCard') {
      this.count('village removal');
      expect.soft(run.deck.length, `${at}: a card removed`).toBe(prev.deck.length - 1);
      expect.soft(run.gold, `${at}: removal price`).toBe(prev.gold - N.village.removalPrice);
    }

    // DD 4.5: fight rewards.
    if (phase.kind === 'reward' && prev.phase.kind === 'fight') {
      const { reward } = phase;
      const gold = reward.gold - reward.bounty;
      this.count(`reward ${reward.source}`);
      if (reward.source === 'monster') {
        expect.soft(gold, `${at}: monster gold`).toBeGreaterThanOrEqual(N.rewards.monsterGold.min);
        expect.soft(gold, `${at}: monster gold`).toBeLessThanOrEqual(N.rewards.monsterGold.max);
        expect.soft(reward.keys).toBe(0);
      }
      if (reward.source === 'elite') {
        expect.soft(gold, `${at}: elite gold`).toBe(N.rewards.eliteGold);
        expect.soft(reward.keys, `${at}: elite key`).toBe(N.rewards.eliteKeys);
      }
      if (reward.source === 'boss') {
        expect.soft(gold, `${at}: boss gold`).toBe(N.rewards.bossGold);
        const healthAfterFight = run.health - reward.health;
        const heal = Math.floor((run.maxHealth * N.rewards.bossHealPercent) / 100);
        expect
          .soft(reward.health, `${at}: boss heal`)
          .toBe(Math.min(heal, run.maxHealth - healthAfterFight));
      }
      expect.soft(reward.cards.length, `${at}: card choices`).toBe(N.rewards.cardChoices);
    }
    if (
      phase.kind === 'reward' &&
      phase.reward.source === 'lockedChest' &&
      prev.phase.kind === 'map'
    ) {
      this.count('locked chest');
      expect.soft(run.keys, `${at}: the locked chest takes a key`).toBe(prev.keys - 1);
      expect
        .soft(run.blessings.length, `${at}: the locked chest gives a blessing`)
        .toBe(prev.blessings.length + 1);
      for (const id of phase.reward.cards)
        expect.soft(cardOf(content, id).rarity, `${at}: locked chest cards are rare`).toBe('rare');
    }
    if (phase.kind === 'reward' && phase.reward.source === 'chest' && prev.phase.kind === 'map') {
      this.count('chest');
      const { gold } = phase.reward;
      expect.soft(gold, `${at}: chest gold`).toBeGreaterThanOrEqual(N.chest.gold.min);
      expect.soft(gold, `${at}: chest gold`).toBeLessThanOrEqual(N.chest.gold.max);
    }

    // DD 4.5: a shrine offers 3 different blessings the player doesn't own.
    if (phase.kind === 'shrine' && prev.phase.kind === 'map' && phase.offer.length > 0) {
      this.count('shrine offer');
      expect
        .soft(new Set(phase.offer).size, `${at}: shrine blessings differ`)
        .toBe(phase.offer.length);
      expect
        .soft(phase.offer.length)
        .toBe(Math.min(N.shrine.choices, content.catalogue.blessings.size - run.blessings.length));
      for (const id of phase.offer)
        expect.soft(run.blessings, `${at}: shrine offers owned ${id}`).not.toContain(id);
    }
    if (action.type === 'pickBlessing') {
      this.count('blessing taken');
      expect.soft(run.blessings.length, `${at}: blessing added`).toBe(prev.blessings.length + 1);
    }

    // DD 4.1: the score.
    if (phase.kind === 'runOver') {
      this.count('score');
      const levels = run.levelIndex + (phase.won ? 1 : 0);
      const want = {
        levels: levels * N.score.perLevelCleared,
        health: run.health * N.score.perHealth,
        gold: run.gold * N.score.perGold,
        lives: run.lives * N.score.perLifeLeft,
      };
      expect.soft(phase.score, `${at}: score (DD 4.1)`).toEqual({
        ...want,
        total: want.levels + want.health + want.gold + want.lives,
      });
      const values = await this.page.locator('#RunOver .stat-row .stat-value').allTextContents();
      expect
        .soft(values.slice(0, 5), `${at}: score rows on screen`)
        .toEqual([want.levels, want.health, want.gold, want.lives, phase.score.total].map(String));
    }
  }
}
