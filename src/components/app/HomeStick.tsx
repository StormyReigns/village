'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowLeftRight, ArrowUp, Hammer, House, MessageCircle, MoreHorizontal, Share2, Users } from 'lucide-react';
import { GESTURE, HomeGesture, type GestureResult } from '@/lib/home-gesture';
import { HOME_MOTION, follow, hintStrength, nextHint, type Hint } from '@/lib/home-motion';
import { stopGlide } from '@/lib/scroll-lock';
import { usePagePath } from '@/components/usePagePath';
import { shareLink } from '@/components/ShareButton';
import { SkinPortal } from '@/components/SkinPortal';
import { MenuItem, Popover } from '@/app/g/[game]/workshop/chat/Popover';
import { useHomeSide } from './useHomeSide';
import type { NavPage } from './AppNav';

// The smart Home button (Build 22, working name V-Stick; docs/home-button.md). In the game app's bottom bar, one
// button reads four gestures (src/lib/home-gesture.ts):
//   tap         the game's home (a step in history, so Back returns to the same spot)
//   swipe up    builder tools for the Page you're on (HomeTools.tsx)
//   swipe down  the game's Builders page (/g/<game>/credits)
//   hold        page tools: Back, Discussion, Share (the chat's message menu look)
// With a mouse or keyboard a click is the tap, and a menu (right-click, or the "…" that shows on focus) has
// everything else, so nothing is phone-only. On computers the sidebar's "App home" carries the same menu.
//
// Build 23 gave it its look and motion (`.hb-*` in globals.css, timings in src/lib/home-motion.ts): a raised key
// sitting in a bump of the bar's own material, so it belongs to the bar; it follows the finger and leans toward a
// swipe, an arrow beside it shows which way past halfway, a ring fills while holding, and now and then, when the
// page has been still a while, it quietly shows one gesture the player hasn't used yet. Left or right of the bar
// (src/lib/home-side.ts).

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
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" className="hb-house">
      <path d="M12 7.2V2.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M12.4 2.2 18 3.9l-5.6 1.7z" fill="var(--signal)" />
      <path d="M4 12.2 12 7l8 5.2V20a1 1 0 0 1-1 1h-4.6v-5.2H9.6V21H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

// The sheet is loaded only when first opened (it reads the Page's waiting updates), warmed once the browser is idle.
type Tools = typeof import('./HomeTools').default;
let ToolsSheet: Tools | null = null;
let toolsLoading: Promise<Tools> | null = null;
const loadTools = () => (toolsLoading ??= import('./HomeTools').then((m) => (ToolsSheet = m.default)).catch((err) => { toolsLoading = null; throw err; }));

// When the page itself last scrolled: within the last moment means it's still gliding from a flick. Only the page:
// a sideways strip (the Page tabs) gliding doesn't count.
let lastScroll = -Infinity;
let watching = false;
function watchScrolling() {
  if (watching) return;
  watching = true;
  window.addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });
}
const gliding = () => performance.now() - lastScroll < GESTURE.glideMs;

/** A light tick where the phone has one: Android's vibration; on an iPhone (iOS 18 and up) flipping a hidden switch. */
function haptic() {
  if (navigator.vibrate) { navigator.vibrate(10); return; }
  try {
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label.style.display = 'none';
    label.append(input);
    document.body.append(label);
    label.click();
    label.remove();
  } catch { /* no tick */ }
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

type Menu = 'hold' | 'all' | null;

export function HomeStick({ gameId, gameTitle, pages, current, variant, children }: {
  gameId: string; gameTitle: string; pages: NavPage[]; current?: NavPage;
  /** The phone's bottom bar (gestures), or the computer's sidebar ("App home", a link with the menu). */
  variant: 'bar' | 'side';
  /** The sidebar's look for "App home". */
  children?: ReactNode;
}) {
  const router = useRouter();
  const path = usePagePath();
  const home = `/g/${gameId}`;
  const btn = useRef<HTMLButtonElement & HTMLAnchorElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<Menu>(null);
  // The whole menu opened from the "…" sits beside it; otherwise beside the button.
  const [fromMore, setFromMore] = useState(false);
  const [tools, setTools] = useState(false);
  const [, setLoaded] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const hint = useId();
  const lastTouch = useRef(-Infinity);
  const slot = useRef<HTMLDivElement>(null);
  const [side, setSide] = useHomeSide();
  const closeMenu = useCallback(() => setMenu(null), []);

  useEffect(() => {
    const go = () => { loadTools().catch(() => {}); };
    if ('requestIdleCallback' in window) { const id = requestIdleCallback(go, { timeout: 6000 }); return () => cancelIdleCallback(id); }
    const t = setTimeout(go, 3000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const goHome = useCallback(() => {
    setMenu(null);
    // Already home: back to its top.
    if (path === home) { window.scrollTo({ top: 0, behavior: reduced() ? 'instant' : 'smooth' }); return; }
    router.push(home);
  }, [path, home, router]);
  const openTools = useCallback(() => {
    setMenu(null);
    setTools(true);
    if (!ToolsSheet) loadTools().then(() => setLoaded((n) => n + 1)).catch(() => router.push(`${home}/workshop${current ? `?page=${current.id}` : ''}`));
  }, [router, home, current]);
  const builders = useCallback((swiped = false) => {
    setMenu(null);
    if (swiped) { try { sessionStorage.setItem(FOUND_VIA_SWIPE, '1'); } catch { /* no "You found it" */ } }
    router.push(`${home}/credits`);
  }, [router, home]);
  const back = () => {
    setMenu(null);
    if (window.history.length > 1) router.back();
    else router.push(home);
  };
  const talk = `${home}/workshop?${current ? `page=${encodeURIComponent(current.id)}&` : ''}tab=chat`;
  const discussion = () => { setMenu(null); router.push(talk); };
  const share = async () => {
    setMenu(null);
    const how = await shareLink(window.location.pathname + window.location.search, document.title);
    if (how === 'copied') setToast('Link copied');
  };

  // The latest actions, for the touch listeners (set up once).
  const act = useRef<(r: GestureResult) => void>(() => {});
  useEffect(() => {
    act.current = (r) => {
      if (r === 'tap') goHome();
      else if (r === 'swipe-up') { markUsed('up'); openTools(); }
      else if (r === 'swipe-down') { markUsed('down'); builders(true); }
    };
  });

  // A finger on the bar's button. Touch events, not pointers: on an iPhone Safari cancels the pointer of a touch that
  // lands while the page glides (useTrayDrag.ts). The touch is claimed as it lands (preventDefault), so the page
  // doesn't scroll under it, there's no click or long-press callout, and a glide stops.
  // The motion is written straight onto the slot as CSS variables (no React render per move): --hb-x and --hb-y (the
  // key following the finger), --hb-lean (what's inside leaning further), and --hb-up / --hb-down (how strongly each swipe hint shows). States are
  // data attributes: pressed, holding (the ring filling), held, armed (far enough to be a swipe).
  useEffect(() => {
    const el = btn.current, box = slot.current;
    if (!el || !box || variant !== 'bar') return;
    watchScrolling();
    let g: HomeGesture | null = null, id: number | null = null, timer = 0, ringTimer = 0, t0 = 0, x0 = 0, y0 = 0;
    let armed = false;
    const set = (name: string, v: string) => box.style.setProperty(name, v);
    const still = () => {
      set('--hb-x', '0px'); set('--hb-y', '0px'); set('--hb-lean', '0px'); set('--hb-up', '0'); set('--hb-down', '0');
      for (const k of ['pressed', 'holding', 'dragging', 'armed']) delete box.dataset[k];
    };
    const done = () => {
      clearTimeout(timer); clearTimeout(ringTimer);
      g = null; id = null; armed = false;
      delete el.dataset.pressed;
      still();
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
      t0 = performance.now();
      x0 = t.clientX; y0 = t.clientY;
      g = new HomeGesture(t.clientX, t.clientY, t0, glide);
      id = t.identifier;
      el.dataset.pressed = '';
      delete box.dataset.hint;
      delete box.dataset.held;
      box.dataset.pressed = '';
      if (!glide) ringTimer = window.setTimeout(() => { if (g && !g.dragging) box.dataset.holding = ''; }, HOME_MOTION.ringDelayMs);
      timer = window.setTimeout(() => {
        if (g?.holdDue(t0 + GESTURE.holdMs)) {
          haptic();
          markUsed('hold');
          box.dataset.held = '';
          delete box.dataset.holding;
          setFromMore(false);
          setMenu('hold');
        }
      }, GESTURE.holdMs);
    };
    const move = (e: TouchEvent) => {
      const t = find(e);
      if (!g || !t) return;
      e.preventDefault();
      g.move(t.clientX, t.clientY);
      if (!g.dragging || g.stopper) return;
      clearTimeout(timer); clearTimeout(ringTimer);
      delete box.dataset.holding;
      box.dataset.dragging = '';
      const dx = t.clientX - x0, dy = t.clientY - y0;
      // A swipe needs to be mostly upright: past that, no hint and no lean.
      const upright = Math.abs(dx) <= Math.abs(dy) * GESTURE.swipeMaxSideways;
      const y = follow(dy), x = follow(dx, HOME_MOTION.followRatio / 2, HOME_MOTION.followMaxPx / 2);
      set('--hb-x', `${x.toFixed(1)}px`);
      set('--hb-y', `${y.toFixed(1)}px`);
      set('--hb-lean', `${(upright ? y * HOME_MOTION.lean : 0).toFixed(1)}px`);
      const s = upright ? hintStrength(dy, GESTURE.swipeMinPx) : 0;
      set('--hb-up', dy < 0 ? s.toFixed(2) : '0');
      set('--hb-down', dy > 0 ? s.toFixed(2) : '0');
      // Far enough to be a swipe: the hint turns solid, with a light tick the first time.
      const now = s >= 1;
      if (now !== armed) {
        armed = now;
        if (now) { box.dataset.armed = ''; haptic(); } else delete box.dataset.armed;
      }
    };
    const end = (e: TouchEvent) => {
      const t = find(e);
      if (!g || !t) return;
      const r = g.end(t.clientX, t.clientY, performance.now());
      done();
      act.current(r);
    };
    const cancel = (e: TouchEvent) => { if (g && find(e)) { g.cancel(); done(); } };
    const scrolled = () => {
      if (!g) return;
      g.scrolled();
      clearTimeout(ringTimer);
      delete box.dataset.holding;
    };
    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', cancel);
    window.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      clearTimeout(timer); clearTimeout(ringTimer);
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
      window.removeEventListener('scroll', scrolled);
    };
  }, [variant]);

  // Once the menu closes, the key lets go of its "held" look.
  useEffect(() => {
    if (menu === null) delete slot.current?.dataset.held;
  }, [menu]);

  // The idle hint: when the page has been still for a while (no touch, scroll or key), the key quietly shows one
  // gesture this device hasn't used yet: it tips up with "Builder tools" beside it, fills its hold ring, or dips with
  // "Builders". At most once a page visit and a minute apart; never under reduced motion, never with a menu or sheet
  // open, and gone the moment anything happens.
  const open = menu !== null || tools;
  useEffect(() => {
    const box = slot.current;
    if (!box || variant !== 'bar' || open || reduced()) return;
    let timer = 0, endTimer = 0, played = false;
    const stop = () => { clearTimeout(endTimer); delete box.dataset.hint; };
    const wait = () => {
      clearTimeout(timer);
      stop();
      if (played) return;
      timer = window.setTimeout(play, HOME_MOTION.idleAfterMs);
    };
    const play = () => {
      if (document.visibilityState !== 'visible' || box.dataset.pressed !== undefined) return wait();
      let shown = 0;
      try {
        const at = Number(sessionStorage.getItem(HINT_AT) || 0);
        if (Date.now() - at < HOME_MOTION.idleGapMs) return;
        shown = Number(localStorage.getItem(HINTS_SEEN) || 0);
      } catch { return; }
      const h = nextHint(readUsed(), shown);
      if (!h) return;
      played = true;
      try {
        sessionStorage.setItem(HINT_AT, String(Date.now()));
        localStorage.setItem(HINTS_SEEN, String(shown + 1));
      } catch { /* fine */ }
      box.dataset.hint = h;
      endTimer = window.setTimeout(stop, HOME_MOTION.idleHintMs);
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
  }, [variant, open, path]);

  // Right-click (a mouse) opens the whole menu. A phone's long-press is the hold, handled above.
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (performance.now() - lastTouch.current < 800 || btn.current?.dataset.pressed !== undefined) return;
    setFromMore(false);
    setMenu('all');
  };

  const menuBox = (
    <Popover anchor={fromMore ? more : btn} open={menu !== null}
      onClose={closeMenu} align={variant === 'bar' && side === 'right' ? 'end' : 'start'} boxClassName="hb-menu" label={menu === 'hold' ? 'Page tools' : 'Home button menu'}>
      <div role="menu" aria-label={menu === 'hold' ? 'Page tools' : 'Home button menu'} className="grid min-w-52 gap-0.5 text-sm" data-home-menu={menu ?? undefined}>
        {menu === 'all' && (
          <>
            <MenuItem onClick={goHome} icon={<House size={15} aria-hidden="true" />}>{gameTitle} home</MenuItem>
            <MenuItem onClick={openTools} icon={<Hammer size={15} aria-hidden="true" />} note="Workshop, waiting updates, add">
              Builder tools{current ? ` for ${current.title}` : ''}
            </MenuItem>
            <MenuItem onClick={() => builders()} icon={<Users size={15} aria-hidden="true" />}>Builders and supporters</MenuItem>
            <hr className="my-0.5 border-line" />
          </>
        )}
        <MenuItem onClick={back} icon={<ArrowLeft size={15} aria-hidden="true" />}>Back</MenuItem>
        <MenuItem onClick={discussion} icon={<MessageCircle size={15} aria-hidden="true" />}>Discussion</MenuItem>
        <MenuItem onClick={share} icon={<Share2 size={15} aria-hidden="true" />}>Share</MenuItem>
        {menu === 'all' && variant === 'bar' && (
          <>
            <hr className="my-0.5 border-line" />
            <MenuItem onClick={() => { setMenu(null); setSide(side === 'right' ? 'left' : 'right'); }} icon={<ArrowLeftRight size={15} aria-hidden="true" />}>
              Move this button to the {side === 'right' ? 'left' : 'right'}
            </MenuItem>
          </>
        )}
      </div>
    </Popover>
  );
  const sheet = tools && ToolsSheet && (
    <ToolsSheet gameId={gameId} page={current} pages={pages} talkHref={talk} onClose={() => setTools(false)} />
  );
  const toastBox = toast && (
    <SkinPortal>
      <p role="status" className="fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-(--z-toast) mx-auto w-max rounded-full bg-ink px-4 py-2 text-sm font-bold text-white shadow-soft">{toast}</p>
    </SkinPortal>
  );
  // The "…": in the keyboard's path and shown when focused (or pointed at with a mouse), never in a finger's way.
  const moreButton = (
    <button ref={more} type="button" onClick={() => { setFromMore(true); setMenu(menu === 'all' ? null : 'all'); }} aria-haspopup="menu" aria-expanded={menu === 'all'}
      aria-label="More: builder tools, builders, page tools" data-home-more
      className="pointer-events-none absolute -right-1 -top-1 z-10 grid size-6 place-items-center rounded-full bg-card text-ink opacity-0 shadow-soft ring-1 ring-line focus:pointer-events-auto focus:opacity-100 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100">
      <MoreHorizontal size={14} aria-hidden="true" />
    </button>
  );

  if (variant === 'side') {
    return (
      <div className="group relative">
        <Link ref={btn} href={home} prefetch onContextMenu={onContextMenu} aria-current={!current && path === home ? 'page' : undefined}
          className={'flex items-center gap-3 rounded-2xl p-2 hover:bg-card ' + (path === home ? 'bg-card ring-1 ring-line' : '')}>
          {children}
        </Link>
        {moreButton}
        {menuBox}
        {sheet}
        {toastBox}
      </div>
    );
  }

  // The bar's button: the slot (placed left or right by CSS, from the bar's data-home-side), a bump of the bar's own
  // material behind the key (two drawings: smooth, and stepped for Pixel), the key itself on a steady hit area (the
  // face moves, the button doesn't, so a finger never slips off it), the hold ring, and the two swipe hints beside it.
  return (
    <div ref={slot} className="hb-slot group" data-side={side}>
      <svg className="hb-cradle hb-cradle-smooth" viewBox="0 0 94 24" width="94" height="24" aria-hidden="true">
        <path className="hb-cradle-fill" d="M0 20.5C7 20.5 9 18 10 14L12 7C13 3.5 15.5 2 19 2H75C78.5 2 81 3.5 82 7L84 14C85 18 87 20.5 94 20.5V24H0Z" />
        <path className="hb-cradle-line" d="M0 20.5C7 20.5 9 18 10 14L12 7C13 3.5 15.5 2 19 2H75C78.5 2 81 3.5 82 7L84 14C85 18 87 20.5 94 20.5" />
      </svg>
      <svg className="hb-cradle hb-cradle-steps" viewBox="0 0 94 24" width="94" height="24" shapeRendering="crispEdges" aria-hidden="true">
        <path className="hb-cradle-fill" d="M0 19H6V15H10V7H14V5H18V3H76V5H80V7H84V15H88V19H94V24H0Z" />
        <path className="hb-cradle-line" d="M0 19H6V15H10V7H14V5H18V3H76V5H80V7H84V15H88V19H94" />
      </svg>
      <button ref={btn} type="button" data-home-stick aria-describedby={hint} onContextMenu={onContextMenu}
        onClick={(e) => {
          // A finger is read by the touch listeners; this is a mouse click or the keyboard.
          if (performance.now() - lastTouch.current < 800) { e.preventDefault(); return; }
          goHome();
        }}
        className="hb-btn touch-none select-none [-webkit-touch-callout:none]">
        <span className="hb-face">
          <span className="hb-ring" aria-hidden="true" />
          <HouseFlag />
          <span className="hb-label">Home</span>
        </span>
      </button>
      <span className="hb-hint hb-hint-up pop" aria-hidden="true"><ArrowUp size={13} strokeWidth={2.6} />Builder tools</span>
      <span className="hb-hint hb-hint-down pop" aria-hidden="true"><ArrowDown size={13} strokeWidth={2.6} />Builders</span>
      <span className="hb-hint hb-hint-hold pop" aria-hidden="true">Hold for page tools</span>
      <span id={hint} className="sr-only">Swipe up for builder tools, down for the builders, or hold for Back, Discussion and Share. The menu beside it has them all.</span>
      {moreButton}
      {menuBox}
      {sheet}
      {toastBox}
    </div>
  );
}
