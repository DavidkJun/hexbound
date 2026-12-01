import type { ComponentChildren } from 'preact';
import type { Hex } from '../../core/hex';
import type { Run } from '../../core/state';
import { villageServices, type Unavailable } from '../../core/village';
import { Button } from '../../ui/Button';
import { tokens } from '../../ui/design';
import { GameCard } from '../../ui/GameCard';
import { useGame } from '../../ui/game-context';
import { Icon } from '../../ui/Icon';
import { useOverlays } from '../../ui/overlays';
import { ScreenPanel } from '../../ui/ScreenPanel';
import { format, t } from '../../ui/text';
import './VillageScreen.css';

/** Why a service is unavailable, in words (design/screens.md → States every screen must handle). */
function reasonText(reason: Unavailable, smallestDeck: number): string {
  return format(t(`village.unavailable.${reason}`), { cards: smallestDeck });
}

/**
 * Village (DD 4.5): buy food, rest, buy one of three cards, remove a card, take a bounty. Each
 * service shows its price, and why it can't be used now. Remove a card opens the Deck view in
 * removal mode.
 */
export function VillageScreen({ run, at }: { run: Run; at: Hex }) {
  const { content, dispatch } = useGame();
  const overlays = useOverlays();
  const services = villageServices(content, run, at);
  const { smallestDeck } = content.numbers.village;
  const reason = (unavailable: Unavailable | null) =>
    unavailable && <span class="reason">{reasonText(unavailable, smallestDeck)}</span>;

  return (
    <ScreenPanel
      id="VillageScreen"
      run={run}
      icon={{ type: 'village' }}
      title={t('village.title')}
      subtitle={t('village.subtitle')}
      wide
      actions={
        <Button
          id="LeaveButton"
          variant="primary"
          onClick={() => {
            dispatch({ type: 'leaveLocation' });
          }}
        >
          {t('village.leave')}
        </Button>
      }
    >
      <div class="village-body">
        <div class="village-services">
          <Service
            id="BuyFood"
            icon="res-food"
            colour="var(--color-resource-food)"
            name={format(t('village.food'), { amount: services.food.amount })}
            price={services.food.price}
            reason={reason(services.food.unavailable)}
            button={t('village.buy')}
            disabled={services.food.unavailable !== null}
            onClick={() => {
              dispatch({ type: 'buyFood' });
            }}
          />
          <Service
            id="Rest"
            icon="res-health"
            colour="var(--color-resource-health)"
            name={format(t('village.rest'), { health: services.rest.health })}
            price={services.rest.price}
            reason={reason(services.rest.unavailable)}
            button={t('village.restButton')}
            disabled={services.rest.unavailable !== null}
            onClick={() => {
              dispatch({ type: 'rest' });
            }}
          />
          <Service
            id="RemoveCard"
            icon="kw-exhaust"
            colour="var(--color-keyword-exhaust)"
            name={t('village.remove')}
            price={services.removal.price}
            reason={reason(services.removal.unavailable)}
            button={t('village.removeButton')}
            disabled={services.removal.unavailable !== null}
            onClick={() => {
              overlays.open('removal');
            }}
          />
          <Service
            id="TakeBounty"
            icon="loc-elite"
            colour="var(--color-resource-gold)"
            name={format(t('village.bounty'), { gold: services.bounty.gold })}
            price={0}
            reason={reason(services.bounty.unavailable)}
            button={t('village.bountyButton')}
            disabled={services.bounty.unavailable !== null}
            onClick={() => {
              dispatch({ type: 'takeBounty' });
            }}
          />
        </div>
        {services.cards.length > 0 && (
          <div class="village-shop">
            <p class="screen-panel-subtitle">{t('village.cards')}</p>
            <div class="card-row">
              {services.cards.map(({ card, price, unavailable }, index) => (
                <div key={card} class="village-card">
                  <GameCard
                    id={card}
                    domId={`ShopCard${String(index + 1)}`}
                    playable={unavailable === null}
                    onClick={() => {
                      dispatch({ type: 'buyCard', index });
                    }}
                  />
                  <Price amount={price} />
                  {reason(unavailable)}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ScreenPanel>
  );
}

function Service({
  id,
  icon,
  colour,
  name,
  price,
  reason,
  button,
  disabled,
  onClick,
}: {
  id: string;
  icon: string;
  colour: string;
  name: string;
  price: number;
  reason: ComponentChildren;
  button: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <div id={id} class="village-service">
      <Icon name={icon} size={tokens.size.icon.md} color={colour} />
      <div class="village-service-text">
        <span>{name}</span>
        {reason}
      </div>
      {price > 0 ? <Price amount={price} /> : <span class="muted">{t('village.free')}</span>}
      <Button disabled={disabled} onClick={onClick}>
        {button}
      </Button>
    </div>
  );
}

function Price({ amount }: { amount: number }) {
  return (
    <span class="price">
      <Icon name="res-gold" size={tokens.size.icon.sm} color="var(--color-resource-gold)" />
      {amount}
    </span>
  );
}
