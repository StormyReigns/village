/**
 * Holds the page still while a sheet or modal is open (CLAUDE.md, "Layers"). iPhone Safari ignores overflow: hidden
 * and overscroll-behavior on the page, so the body is pinned in place instead (position: fixed, moved up by how far
 * the page was scrolled, so nothing visibly jumps), and put back with the same scroll position on close. Counted, so
 * a sheet opened from a sheet only lets go when the last one closes. Browser only.
 *
 * Taking the lock also stops the page if it's still gliding from a flick. On an iPhone a glide that's left running
 * eats the next touch (iOS uses it to stop the glide), so the first taps on a tray that opened mid-glide went to
 * nothing. That's the same iPhone habit the tray drags work around (useTrayDrag.ts: Safari cancels the pointer of a
 * touch that lands while the page glides). Openers that show their sheet a moment after the tap (an address change)
 * call `holdScroll()` in the tap itself, so the glide is stopped and the page held before anything animates in; an
 * opener that may open in the page instead (an entry's ?e=, an Items row or a guide) calls `stopGlide()`.
 */
let holders = 0;
let saved: { y: number; style: string | null; root: string } | null = null;
/** A hold taken in the opening tap, waiting for its sheet to take it over (or to time out). */
let early: ReturnType<typeof setTimeout> | null = null;

/** Stops the page if it's gliding from a flick: a real scroll to where it is now ends the glide on iPhone and Android. */
export function stopGlide() {
  if (typeof window === 'undefined') return;
  const y = window.scrollY, x = window.scrollX;
  // Scrolling to the very spot it's at may do nothing at all, so a pixel away and straight back (both instant).
  window.scrollTo({ top: y > 0 ? y - 1 : y + 1, left: x, behavior: 'instant' });
  window.scrollTo({ top: y, left: x, behavior: 'instant' });
}

/** When the page was last put back where it was. */
let backAt = -Infinity;
/** The page scrolled just now because a sheet let go of it, not from a flick: a touch that lands then is a touch, not one
 *  that stops a glide (the Home button). */
export const putBack = () => performance.now() - backAt < 150;

export function lockScroll() {
  // A hold from the opening tap: this sheet takes it over.
  if (early) { clearTimeout(early); early = null; return; }
  if (holders++ > 0) return;
  stopGlide();
  const body = document.body, root = document.documentElement;
  const y = window.scrollY;
  // On a computer the scrollbar disappears: make up its width so the page doesn't shift sideways.
  const bar = window.innerWidth - root.clientWidth;
  saved = { y, style: body.getAttribute('style'), root: root.style.overflow };
  // The page itself stops scrolling too: html has overflow-x: clip (globals.css), so the body's overflow isn't
  // passed on to the window, and a scroller that can't scroll can't glide.
  root.style.overflow = 'hidden';
  body.style.position = 'fixed';
  body.style.top = `-${y}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  body.style.overflow = 'hidden';
  if (bar > 0) body.style.paddingRight = `calc(env(safe-area-inset-right) + ${bar}px)`;
  root.dataset.scrollLocked = '';
}

export function unlockScroll() {
  if (holders === 0 || --holders > 0 || !saved) return;
  backAt = performance.now();
  const body = document.body, html = document.documentElement;
  if (saved.style === null) body.removeAttribute('style');
  else body.setAttribute('style', saved.style);
  html.style.overflow = saved.root;
  delete html.dataset.scrollLocked;
  // Straight back to where it was, even where the page scrolls smoothly.
  const before = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  window.scrollTo(0, saved.y);
  html.style.scrollBehavior = before;
  saved = null;
}

/**
 * Locks the page now, in the tap that opens a sheet, before the sheet is drawn. The sheet's own lock (Overlay,
 * useScrollLock) takes this one over when it arrives; if none arrives within a second (the tap didn't open one
 * after all), it lets go by itself.
 */
export function holdScroll() {
  if (typeof window === 'undefined' || early) return;
  lockScroll();
  early = setTimeout(() => { early = null; unlockScroll(); }, 1000);
}

/** How far down the page is, even while a sheet holds it still (the body is pinned then, and the window says 0). */
export function pageScrollY() {
  return saved ? saved.y : window.scrollY;
}

/** Puts the page at `y`: straight away, or for when a sheet holding it still lets go. */
export function scrollPageTo(y: number) {
  if (saved) { saved.y = y; document.body.style.top = `-${y}px`; return; }
  const html = document.documentElement, before = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  window.scrollTo(0, y);
  html.style.scrollBehavior = before;
}
