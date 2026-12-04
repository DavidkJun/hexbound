import { eventChoices, eventOf } from '../../core/events';
import type { Run } from '../../core/state';
import { useGame } from '../../ui/game-context';
import { ScreenPanel } from '../../ui/ScreenPanel';
import { format, t } from '../../ui/text';
import './MysteryEventScreen.css';
import { outcomeText } from './outcome-text';

/**
 * Mystery event: its text and choices, each with its cost and the chance of each outcome on the
 * button, e.g. "50%: +30 gold" (DD 4.5). `eventChoices` says why a choice is unavailable: "cost" or "Would kill you".
 */
export function MysteryEventScreen({ run, event }: { run: Run; event: string }) {
  const { content, dispatch } = useGame();
  const { name, text } = eventOf(content, event);
  const choices = eventChoices(content, run, event);
  return (
    <ScreenPanel id="MysteryEvent" run={run} icon={{ type: 'mystery' }} title={name} wide>
      <p class="event-text">{text}</p>
      <div class="event-choices">
        {choices.map(({ choice, unavailable }, index) => {
          const cost = [
            choice.cost?.gold && format(t('event.costGold'), { amount: choice.cost.gold }),
            choice.cost?.food && format(t('event.costFood'), { amount: choice.cost.food }),
            choice.cost?.health && format(t('event.costHealth'), { amount: choice.cost.health }),
          ].filter((part): part is string => Boolean(part));
          return (
            <button
              key={index}
              id={`Choice${String(index + 1)}`}
              type="button"
              class="event-choice"
              disabled={unavailable !== null}
              onClick={() => {
                dispatch({ type: 'pickChoice', index });
              }}
            >
              <span class="event-choice-label">{choice.label}</span>
              {cost.length > 0 && <span class="event-cost">{cost.join(' · ')}</span>}
              <span class="muted">
                {choice.outcomes.length === 1
                  ? outcomeText(choice.outcomes[0]?.effects ?? [])
                  : choice.outcomes
                      .map(
                        (outcome) => `${String(outcome.chance)}%: ${outcomeText(outcome.effects)}`,
                      )
                      .join(' · ')}
              </span>
              {unavailable && <span class="reason">{t(`event.unavailable.${unavailable}`)}</span>}
            </button>
          );
        })}
      </div>
    </ScreenPanel>
  );
}
