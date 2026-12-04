import { useEffect, useRef, useState } from 'preact/hooks';
import { rectStyle } from '../../ui/design';
import { format, t } from '../../ui/text';
import './HitFeedback.css';

/** How long a hit number stays on screen (fight.md → Hit feedback). */
const SHOWN_MS = 900;

type Rect = Parameters<typeof rectStyle>[0];

interface Hit {
  readonly id: number;
  readonly delta: number;
}

/**
 * Watches a health value: every change becomes a hit number for `SHOWN_MS`, and every loss counts
 * up `damage`, which the sprite uses as its key so the shake restarts on each hit.
 */
export function useHits(health: number): { hits: readonly Hit[]; damage: number } {
  const previous = useRef(health);
  const nextId = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [hits, setHits] = useState<readonly Hit[]>([]);
  const [damage, setDamage] = useState(0);

  useEffect(() => {
    const delta = health - previous.current;
    previous.current = health;
    if (delta === 0) return;
    nextId.current += 1;
    const id = nextId.current;
    setHits((shown) => [...shown, { id, delta }]);
    if (delta < 0) setDamage((count) => count + 1);
    timers.current.push(
      setTimeout(() => {
        setHits((shown) => shown.filter((hit) => hit.id !== id));
      }, SHOWN_MS),
    );
  }, [health]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  return { hits, damage };
}

/** The `HitNumbers` over a sprite: "−N" in red for damage, "+N" in green for healing. */
export function HitNumbers({ id, hits, rect }: { id: string; hits: readonly Hit[]; rect: Rect }) {
  return (
    <div id={id} class="hit-numbers" style={rectStyle(rect)}>
      {hits.map(({ id: key, delta }) => (
        <span key={key} class={delta < 0 ? 'hit-number hit-damage' : 'hit-number hit-heal'}>
          {format(t(delta < 0 ? 'fight.hitDamage' : 'fight.hitHeal'), {
            amount: Math.abs(delta),
          })}
        </span>
      ))}
    </div>
  );
}
