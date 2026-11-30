import { useState } from 'preact/hooks';
import { t } from '../../ui/text';
import { Placeholder } from '../placeholder/Placeholder';

/** Main menu (design/screens.md): shown before a run, `state.run` is null. Credits is UI-only. */
export function MainMenu() {
  const [credits, setCredits] = useState(false);
  if (credits) {
    return (
      <Placeholder
        name="Credits"
        buttons={[
          {
            label: 'Back',
            onClick: () => {
              setCredits(false);
            },
          },
        ]}
      >
        <p>{t('menu.iconCredits')}</p>
      </Placeholder>
    );
  }
  return (
    <Placeholder
      name="MainMenu"
      buttons={[
        { label: 'startRun', action: { type: 'startRun' } },
        {
          label: 'Credits',
          onClick: () => {
            setCredits(true);
          },
        },
      ]}
    >
      <p>{t('menu.iconCredits')}</p>
    </Placeholder>
  );
}
