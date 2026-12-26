import { useEffect } from 'react';

// The screen that can open an entry's card on top of itself (Peek.tsx), for what sits outside it: the Home button's
// search. None on a screen without one (the forum, the Builders page): an entry is then a plain link to its Page.

/** The step in history the search takes, so a phone's Back puts it away. */
export const FIND_STEP = 'villageFind';

/** `replace`: the search's own step in history becomes the card, so closing it is back on the Page. */
export type OpenCard = (href: string, how?: 'push' | 'replace') => boolean;
let here: OpenCard | null = null;

/** Called by the screen; Next runs this again when it brings a hidden screen back. */
export function usePeekHere(open: OpenCard) {
  useEffect(() => {
    here = open;
    return () => { if (here === open) here = null; };
  }, [open]);
}

/** Opens an entry's card over the screen you're on. False when there's none to open it. */
export const openCard: OpenCard = (href, how) => here?.(href, how) ?? false;
