import { wantedRestore } from './back-spot';

/**
 * Bringing a Block (or an entry) into view, from its tab or a link to it. Rows further down an Items list only have a
 * guessed height until they're drawn, so one jump lands short or past the title: this one lands, lets the page draw,
 * and puts itself right, until it holds still. It gives way as soon as the player scrolls or taps. Browser only.
 */
let landing = 0;
const HANDS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Runs in the page before the scripts do (EarlyHands.tsx): the first scroll or touch leaves the address it was made at, for landOnHash. */
export const EARLY_HANDS = `(function(w){${JSON.stringify(HANDS)}.forEach(function(e){w.addEventListener(e,function(){if(w.__hands===undefined)w.__hands=location.href},{once:true,passive:true})})})(window)`;

/** What scrolls around something: its sheet's or column's own part, or null when it's the page. */
export function scrollerOf(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  return null;
}

/** `hold`: how long to keep it there while the page above it settles; `wait`: how long it may take to show up at all. `box`: what
 *  scrolls, when it's a sheet's own part and not the page. */
export function landOn(id: string | HTMLElement, { hold = 700, wait = 0, box }: { hold?: number; wait?: number; box?: HTMLElement | null } = {}): () => void {
  const me = ++landing, from = performance.now();
  let found = 0, frame = 0;
  const stop = () => {
    if (me === landing) landing++;
    cancelAnimationFrame(frame);
    for (const ev of HANDS) window.removeEventListener(ev, stop);
  };
  const step = () => {
    if (me !== landing) { stop(); return; }
    const now = performance.now(), el = typeof id === 'string' ? document.getElementById(id) : id;
    if (el && !found) found = now;
    // A sheet holds the page still: it's what the player is looking at, so leave the page be.
    if (now - (found || from) > (found ? hold : wait) || (!box && document.documentElement.hasAttribute('data-scroll-locked'))) { stop(); return; }
    if (el) {
      const off = el.getBoundingClientRect().top - (box?.getBoundingClientRect().top ?? 0) - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
      if (Math.abs(off) > 2) (box ?? window).scrollTo({ top: (box?.scrollTop ?? window.scrollY) + off, behavior: 'instant' });
    }
    frame = requestAnimationFrame(step);
  };
  for (const ev of HANDS) window.addEventListener(ev, stop, { passive: true });
  frame = requestAnimationFrame(step);
  return stop;
}

// Going back (or forward) to a page puts it where it was, so its "#" isn't followed again.
let back: { href: string; at: number } | null = null;
if (typeof window !== 'undefined') window.addEventListener('popstate', () => { back = { href: window.location.href, at: performance.now() }; });

/** On arriving at a page: what its address's "#" names comes into view. Not on the way back, on a reload, or under an open card. */
export function landOnHash(): (() => void) | undefined {
  const { hash, href, pathname, search } = window.location;
  // The browser had already put them there, and they've moved on since: scrolling away is never undone. Asked once: it's about the page's first arrival.
  const early = window as unknown as { __hands?: string | null }, moved = early.__hands === href;
  early.__hands = null;
  if (moved) return;
  if (hash.length < 2) return;
  const cards = new URLSearchParams(search);
  if (cards.has('e') || cards.has('peek') || wantedRestore(pathname + search + hash) !== null) return;
  const came = back && back.href === href && performance.now() - back.at < 5000;
  back = null;
  const load = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const again = load && load.type !== 'navigate' && load.name === href && window.scrollY > 0;
  if (came || again) return;
  let id = hash.slice(1);
  try { id = decodeURIComponent(id); } catch { /* not an encoded one: as it is */ }
  return landOn(id, { hold: 2000, wait: 3000 });
}
