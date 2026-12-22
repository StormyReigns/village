'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Hammer, House, MessageCircle, MoreHorizontal, Share2, Users } from 'lucide-react';
import { GESTURE, HomeGesture, type GestureResult } from '@/lib/home-gesture';
import { stopGlide } from '@/lib/scroll-lock';
import { shareLink } from '@/components/ShareButton';
import { SkinPortal } from '@/components/SkinPortal';
import { MenuItem, Popover } from '@/app/g/[game]/workshop/chat/Popover';
import type { NavPage } from './AppNav';

// The smart Home button (Build 22, working name V-Stick; docs/home-button.md). Working version: plain styling, the
// look comes in Build 23. In the game app's bottom bar, one button reads four gestures (src/lib/home-gesture.ts):
//   tap         the game's home (a step in history, so Back returns to the same spot)
//   swipe up    builder tools for the Page you're on (HomeTools.tsx)
//   swipe down  the game's Builders page (/g/<game>/credits)
//   hold        page tools: Back, Discussion, Share (the chat's message menu look)
// With a mouse or keyboard a click is the tap, and a menu (right-click, or the "…" that shows on focus) has
// everything else, so nothing is phone-only. On computers the sidebar's "App home" carries the same menu.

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
  const path = usePathname() || '';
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
  const builders = useCallback(() => { setMenu(null); router.push(`${home}/credits`); }, [router, home]);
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
      else if (r === 'swipe-up') openTools();
      else if (r === 'swipe-down') builders();
    };
  });

  // A finger on the bar's button. Touch events, not pointers: on an iPhone Safari cancels the pointer of a touch that
  // lands while the page glides (useTrayDrag.ts). The touch is claimed as it lands (preventDefault), so the page
  // doesn't scroll under it, there's no click or long-press callout, and a glide stops.
  useEffect(() => {
    const el = btn.current;
    if (!el || variant !== 'bar') return;
    watchScrolling();
    let g: HomeGesture | null = null, id: number | null = null, timer = 0, t0 = 0;
    const done = () => { clearTimeout(timer); g = null; id = null; delete el.dataset.pressed; lastTouch.current = performance.now(); };
    const find = (e: TouchEvent) => [...e.changedTouches].find((t) => t.identifier === id);
    const start = (e: TouchEvent) => {
      e.preventDefault();
      if (g) return; // one finger at a time
      const t = e.changedTouches[0];
      const glide = gliding();
      // A touch while the page glides only stops it (it's never a tap).
      if (glide) stopGlide();
      t0 = performance.now();
      g = new HomeGesture(t.clientX, t.clientY, t0, glide);
      id = t.identifier;
      el.dataset.pressed = '';
      timer = window.setTimeout(() => {
        if (g?.holdDue(t0 + GESTURE.holdMs)) { haptic(); setFromMore(false); setMenu('hold'); }
      }, GESTURE.holdMs);
    };
    const move = (e: TouchEvent) => {
      const t = find(e);
      if (!g || !t) return;
      e.preventDefault();
      g.move(t.clientX, t.clientY);
      if (g.dragging) clearTimeout(timer);
    };
    const end = (e: TouchEvent) => {
      const t = find(e);
      if (!g || !t) return;
      const r = g.end(t.clientX, t.clientY, performance.now());
      done();
      act.current(r);
    };
    const cancel = (e: TouchEvent) => { if (g && find(e)) { g.cancel(); done(); } };
    const scrolled = () => g?.scrolled();
    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', cancel);
    window.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      clearTimeout(timer);
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
      window.removeEventListener('scroll', scrolled);
    };
  }, [variant]);

  // Right-click (a mouse) opens the whole menu. A phone's long-press is the hold, handled above.
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (performance.now() - lastTouch.current < 800 || btn.current?.dataset.pressed !== undefined) return;
    setFromMore(false);
    setMenu('all');
  };

  const menuBox = (
    <Popover anchor={fromMore ? more : btn} open={menu !== null}
      onClose={closeMenu} align="start" label={menu === 'hold' ? 'Page tools' : 'Home button menu'}>
      <div role="menu" aria-label={menu === 'hold' ? 'Page tools' : 'Home button menu'} className="grid min-w-52 gap-0.5 text-sm" data-home-menu={menu ?? undefined}>
        {menu === 'all' && (
          <>
            <MenuItem onClick={goHome} icon={<House size={15} aria-hidden="true" />}>{gameTitle} home</MenuItem>
            <MenuItem onClick={openTools} icon={<Hammer size={15} aria-hidden="true" />} note="Workshop, waiting updates, add">
              Builder tools{current ? ` for ${current.title}` : ''}
            </MenuItem>
            <MenuItem onClick={builders} icon={<Users size={15} aria-hidden="true" />}>Builders and supporters</MenuItem>
            <hr className="my-0.5 border-line" />
          </>
        )}
        <MenuItem onClick={back} icon={<ArrowLeft size={15} aria-hidden="true" />}>Back</MenuItem>
        <MenuItem onClick={discussion} icon={<MessageCircle size={15} aria-hidden="true" />}>Discussion</MenuItem>
        <MenuItem onClick={share} icon={<Share2 size={15} aria-hidden="true" />}>Share</MenuItem>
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

  return (
    <div className="group relative -mt-3.5 w-[4.25rem] shrink-0 self-start pl-1">
      <button ref={btn} type="button" data-home-stick aria-describedby={hint} onContextMenu={onContextMenu}
        onClick={(e) => {
          // A finger is read by the touch listeners; this is a mouse click or the keyboard.
          if (performance.now() - lastTouch.current < 800) { e.preventDefault(); return; }
          goHome();
        }}
        className="grid h-16 w-16 touch-none select-none place-items-center content-center gap-0.5 rounded-2xl bg-ink text-white shadow-soft ring-2 ring-card [-webkit-touch-callout:none] data-[pressed]:scale-95">
        <House size={22} aria-hidden="true" />
        <span className="text-[0.6875rem] font-bold leading-none">Home</span>
      </button>
      <span id={hint} className="sr-only">Swipe up for builder tools, down for the builders, or hold for Back, Discussion and Share. The menu beside it has them all.</span>
      {moreButton}
      {menuBox}
      {sheet}
      {toastBox}
    </div>
  );
}
