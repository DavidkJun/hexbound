import { enemyOf, type Content } from '../../core/content';
import { eventOf } from '../../core/events';
import type { DeathCause } from '../../core/state';
import { format, t } from '../../ui/text';

/** How the player died, in words (DD 4.1): "Killed by Bog rat", "Starved", "Burned by lava". */
export function deathCauseText(content: Content, cause: DeathCause): string {
  switch (cause.kind) {
    case 'fight':
      return format(t('death.fight'), { enemy: enemyOf(content, cause.enemy).name });
    case 'starved':
      return t('death.starved');
    case 'lava':
      return t('death.lava');
    case 'event':
      return format(t('death.event'), { event: eventOf(content, cause.event).name });
  }
}
