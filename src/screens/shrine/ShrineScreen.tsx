import type { Phase, Run } from '../../core/state';
import { Button } from '../../ui/Button';
import { tokens } from '../../ui/design';
import { useGame } from '../../ui/game-context';
import { hasIcon, Icon } from '../../ui/Icon';
import { ScreenPanel } from '../../ui/ScreenPanel';
import { format, t } from '../../ui/text';
import './ShrineScreen.css';

type ShrinePhase = Extract<Phase, { kind: 'shrine' }>;

/** Shrine: pick 1 of the offered blessings, no skip (G-30). An empty offer healed `heal`. */
export function ShrineScreen({ run, phase }: { run: Run; phase: ShrinePhase }) {
  const { content, dispatch } = useGame();
  const empty = phase.offer.length === 0;
  return (
    <ScreenPanel
      id="ShrineScreen"
      run={run}
      icon={{ type: 'shrine' }}
      title={t('shrine.title')}
      subtitle={
        empty
          ? phase.heal > 0
            ? format(t('shrine.empty'), { health: phase.heal })
            : t('shrine.emptyFull')
          : t('shrine.subtitle')
      }
      wide={!empty}
      actions={
        empty && (
          <Button
            variant="primary"
            onClick={() => {
              dispatch({ type: 'leaveLocation' });
            }}
          >
            {t('shrine.continue')}
          </Button>
        )
      }
    >
      {!empty && (
        <div class="blessing-offer">
          {phase.offer.map((id, index) => {
            const blessing = content.catalogue.blessings.get(id);
            return (
              <button
                key={id}
                id={`Blessing${String(index + 1)}`}
                type="button"
                class="blessing-card"
                onClick={() => {
                  dispatch({ type: 'pickBlessing', index });
                }}
              >
                {hasIcon(`blessing-${id}`) && (
                  <Icon
                    name={`blessing-${id}`}
                    size={tokens.size.icon.md}
                    color="var(--color-location-shrine)"
                  />
                )}
                <span class="blessing-name">{blessing?.name ?? id}</span>
                <span>{blessing?.text}</span>
              </button>
            );
          })}
        </div>
      )}
    </ScreenPanel>
  );
}
