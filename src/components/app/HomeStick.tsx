'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, MoreHorizontal, Search, Users } from 'lucide-react';
import { GESTURE, HomeGesture } from '@/lib/home-gesture';
import { haptic } from '@/lib/haptic';
import { HOME_MOTION, STICK, nextHint, type Hint } from '@/lib/home-motion';
import { holdKeyboard } from '@/lib/keyboard-stand';
import { putBack, stopGlide } from '@/lib/scroll-lock';
import { usePagePath } from '@/components/usePagePath';
import { shareLink } from '@/components/ShareButton';
import { SkinPortal } from '@/components/SkinPortal';
import { useSkin } from '@/components/useSkin';
import { Popover } from '@/app/g/[game]/workshop/chat/Popover';
import { useHomeSide } from './useHomeSide';
import { loadFinds } from './find-data';
import { Stick, band, type OverParts } from './stick';
import { FIND_STEP as FIND } from './peek-here';
import type { NavGame, NavPage } from './AppNav';
import type { HomeUse, View } from './HomeOver';

// The smart Home button (docs/home-button.md). In the game app's bottom bar, one button reads four gestures
// (src/lib/home-gesture.ts):
//   tap         the game's home (a step in history, so Back returns to the same spot)
//   swipe up    search, over the page you're on (HomeOver.tsx)
//   hold        quick actions for this page: add, updates waiting, your route, talk, share. The finger can slide onto one
//               and let go, or let go and tap
//   swipe down  the game's Builders page (/g/<game>/credits)
// With a mouse or keyboard a click is the tap, and a menu (right-click, or the "…" that shows on focus) has
// everything else, so nothing is phone-only. On computers the sidebar's "App home" carries the same menu.
//
// It looks like a gamepad's thumbstick (2026-12-26): a round cap in a well, with an arrow for the way it goes. The cap
// follows the finger and the search sheet comes up with it; holding, yellow fills in behind it (stick.ts draws it, the
// numbers are STICK in src/lib/home-motion.ts, the look is `.hb-*` in globals.css). Now and then, when the page has been
// still a while, it quietly shows one gesture the player hasn't used yet. Left or right of the bar (src/lib/home-side.ts).

/** Gestures this device has used, so the idle hint stops showing them. */
const USED = 'village:home-used';
/** How many idle hints this device has seen (to take turns), and when the last one played (this tab). */
const HINTS_SEEN = 'village:home-hints';
const HINT_AT = 'village:home-hint-at';
/** Set just before a swipe down opens the Builders page: its one-time "You found it" (FoundIt.tsx). */
export const FOUND_VIA_SWIPE = 'village:found-via-swipe';

function readUsed(): string[] {
  try { return JSON.parse(localStorage.getItem(USED) || '[]'); } catch { return []; }
}
function markUsed(g: Hint) {
  try {
    const used = readUsed();
    if (!used.includes(g)) localStorage.setItem(USED, JSON.stringify([...used, g]));
  } catch { /* fine */ }
}

/** The Home key's face: Village's house with its yellow flag (the logo's), drawn as a line icon. */
function HouseFlag() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d="M12 7.2V2.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M12.4 2.2 18 3.9l-5.6 1.7z" fill="var(--signal)" />
      <path d="M4 12.2 12 7l8 5.2V20a1 1 0 0 1-1 1h-4.6v-5.2H9.6V21H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

// What it opens is loaded once the browser is idle (it reads the Page's waiting updates), and at the first touch if that
// comes sooner.
type Over = typeof import('./HomeOver');
let over: Over | null = null;
let overLoading: Promise<Over> | null = null;
const loadOver = () => (overLoading ??= import('./HomeOver').then((m) => (over = m)).catch((err) => { overLoading = null; throw err; }));

// When the page itself last scrolled: within the last moment means it's still gliding from a flick. Only the page:
// a sideways strip (the Page tabs) gliding doesn't count.
let lastScroll = -Infinity;
let watching = false;
function watchScrolling() {
  if (watching) return;
  watching = true;
  window.addEventListener('scroll', () => { if (!putBack()) lastScroll = performance.now(); }, { passive: true });
}
const gliding = () => performance.now() - lastScroll < GESTURE.glideMs;

/** When a touch happened, not when a busy page got to it: a quick tap stays quick. (Only if the browser's clock is the page's.) */
const when = (e: TouchEvent) => { const now = performance.now(); return e.timeStamp > now - 3000 && e.timeStamp <= now ? e.timeStamp : now; };

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The phone's bar shows (below Tailwind's `lg`). */
const NARROW = '(max-width: 63.99rem)';
const onNarrow = (cb: () => void) => { const m = matchMedia(NARROW); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };

/** `hold`: the phone's quick actions. `all`: the whole menu, for a mouse or keyboard. */
type Open = 'search' | 'hold' | 'all' | null;

export function HomeStick({ game, pages, current, variant, children }: {
  game: NavGame; pages: NavPage[]; current?: NavPage;
  /** The phone's bottom bar (gestures), or the computer's sidebar ("App home", a link with the menu). */
  variant: 'bar' | 'side';
  /** The sidebar's look for "App home". */
  children?: ReactNode;
}) {
  const router = useRouter();
  const path = usePagePath();
  const home = `/g/${game.id}`;
  const btn = useRef<HTMLButtonElement & HTMLAnchorElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Open>(null);
  // The whole menu opened from the "…" sits beside it; otherwise beside the button.
  const [fromMore, setFromMore] = useState(false);
  const [view, setView] = useState<View>('main');
  const [query, setQuery] = useState('');
  const [locked, setLocked] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const hint = useId();
  const lastTouch = useRef(-Infinity);
  const [side, setSide] = useHomeSide();
  const [skin] = useSkin(game.id);
  const narrow = useSyncExternalStore(onNarrow, () => matchMedia(NARROW).matches, () => false);
  const onPhone = variant === 'bar' && narrow;

  // What moves (stick.ts), what's open right now for the listeners set up once, and the search's own text box.
  const [stick, setStick] = useState<Stick | null>(null);
  const now = useRef<Open>(null);
  const box = useRef<HTMLInputElement | null>(null);
  const parts = useRef<OverParts | null>(null);
  /** Lets go of the stand-in that keeps the keyboard up while the search is still on its way. */
  const stand = useRef<(() => void) | null>(null);
  const show = useCallback((o: Open) => { now.current = o; setOpen(o); }, []);

  useLayoutEffect(() => {
    const el = slot.current;
    if (!el || variant !== 'bar') return;
    const part = <T extends Element>(name: string) => el.querySelector<T>(`[data-stick="${name}"]`)!;
    const made = new Stick({ face: part('face'), inner: part('inner'), shine: part('shine'), charge: part('charge'), arrow: part('arrow'), bend: part('bend'), chip: part('chip') }, reduced);
    if (parts.current) made.setOver(parts.current);
    setStick(made);
    // Leaving the game (Next keeps its screens): nothing stays half open behind.
    return () => { made.reset(); now.current = null; setOpen(null); setLocked(false); };
  }, [variant]);

  useEffect(() => {
    let live = true;
    const go = () => { loadOver().then(() => { if (live) setLoaded(true); }).catch(() => {}); };
    if ('requestIdleCallback' in window) { const id = requestIdleCallback(go, { timeout: 6000 }); return () => { live = false; cancelIdleCallback(id); }; }
    const t = setTimeout(go, 3000);
    return () => { live = false; clearTimeout(t); };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const close = useCallback((on = false) => {
    const was = now.current;
    if (!was) return;
    show(null);
    stick?.aim('menu', 0);
    if (was !== 'search') return;
    stick?.aim('sheet', 0);
    box.current?.blur();
    stand.current?.();
    stand.current = null;
    if (variant === 'side') setQuery('');
    // Its step in history goes too, unless what was picked takes its place.
    else if (!on && window.history.state?.[FIND]) window.history.back();
  }, [show, stick, variant]);

  /** `v`: how fast the finger was already pulling the sheet up (its heights a second). */
  const search = useCallback((v = 0, finger = false) => {
    show('search');
    setQuery('');
    loadFinds(game.id);
    if (!onPhone) { loadOver().then(() => setLoaded(true)).catch(() => router.push(home)); return; }
    if (parts.current && box.current) {
      // An iPhone brings the keyboard up only for a box that's in view, focused in the touch itself.
      parts.current.sheet.removeAttribute('data-off');
      box.current.focus({ preventScroll: true });
      stick?.aim('sheet', 1, v);
      return;
    }
    if (finger) stand.current = holdKeyboard('Search');
    loadOver().then(() => setLoaded(true)).catch(() => { close(true); router.push(home); });
  }, [show, game.id, onPhone, stick, router, home, close]);

  // The sheet and menu are in the page (or gone from it): whatever was waiting for them opens.
  const onReady = useCallback((p: OverParts | null, input: HTMLInputElement | null) => {
    parts.current = p;
    box.current = input;
    stick?.setOver(p);
    if (!p || !stick) return;
    if (now.current === 'hold') stick.aim('menu', 1);
    if (now.current !== 'search') return;
    p.sheet.removeAttribute('data-off');
    input?.focus({ preventScroll: true });
    stand.current?.();
    stand.current = null;
    stick.aim('sheet', 1);
  }, [stick]);

  // Once the search has come to rest: the page behind holds still, and Back on the phone puts it away. Not while it's
  // moving, so the finger's last moments aren't spent on it.
  useEffect(() => {
    if (!stick) return;
    return stick.onSheet((up) => {
      setLocked(up && now.current === 'search');
      if (up && now.current === 'search' && !window.history.state?.[FIND]) window.history.pushState({ [FIND]: true }, '', window.location.href);
    });
  }, [stick]);
  useEffect(() => {
    if (open !== 'search' && open !== 'hold') return;
    const back = () => { if (now.current === 'search' && !window.history.state?.[FIND]) close(true); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      close();
      btn.current?.focus({ preventScroll: true });
    };
    if (onPhone) window.addEventListener('popstate', back);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('popstate', back); window.removeEventListener('keydown', key); };
  }, [open, onPhone, close]);

  const goHome = useCallback(() => {
    close(true);
    // Already home: back to its top.
    if (path === home) { window.scrollTo({ top: 0, behavior: reduced() ? 'instant' : 'smooth' }); return; }
    router.push(home);
  }, [path, home, router, close]);
  const builders = useCallback((swiped = false) => {
    close(true);
    if (swiped) { try { sessionStorage.setItem(FOUND_VIA_SWIPE, '1'); } catch { /* no "You found it" */ } }
    router.push(`${home}/credits`);
  }, [router, home, close]);
  const share = useCallback(async () => {
    const how = await shareLink(window.location.pathname + window.location.search, document.title);
    if (how === 'copied') setToast('Link copied');
  }, []);
  const use: HomeUse = { game, pages, page: current, atHome: path === home, close, say: setToast, share };

  // The latest actions, for the touch listeners (set up once).
  const act = useRef({ goHome, search, builders });
  useEffect(() => { act.current = { goHome, search, builders }; });

  // A finger on the bar's button. Touch events, not pointers: on an iPhone Safari cancels the pointer of a touch that
  // lands while the page glides (useTrayDrag.ts). The touch is claimed as it lands (preventDefault), so the page
  // doesn't scroll under it, there's no click or long-press callout, and a glide stops.
  // Nothing here goes through React: the parts are put where the finger has them and drawn with the next picture. The marks
  // on the slot (pressed, armed, held) are for its look and for the tests.
  useEffect(() => {
    const el = btn.current, at = slot.current;
    if (!el || !at || !stick || variant !== 'bar') return;
    watchScrolling();
    let g: HomeGesture | null = null, id: number | null = null, timer = 0, fillTimer = 0, t0 = 0, x0 = 0, y0 = 0;
    let armed = false, held = false, height = 600, hot: HTMLElement | null = null;
    const mark = (name: string, on: boolean) => { if (on !== (name in at.dataset)) { if (on) at.dataset[name] = ''; else delete at.dataset[name]; } };
    const letGo = () => {
      clearTimeout(fillTimer);
      stick.filling(false);
      stick.aim('hold', 0);
      stick.aim('press', 0);
    };
    const done = (v = 0) => {
      clearTimeout(timer);
      letGo();
      stick.aim('chip', 0);
      stick.aim('x', 0);
      // It keeps a little of the finger's speed as it settles.
      stick.aim('y', 0, Math.max(-300, Math.min(300, v * 200)));
      g = null; id = null; armed = false; held = false;
      if (hot) { delete hot.dataset.hot; hot = null; }
      delete el.dataset.pressed;
      for (const k of ['pressed', 'dragging', 'armed', 'held']) mark(k, false);
      lastTouch.current = performance.now();
    };
    const find = (e: TouchEvent) => [...e.changedTouches].find((t) => t.identifier === id);
    const start = (e: TouchEvent) => {
      e.preventDefault();
      if (g) return; // one finger at a time
      const t = e.changedTouches[0];
      const glide = gliding();
      // A touch while the page glides only stops it (it's never a tap).
      if (glide) stopGlide();
      t0 = when(e);
      x0 = t.clientX; y0 = t.clientY;
      g = new HomeGesture(t.clientX, t.clientY, t0, glide);
      id = t.identifier;
      el.dataset.pressed = '';
      delete at.dataset.hint;
      mark('pressed', true);
      stick.aim('press', 1);
      stick.aim('hop', 0);
      setView('main');
      if (glide) return;
      if (!parts.current) loadOver().then(() => setLoaded(true)).catch(() => {});
      fillTimer = window.setTimeout(() => { if (g && !g.dragging) { stick.filling(true); stick.aim('hold', STICK.fillTo); } }, STICK.fillFromMs);
      timer = window.setTimeout(() => {
        if (!g?.holdDue(t0 + GESTURE.holdMs)) return;
        haptic();
        markUsed('hold');
        held = true;
        mark('held', true);
        // Over the bar, on the button's side, whatever this phone's bar measures.
        const menu = parts.current?.menu;
        menu?.style.setProperty('bottom', `${Math.round(window.innerHeight - at.getBoundingClientRect().top) + 8}px`);
        menu?.setAttribute('data-side', at.dataset.side ?? 'right');
        show('hold');
        stick.aim('menu', 1);
        letGo();
      }, GESTURE.holdMs);
    };
    /** The choice under a held finger, a little generous at its sides. */
    const choice = (x: number, y: number) => {
      if (Math.hypot(x - x0, y - y0) < STICK.pickFromPx) return null;
      return [...parts.current?.menu.querySelectorAll<HTMLElement>('[data-quick]') ?? []].find((r) => { const b = r.getBoundingClientRect(); return y >= b.top && y < b.bottom && x > b.left - 40 && x < b.right + 40; }) ?? null;
    };
    const move = (e: TouchEvent) => {
      const t = find(e);
      if (!g || !t) return;
      e.preventDefault();
      if (held) {
        const row = choice(t.clientX, t.clientY);
        if (row === hot) return;
        if (hot) delete hot.dataset.hot;
        if (row) { row.dataset.hot = ''; haptic(); }
        hot = row;
        return;
      }
      const began = g.dragging;
      g.move(t.clientX, t.clientY, when(e));
      if (!g.dragging || g.stopper) return;
      if (!began) {
        clearTimeout(timer);
        letGo();
        mark('dragging', true);
        height = parts.current?.sheet.offsetHeight || height;
      }
      const dx = t.clientX - x0, dy = t.clientY - y0, way = g.way;
      if (!reduced()) {
        stick.put('x', band(dx, STICK.maxX));
        stick.put('y', band(dy, STICK.maxY));
        // The search comes up with the finger, and goes back down with it.
        const peek = way === 'up' ? Math.min(STICK.peekMax, Math.max(0, -dy - STICK.peekFromPx) / height * STICK.peekRatio) : 0;
        if (peek || stick.at('sheet')) stick.put('sheet', peek);
      }
      if (way === 'up') loadFinds(game.id);
      // What letting go would do, once it's clear which way; yellow, with a light tick, once it would.
      const says = way && Math.abs(dy) > STICK.sayFromPx;
      if (says) at.dataset.way = way;
      stick.aim('chip', says ? 1 : 0);
      const far = g.armed !== null;
      if (far !== armed) { armed = far; mark('armed', far); if (far) haptic(); }
    };
    const end = (e: TouchEvent) => {
      const t = find(e);
      if (!g || !t) return;
      const lifted = when(e), was = held, row = hot, r = g.end(t.clientX, t.clientY, lifted), v = g.speed(lifted);
      done(v);
      if (was) { row?.click(); return; }
      if (r === 'swipe-up') { markUsed('up'); act.current.search(Math.max(0, -v) * 1000 / height, true); return; }
      stick.aim('sheet', 0);
      if (r === 'tap') act.current.goHome();
      else if (r === 'swipe-down') { markUsed('down'); act.current.builders(true); }
    };
    const cancel = (e: TouchEvent) => { if (g && find(e)) { g.cancel(); done(); stick.aim('sheet', 0); } };
    const scrolled = () => {
      if (!g || held || putBack()) return;
      g.scrolled();
      letGo();
    };
    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', cancel);
    window.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      clearTimeout(timer); clearTimeout(fillTimer);
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
      window.removeEventListener('scroll', scrolled);
    };
  }, [variant, stick, game.id, show]);

  // The idle hint: when the page has been still for a while (no touch, scroll or key), the button quietly shows one
  // gesture this device hasn't used yet: its arrow hops twice ("Swipe up to search"), yellow fills in behind it ("Hold for
  // quick actions"), or it dips ("Swipe down for the builders"). At most once a page visit and a minute apart; never under
  // reduced motion, never with anything open, and gone the moment anything happens.
  useEffect(() => {
    const at = slot.current;
    if (!at || !stick || variant !== 'bar' || open || reduced()) return;
    let timer = 0, played = false, steps: number[] = [];
    const stop = () => {
      steps.forEach(clearTimeout);
      steps = [];
      if (!('hint' in at.dataset)) return;
      delete at.dataset.hint;
      if ('pressed' in at.dataset) return; // a finger has it now
      stick.filling(false);
      for (const p of ['hop', 'hold', 'press', 'y', 'chip'] as const) stick.aim(p, 0);
    };
    const wait = () => {
      clearTimeout(timer);
      stop();
      if (played) return;
      timer = window.setTimeout(play, HOME_MOTION.idleAfterMs);
    };
    const later = (ms: number, f: () => void) => { steps.push(window.setTimeout(f, ms)); };
    const play = () => {
      if (document.visibilityState !== 'visible' || 'pressed' in at.dataset
        // Out of the way of an open chat (docs/forums.md).
        || getComputedStyle(at).visibility === 'hidden') return wait();
      let shown = 0;
      try {
        const last = Number(sessionStorage.getItem(HINT_AT) || 0);
        if (Date.now() - last < HOME_MOTION.idleGapMs) return;
        shown = Number(localStorage.getItem(HINTS_SEEN) || 0);
      } catch { return; }
      const h = nextHint(readUsed(), shown);
      if (!h) return;
      played = true;
      try {
        sessionStorage.setItem(HINT_AT, String(Date.now()));
        localStorage.setItem(HINTS_SEEN, String(shown + 1));
      } catch { /* fine */ }
      at.dataset.hint = h;
      stick.aim('chip', 1);
      const ms = HOME_MOTION.idleHintMs;
      if (h === 'up') for (const t of [0, STICK.hopAgainMs]) { later(t, () => stick.aim('hop', 1)); later(t + STICK.hopMs, () => stick.aim('hop', 0)); }
      if (h === 'hold') { stick.aim('press', 1); stick.filling(true); stick.aim('hold', 1); later(ms * 0.6, () => { stick.filling(false); stick.aim('hold', 0); stick.aim('press', 0); }); }
      if (h === 'down') { stick.aim('y', 5); later(ms * 0.6, () => stick.aim('y', 0)); }
      later(ms, stop);
    };
    const events = ['touchstart', 'pointerdown', 'keydown', 'wheel'] as const;
    events.forEach((ev) => window.addEventListener(ev, wait, { passive: true, capture: true }));
    window.addEventListener('scroll', wait, { passive: true });
    wait();
    return () => {
      clearTimeout(timer);
      stop();
      events.forEach((ev) => window.removeEventListener(ev, wait, { capture: true }));
      window.removeEventListener('scroll', wait);
    };
  }, [variant, stick, open, path]);

  const whole = (fromDots: boolean) => {
    setFromMore(fromDots);
    setView('main');
    loadOver().then(() => setLoaded(true)).catch(() => {});
    show(now.current === 'all' ? null : 'all');
  };
  // Right-click (a mouse) opens the whole menu. A phone's long-press is the hold, handled above.
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (performance.now() - lastTouch.current < 800 || btn.current?.dataset.pressed !== undefined) return;
    whole(false);
  };

  const menuBox = loaded && over && (
    <Popover anchor={fromMore ? more : btn} open={open === 'all'}
      onClose={close} align={variant === 'bar' && side === 'right' ? 'end' : 'start'} boxClassName="hb-menu" label="Home button menu">
      <div role="menu" aria-label="Home button menu" className="grid min-w-52 gap-0.5 text-sm" data-home-menu="all">
        <over.WholeMenu use={use} view={view} setView={setView} goHome={goHome} search={() => search()} builders={() => builders()} side={side}
          move={variant === 'bar' ? () => { close(); setSide(side === 'right' ? 'left' : 'right'); } : undefined} />
      </div>
    </Popover>
  );
  const toastBox = toast && (
    <SkinPortal>
      <p role="status" className="fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-(--z-toast) mx-auto w-max rounded-full bg-ink px-4 py-2 text-sm font-bold text-white shadow-soft">{toast}</p>
    </SkinPortal>
  );
  // The "…": in the keyboard's path and shown when focused (or pointed at with a mouse), never in a finger's way.
  const moreButton = (
    <button ref={more} type="button" onClick={() => whole(true)} aria-haspopup="menu" aria-expanded={open === 'all'}
      aria-label="More: search, add, updates waiting, talk, share, builders" data-home-more
      className={`pointer-events-none absolute -top-1 ${variant === 'bar' ? 'right-1' : '-right-1'} z-10 grid size-6 place-items-center rounded-full bg-card text-ink opacity-0 shadow-soft ring-1 ring-line focus:pointer-events-auto focus:opacity-100 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100`}>
      <MoreHorizontal size={14} aria-hidden="true" />
    </button>
  );
  const wide = loaded && over && open === 'search' && !onPhone && <over.WideSearch use={use} query={query} setQuery={setQuery} />;

  if (variant === 'side') {
    return (
      <div className="group relative">
        <Link ref={btn} href={home} prefetch onContextMenu={onContextMenu} aria-current={!current && path === home ? 'page' : undefined}
          className={'flex items-center gap-3 rounded-2xl p-2 hover:bg-card ' + (path === home ? 'bg-card ring-1 ring-line' : '')}>
          {children}
        </Link>
        {moreButton}
        {menuBox}
        {wide}
        {toastBox}
      </div>
    );
  }

  // The bar's button: the slot (placed left or right by CSS, from the bar's data-home-side, with the bar's one divider on
  // the tabs' side), a steady hit area as big as the slot (the cap moves, the button doesn't, so a finger never slips off
  // it), the stick in its middle, and the words that say what letting go would do.
  return (
    <div ref={slot} className="hb-slot group" data-side={side}>
      <button ref={btn} type="button" data-home-stick aria-describedby={hint} onContextMenu={onContextMenu}
        onClick={(e) => {
          // A finger is read by the touch listeners; this is a mouse click or the keyboard.
          if (performance.now() - lastTouch.current < 800) { e.preventDefault(); return; }
          goHome();
        }}
        className="hb-btn touch-none select-none [-webkit-touch-callout:none]">
        <span className="hb-stick">
          <span className="hb-well" />
          <span className="hb-charge" data-stick="charge" />
          <span className="hb-face" data-stick="face">
            <span className="hb-shine" data-stick="shine" />
            <span className="hb-inner" data-stick="inner">
              <svg className="hb-arrow" data-stick="arrow" viewBox="0 0 22 9" aria-hidden="true"><path data-stick="bend" d="M3 6.5 11 2.5 19 6.5" /></svg>
              <span className="hb-house"><HouseFlag /></span>
              <span className="hb-label nav-label">Home</span>
            </span>
          </span>
        </span>
      </button>
      <span className="hb-chip" data-stick="chip" aria-hidden="true">
        <span data-for="up"><Search size={16} strokeWidth={2.4} />Search</span>
        <span data-for="down"><Users size={16} strokeWidth={2.4} />Builders</span>
        <span data-for="hint-up"><ArrowUp size={15} strokeWidth={2.6} />Swipe up to search</span>
        <span data-for="hint-hold">Hold for quick actions</span>
        <span data-for="hint-down"><ArrowDown size={15} strokeWidth={2.6} />Swipe down for the builders</span>
      </span>
      <span id={hint} className="sr-only">Swipe up to search, hold for quick actions, or swipe down for the builders. The menu beside it has them all.</span>
      {moreButton}
      {menuBox}
      {/* A new skin draws it afresh: it's at the end of the page, outside the skin (SkinPortal). */}
      {onPhone && loaded && over && stick && (
        <over.PhoneOver key={skin} use={use} stick={stick} open={open === 'all' ? null : open} locked={locked} view={view} setView={setView}
          query={query} setQuery={setQuery} onReady={onReady} />
      )}
      {wide}
      {toastBox}
    </div>
  );
}
