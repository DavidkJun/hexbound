import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

/**
 * Overlays a game screen can open: the Deck view (TopBar → DeckButton), the Deck view in removal
 * mode (Village → Remove a card) and the Pause menu (TopBar → MenuButton).
 */
export type Overlay = 'deck' | 'removal' | 'pause';

export interface Overlays {
  readonly current: Overlay | null;
  readonly open: (overlay: Overlay) => void;
  readonly close: () => void;
}

export const OverlayContext = createContext<Overlays | null>(null);

export function useOverlays(): Overlays {
  const overlays = useContext(OverlayContext);
  if (!overlays) throw new Error('useOverlays() must be used inside <OverlayContext.Provider>');
  return overlays;
}
