import type { Overlays } from '../../ui/overlays';
import type { PlaceholderButton } from './Placeholder';

/** Stand-ins for TopBar's DeckButton and MenuButton on placeholder screens. */
export function topBarButtons(overlays: Overlays): PlaceholderButton[] {
  return [
    {
      label: 'DeckButton',
      onClick: () => {
        overlays.open('deck');
      },
    },
    {
      label: 'MenuButton',
      onClick: () => {
        overlays.open('pause');
      },
    },
  ];
}
