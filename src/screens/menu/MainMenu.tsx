import { useState } from 'preact/hooks';
import { Button } from '../../ui/Button';
import { useGame } from '../../ui/game-context';
import { Row, ScreenPanel } from '../../ui/ScreenPanel';
import { t } from '../../ui/text';
import './MainMenu.css';

/** Main menu (design/screens.md): shown before a run, `state.run` is null. Credits is UI-only. */
export function MainMenu() {
  const { dispatch } = useGame();
  const [credits, setCredits] = useState(false);
  if (credits) {
    return (
      <ScreenPanel
        id="Credits"
        title={t('credits.title')}
        actions={
          <Button
            id="BackButton"
            onClick={() => {
              setCredits(false);
            }}
          >
            {t('credits.back')}
          </Button>
        }
      >
        <div class="stats">
          <Row label={t('credits.pm')} value={t('credits.pmName')} />
          <Row label={t('credits.ui')} value={t('credits.uiName')} />
          <Row label={t('credits.programmer')} value={t('credits.programmerName')} />
          <Row label={t('credits.tester')} value={t('credits.testerName')} />
        </div>
        <p class="screen-panel-subtitle">{t('menu.iconCredits')}</p>
        <p class="screen-panel-subtitle">{t('credits.fonts')}</p>
        <p class="screen-panel-subtitle">{t('credits.course')}</p>
      </ScreenPanel>
    );
  }
  return (
    <div id="MainMenu" class="screen main-menu">
      <h1 class="main-menu-title">{t('menu.title')}</h1>
      <p class="main-menu-tagline">{t('menu.tagline')}</p>
      <div class="main-menu-buttons">
        <Button
          id="NewRunButton"
          variant="primary"
          onClick={() => {
            dispatch({ type: 'startRun' });
          }}
        >
          {t('menu.newRun')}
        </Button>
        <Button
          id="CreditsButton"
          onClick={() => {
            setCredits(true);
          }}
        >
          {t('menu.credits')}
        </Button>
      </div>
      <p class="main-menu-footer">{t('menu.iconCredits')}</p>
    </div>
  );
}
