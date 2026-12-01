import type { Content } from '../../core/content';
import { enemyOf } from '../../core/content';
import type { LevelMap } from '../../data/schema';
import { useGame } from '../../ui/game-context';
import { Placeholder } from '../placeholder/Placeholder';

/** Level intro: the level's name, land, hazard and boss with its signature move. */
export function LevelIntroScreen({ map }: { map: LevelMap }) {
  const { content } = useGame();
  return (
    <Placeholder
      name="LevelIntro"
      state={introOf(content, map)}
      buttons={[{ label: 'beginLevel', action: { type: 'beginLevel' } }]}
    />
  );
}

function introOf(content: Content, map: LevelMap) {
  const boss = enemyOf(content, map.boss.enemy);
  return {
    name: map.name,
    land: map.land,
    hazard: map.hazard,
    boss: boss.name,
    signature: boss.signature,
  };
}
