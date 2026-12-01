import { enemyOf, type Content } from '../../core/content';
import type { Location } from '../../core/state';
import type { LocationType } from '../../data/schema';
import { t } from '../../ui/text';

/** The name of a location type, for labels, the legend and the route summary. */
export function locationName(type: LocationType | 'boss' | 'start'): string {
  return t(`location.${type}`);
}

/** What a seen location holds, in a few words: the enemy, a chest's bonus, the event's name. */
export function detailText(content: Content, location: Location): string | null {
  const { detail } = location;
  switch (detail.kind) {
    case 'enemy':
      return enemyOf(content, detail.enemy).name;
    case 'chest':
      return t(`chest.${detail.bonus}`);
    case 'village':
      return locationName('village');
    case 'event':
      return content.catalogue.events.get(detail.event)?.name ?? null;
    case 'none':
      return null;
  }
}
