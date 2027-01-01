import { landOn, scrollerOf } from '@/lib/land';

// Bringing one entry into view from a search (PageSearch.tsx): the page scrolls to it and it's ringed for a moment. Every Block
// marks its entries with `data-entry="<block>.<entry>"` (entryMark). One that isn't drawn right now (filtered out, in a folded
// group) is opened instead, the way a tap on it would, and ringed once it's there.

/** What an entry's row, tile or card carries so a search can find it on the page. */
export const entryMark = (blockId: string, entryId: string) => ({ 'data-entry': `${blockId}.${entryId}` });

const drawn = (key: string) => [...document.querySelectorAll<HTMLElement>(`[data-entry="${CSS.escape(key)}"]`)].find((el) => el.getClientRects().length > 0);

/** How long the ring stays (the CSS fades it over the same time: `[data-found]` in globals.css). */
export const FOUND_MS = 2000;

let ringed: { el: HTMLElement; timer: ReturnType<typeof setTimeout> } | null = null;
function ring(el: HTMLElement) {
  if (ringed) { clearTimeout(ringed.timer); ringed.el.removeAttribute('data-found'); }
  el.setAttribute('data-found', '');
  ringed = { el, timer: setTimeout(() => { el.removeAttribute('data-found'); ringed = null; }, FOUND_MS) };
}

/** A row of an editor's list: brought into view in its own column when it isn't, and ringed (`light`) unless it says so itself. */
export function showRow(el: HTMLElement, light = true) {
  const box = scrollerOf(el), r = el.getBoundingClientRect(), b = box?.getBoundingClientRect();
  if (!b || r.top < b.top || r.bottom > b.bottom) landOn(el, { box, hold: 400 });
  if (light) ring(el);
}

/** Told to an entry's card as a search finds it: one in a row that slides sideways comes into view there (PlaceCards.tsx). */
export const FOUND = 'village:found';
/** Asked of the page before a search gives up on finding an entry drawn: a Block showing one of several maps turns to the entry's own (PictureMap.tsx). */
export const FIND = 'village:find';

/** Scrolls to an entry and rings it. One in a `data-find-home` (a map with its row of places) brings that to the top, not itself, so
 *  the map isn't scrolled away. `open`: how its Block opens one that isn't on the page as it stands. */
export function showEntry(blockId: string, entryId: string, open: (key: string) => void) {
  const key = `${blockId}.${entryId}`;
  let el = drawn(key);
  if (!el) { window.dispatchEvent(new CustomEvent(FIND, { detail: key })); el = drawn(key); }
  if (el) {
    landOn(el.closest<HTMLElement>('[data-find-home]') ?? el, { hold: 900 });
    el.dispatchEvent(new CustomEvent(FOUND, { bubbles: true }));
    ring(el);
    return;
  }
  // The one on screen: a screen Next has put away may hold a Block of the same name.
  const block = [...document.querySelectorAll<HTMLElement>(`#${CSS.escape(blockId)}`)].find((b) => b.getClientRects().length > 0);
  if (block) landOn(block, { hold: 400 });
  open(key);
  // Its card or row may take a moment to be drawn.
  const from = performance.now();
  const look = () => {
    const now = drawn(key);
    if (now) ring(now);
    else if (performance.now() - from < 1500) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}
