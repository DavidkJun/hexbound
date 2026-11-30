import type { DeathCause } from '../../core/state';
import { Placeholder } from '../placeholder/Placeholder';

/** Death and retry: the cause, and the lives left (at least 1; with 0 the run is over instead). */
export function DeathScreen({ cause, lives }: { cause: DeathCause; lives: number }) {
  return (
    <Placeholder
      name="DeathScreen"
      state={{ cause, lives }}
      buttons={[{ label: 'retryLevel', action: { type: 'retryLevel' } }]}
    />
  );
}
