import type { EventResult } from '../../core/state';
import { Placeholder } from '../placeholder/Placeholder';

/** Event result: the outcome picked by `roll`, and what changed. Continue goes on. */
export function EventResultScreen({ result }: { result: EventResult }) {
  return (
    <Placeholder
      name="EventResult"
      state={result}
      buttons={[{ label: 'continue', action: { type: 'continue' } }]}
    />
  );
}
