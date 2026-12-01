import { enemyOf } from '../../core/content';
import type { LevelMap } from '../../data/schema';
import { Button } from '../../ui/Button';
import { useGame } from '../../ui/game-context';
import { Row, ScreenPanel } from '../../ui/ScreenPanel';
import { format, t } from '../../ui/text';

/** Level intro: the level's name, land, hazard and boss with its signature move. */
export function LevelIntroScreen({ map }: { map: LevelMap }) {
  const { content, state, dispatch } = useGame();
  const boss = enemyOf(content, map.boss.enemy);
  const number = (state.run?.levelIndex ?? 0) + 1;
  return (
    <ScreenPanel
      id="LevelIntro"
      icon={{ type: 'start' }}
      title={map.name}
      subtitle={format(t('intro.level'), {
        level: number,
        levels: content.catalogue.levels.length,
      })}
      actions={
        <Button
          id="BeginLevelButton"
          variant="primary"
          onClick={() => {
            dispatch({ type: 'beginLevel' });
          }}
        >
          {t('intro.begin')}
        </Button>
      }
    >
      <div class="stats">
        <Row label={t('intro.hazard')} value={t(`terrainInfo.${map.hazard}`)} />
        <Row label={t('intro.food')} value={map.startFood} />
        <Row label={t('intro.boss')} value={boss.name} />
      </div>
      {boss.signature && <p class="screen-panel-subtitle">{boss.signature.text}</p>}
    </ScreenPanel>
  );
}
