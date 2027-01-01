// Opens an entry's chat over the page from something else on its card (docs/blocks/videos.md, "Asking the staff"). The card's own
// bubble (Talk.tsx) listens, so it opens as if that were tapped: over the app, with Back leading to the card again.

import type { ThreadKey } from './threads.ts';

export const OPEN_TALK = 'village:open-talk';
export interface TalkAsk { gameId: string; key: ThreadKey }

/** False when no card on the page has that chat: the caller goes to the forum instead. */
export const openTalk = (ask: TalkAsk): boolean => !window.dispatchEvent(new CustomEvent<TalkAsk>(OPEN_TALK, { detail: ask, cancelable: true }));
