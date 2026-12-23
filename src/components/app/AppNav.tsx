'use client';

import Link from 'next/link';
import { WorkshopLink } from '@/components/PageLinks';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, Hammer, MessagesSquare } from 'lucide-react';
import type { Tint } from '@/data/pages';
import { NavSymbol } from '@/components/Icon';
import { TINT } from './tint';
import { Piece } from '@/components/Piece';
import { initials } from './entries';
import { HomeStick } from './HomeStick';
import { usePagePath } from '@/components/usePagePath';
import { useHomeSide } from './useHomeSide';
import { HOME_SIDE_JS } from '@/lib/home-side';
import { homeMotionCss } from '@/lib/home-motion';

export interface NavPage {
  id: string; title: string; short: string; icon: string; tint: Tint; count: number;
  /** Its Blocks, for the Home button's builder tools; `add`: entries can be added to it. */
  blocks: { id: string; title: string; add: boolean }[];
}
export interface NavGame { id: string; shortTitle: string; cover?: string }

/** The game's badge: an ink piece with its initials, or its cover cut to the piece. */
function GameMark({ game }: { game: NavGame }) {
  return <Piece size={44} color="var(--ink)" image={game.cover}>{game.cover ? null : initials(game.shortTitle)}</Piece>;
}

/**
 * The game app's navigation: a sidebar on computers, a bottom tab bar on phones. The ink
 * top bar (in the app's layout) carries the game's name, the Workshop and your account.
 */
export function AppNav({ game, pages }: { game: NavGame; pages: NavPage[] }) {
  const path = usePagePath();
  const home = `/g/${game.id}`;
  const current = pages.find((p) => path.startsWith(`${home}/${p.id}`));

  return (
    <>
      {/* Computers: sidebar */}
      <aside className="hidden lg:col-start-1 lg:row-start-1 lg:block">
        {/* One column the sidebar's width, so nothing inside can push it under the Blocks (the Look
            switch did, 2026-12-12). */}
        <div className="sticky top-20 grid grid-cols-[minmax(0,1fr)] gap-4">
          {/* "App home", with the Home button's menu on right-click or its "…" (Build 22). */}
          <HomeStick variant="side" gameId={game.id} gameTitle={game.shortTitle} pages={pages} current={current}>
            <GameMark game={game} />
            <span className="min-w-0">
              <span className="block truncate font-display text-lg leading-tight">{game.shortTitle}</span>
              <span className="block text-xs font-bold text-muted">App home</span>
            </span>
          </HomeStick>
          <nav aria-label="Pages" className="grid gap-1">
            {pages.map((p) => {
              const on = p.id === current?.id;
              const t = TINT[p.tint];
              return (
                <Link key={p.id} href={`${home}/${p.id}`} prefetch aria-current={on ? 'page' : undefined}
                  className={'flex items-center gap-3 rounded-2xl px-2 py-1.5 transition ' + (on ? `${t.soft} font-extrabold` : 'font-bold hover:bg-card-2')}>
                  <NavSymbol name={p.icon} color={`var(--${p.tint})`} on={on} />
                  <span className="min-w-0 flex-1 truncate text-ink">{p.title}</span>
                  {/* A Page of the player's own (Party) has no entries to count. */}
                  {p.count > 0 && <span className="text-xs text-muted">{p.count}</span>}
                </Link>
              );
            })}
          </nav>
          <div className="grid gap-1 px-2 text-sm font-bold">
            <Link href={`${home}/forum`} aria-current={path === `${home}/forum` ? 'page' : undefined}
              className={'flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-card hover:text-ink ' + (path === `${home}/forum` ? 'bg-card text-ink' : 'text-muted')}>
              <MessagesSquare size={16} className="text-sky" aria-hidden="true" /> Forum
            </Link>
            <WorkshopLink gameId={game.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-muted hover:bg-card hover:text-ink">
              <Hammer size={16} className="text-leaf" aria-hidden="true" /> Workshop
            </WorkshopLink>
            <Link href="/" className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-muted hover:bg-card hover:text-ink">
              <ArrowLeft size={16} aria-hidden="true" /> Village square
            </Link>
          </div>
        </div>
      </aside>

      <TabBar game={game} home={home} pages={pages} path={path} current={current} />
    </>
  );
}

// The row loops: it's laid out COPIES times over and you swipe through the middle copy.
// Whenever it comes to rest, the view hops back to the matching spot in the middle copy;
// every copy looks the same, so the hop can't be seen. Three copies each side is more than
// one fling can cross.
const COPIES = 7, MID = 3;
// A phone shows six tab widths: five whole tabs with the current one in the middle, and half
// a tab cut off at each edge, its symbol fading out, so it's plain the row goes on. The widest
// a tab gets is 5.5rem; with that and the bar's padding at the sides, the width at which every
// tab fits on screen is known in advance (and then the row doesn't loop).
// The Home button (Build 22) takes HOME px at one end (right by default, or left: Build 23); the tabs share the rest.
const TAB_MAX = 88, SIDES = 16, HOME = 68;
const TAB_WIDTH = 'w-[clamp(3.5rem,calc((100vw_-_1rem_-_68px)/6),5.5rem)]';
// Once per device, the first time the row loops, it gives a little nudge sideways and back.
const NUDGED = 'village:tabs-nudged';

// Slides the current tab to the middle of the row. This runs as a tiny script in the server's
// HTML, so the tab is already in the middle before the app has started. The bar can arrive a
// moment after the rest of the page, parked in a hidden holder until it's put in place; the
// script waits for that (checking once a frame, just before the screen is drawn), so the bar
// is never drawn in one place and then moved.
const CENTRE_JS = "(function(){var r=document.currentScript.parentNode.querySelector('.app-tabs'),n=0;(function f(){if(!r)return;if(r.closest('[hidden]')){if(n++<600)requestAnimationFrame(f);return}var e=r.querySelector('[data-centre]');if(e){var a=r.getBoundingClientRect(),b=e.getBoundingClientRect();r.scrollLeft+=b.left-a.left-(r.clientWidth-b.width)/2}})()})()";
function centre(r: HTMLElement, e: HTMLElement, smooth: boolean) {
  const a = r.getBoundingClientRect(), b = e.getBoundingClientRect();
  r.scrollTo({ left: r.scrollLeft + b.left - a.left - (r.clientWidth - b.width) / 2, behavior: smooth ? 'smooth' : 'instant' });
}
/** Of a tab's copies on screen, the one nearest the middle of the row (the shortest slide). */
function nearest(r: HTMLElement, id: string) {
  const mid = r.getBoundingClientRect().left + r.clientWidth / 2;
  let best: HTMLElement | null = null, gap = Infinity;
  for (const el of r.querySelectorAll<HTMLElement>(`[data-tab="${CSS.escape(id)}"]`)) {
    if (!el.offsetWidth) continue;
    const b = el.getBoundingClientRect(), d = Math.abs(b.left + b.width / 2 - mid);
    if (d < gap) { gap = d; best = el; }
  }
  return best;
}
const noChange = () => () => {};

const FORUM_TAB = ':forum';
interface Tab { id: string; href: string; label: string; icon: string; color: string }

/**
 * Phones: the Home button (HomeStick, Build 22) at the right (or the left, the player's choice), and every Page in one row beside it that you swipe
 * sideways, round and round, with the current Page slid to the middle (on the game's home, the first Page). Five tabs show on a phone, with half of the next ones
 * peeking in faded at the edges. When every tab fits (a tablet, say), there's one row, sitting
 * in the middle, that doesn't scroll. It keeps clear of the iPhone's home swipe at the bottom.
 */
function TabBar({ game, home, pages, path, current: page }: { game: NavGame; home: string; pages: NavPage[]; path: string; current?: NavPage }) {
  // The game's forum (docs/forums.md) is the last tab, after its Pages.
  const current = page?.id ?? (path === `${home}/forum` ? FORUM_TAB : '');
  const tabs: Tab[] = [
    ...pages.map((p) => ({ id: p.id, href: `${home}/${p.id}`, label: p.short, icon: p.icon, color: `var(--${p.tint})` })),
    { id: FORUM_TAB, href: `${home}/forum`, label: 'Forum', icon: 'MessagesSquare', color: 'var(--ink)' },
  ];
  // Five or fewer always fit on a phone beside the Home button.
  const loops = tabs.length > 5;
  const copies = loops ? COPIES : 1, mid = loops ? MID : 0;
  const fitsFrom = tabs.length * TAB_MAX + SIDES + HOME;
  // The tab the row centres on: the current Page's, or the first Page's on the game's home.
  const centreOn = current || tabs[0]?.id || '';

  // The tab you tap lights up and slides to the middle at once, before its Page has loaded.
  // That counts only until the address changes; after that the address decides.
  const [aim, setAim] = useState<string | null>(null);
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) { setLastPath(path); setAim(null); }
  const on = aim ?? current;
  const row = useRef<HTMLUListElement>(null);
  const tapped = useRef<string | null>(null);
  const tap = (id: string, el: HTMLElement) => {
    setAim(id);
    tapped.current = id;
    if (row.current) centre(row.current, el, true);
  };

  // Whenever the bar shows: straight to the middle, no slide. That's the first time, and also
  // coming back to the game from elsewhere on the site: Next.js keeps the game's screens
  // hidden meanwhile, and a hidden row forgets how far it was scrolled, so it would come back
  // at the far start (Home on the left, with nothing to swipe to). React runs the effects
  // again when it's shown, after first tidying up the old ones, which is how `live` knows.
  // After that, a smooth slide whenever the Page changes some other way (the back button, a
  // link inside a Page). A tab that was tapped is already sliding, so it's left to finish.
  const live = useRef(false);
  useLayoutEffect(() => () => { live.current = false; }, []);
  useLayoutEffect(() => {
    const r = row.current;
    const fresh = !live.current;
    live.current = true;
    const slid = !fresh && tapped.current === current;
    tapped.current = null;
    // A tapped tab is already sliding: nothing to measure, so the new Page isn't laid out early here.
    if (!r || slid) return;
    const el = fresh ? r.querySelector<HTMLElement>('[data-centre]') : nearest(r, centreOn);
    if (el) centre(r, el, !fresh);
  }, [current, centreOn]);

  // When the bar changes width (the phone turned sideways), the current tab goes straight
  // back to the middle.
  useEffect(() => {
    const r = row.current;
    if (!r) return;
    let width = r.clientWidth;
    const seen = new ResizeObserver(() => {
      if (r.clientWidth === width) return;
      width = r.clientWidth;
      const el = r.querySelector<HTMLElement>('[data-centre]');
      if (el) centre(r, el, false);
    });
    seen.observe(r);
    return () => seen.disconnect();
  }, []);

  // The loop's hop back to the middle copy, once the row is at rest: never while a finger is
  // on it, and only once a fling has fully stopped (no movement for a moment, or the browser
  // says scrolling ended). A mouse wheel moves the row sideways.
  useEffect(() => {
    const r = row.current;
    if (!r || !loops) return;
    const n = tabs.length;
    let down = false, timer = 0;
    const hop = () => {
      const first = r.children[0] as HTMLElement | undefined, middle = r.children[n * MID] as HTMLElement | undefined;
      if (down || !first?.offsetWidth || !middle) return; // copies hidden: everything fits
      const set = (middle.getBoundingClientRect().left - first.getBoundingClientRect().left) / MID;
      const at = Math.floor((r.scrollLeft + r.clientWidth / 2) / set);
      if (at !== MID) r.scrollLeft -= (at - MID) * set;
    };
    const settle = () => { clearTimeout(timer); timer = window.setTimeout(hop, 150); };
    const press = () => { down = true; clearTimeout(timer); };
    const lift = () => { down = false; settle(); };
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || !(r.children[0] as HTMLElement)?.offsetWidth) return;
      e.preventDefault();
      r.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? r.clientWidth : 1);
    };
    r.addEventListener('scroll', settle, { passive: true });
    r.addEventListener('scrollend', hop);
    r.addEventListener('touchstart', press, { passive: true });
    r.addEventListener('touchend', lift);
    r.addEventListener('touchcancel', lift);
    r.addEventListener('wheel', wheel, { passive: false });
    return () => {
      clearTimeout(timer);
      r.removeEventListener('scroll', settle);
      r.removeEventListener('scrollend', hop);
      r.removeEventListener('touchstart', press);
      r.removeEventListener('touchend', lift);
      r.removeEventListener('touchcancel', lift);
      r.removeEventListener('wheel', wheel);
    };
  }, [loops, tabs.length]);

  // The first time this device sees the row loop: a moment after the page shows, it slides
  // along about half a tab and back, a hint that it moves. Never for people who turn motion
  // down on their phone.
  useEffect(() => {
    const r = row.current;
    if (!r || !loops || !(r.children[0] as HTMLElement)?.offsetWidth) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try { if (localStorage.getItem(NUDGED)) return; } catch { return; }
    let start = 0;
    const timers = [
      window.setTimeout(() => {
        try { localStorage.setItem(NUDGED, '1'); } catch { /* still nudge this once */ }
        start = r.scrollLeft;
        r.style.scrollSnapType = 'none';
        r.scrollTo({ left: start + r.clientWidth / 10, behavior: 'smooth' });
      }, 900),
      window.setTimeout(() => r.scrollTo({ left: start, behavior: 'smooth' }), 1350),
      window.setTimeout(() => { r.style.scrollSnapType = ''; }, 1900),
    ];
    return () => { timers.forEach(clearTimeout); r.style.scrollSnapType = ''; };
  }, [loops]);

  // True only while the server's HTML is what's on screen (and while the app takes it over).
  const firstPaint = useSyncExternalStore(noChange, () => false, () => true);
  // Which end the Home button sits at (Build 23). On a full page load the script below sets it before the bar is
  // drawn, from this device's choice; the app agrees once it has started (and may take the account's choice).
  const [side] = useHomeSide();

  return (
    <nav aria-label="Pages" data-home-side={side} suppressHydrationWarning className="fixed inset-x-0 bottom-0 z-(--z-tray) flex items-start border-t border-line bg-card/95 pb-[max(0.25rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] backdrop-blur lg:hidden">
      {firstPaint && <script dangerouslySetInnerHTML={{ __html: HOME_SIDE_JS }} />}
      {/* The Home button's timings (src/lib/home-motion.ts), for it, its sheet and its menu. */}
      <style>{homeMotionCss}</style>
      {/* While it loops, both edges fade (there's always more), and a seam stands where the loop
          joins, just before Home: a short upright line in the gap between two tabs, so as the row
          turns you can see where it starts over. Once every tab fits, the copies and the seam go. */}
      {loops && <style>{`.app-tabs{mask-image:linear-gradient(to right,transparent,#000 40px,#000 calc(100% - 40px),transparent)}.app-tab-seam{position:relative}.app-tab-seam::before{content:"";position:absolute;left:-1px;top:8px;height:30px;width:2px;border-radius:2px;background:color-mix(in srgb,var(--muted) 45%,transparent)}@media (min-width:${fitsFrom}px){.app-tab-copy{display:none}.app-tabs{mask-image:none}.app-tab-seam::before{display:none}.app-tabs-frame::before,.app-tabs-frame::after{display:none}}`}</style>}
      <HomeStick variant="bar" gameId={game.id} gameTitle={game.shortTitle} pages={pages} current={page} />
      {/* The row's frame: a skin can stand hard edges at its ends that the row slides behind (Pixel's wooden posts). */}
      <div className="app-tabs-frame relative flex min-w-0 flex-1" data-loops={loops || undefined}>
      <ul ref={row} className="app-tabs chip-strip flex w-full min-w-0 snap-x snap-proximity overflow-x-auto pt-1.5 pointer-fine:snap-none">
        {Array.from({ length: copies }, (_, c) => tabs.map((t, i) => (
          <TabLink key={`${c}:${t.id}`} tab={t} on={on === t.id} copy={c !== mid} seam={loops && i === 0} centre={c === mid && t.id === centreOn}
            edge={c !== mid ? undefined : i === 0 ? 'first' : i === tabs.length - 1 ? 'last' : undefined} onTap={tap} />
        )))}
      </ul>
      </div>
      {firstPaint && <script dangerouslySetInnerHTML={{ __html: CENTRE_JS }} />}
    </nav>
  );
}

/**
 * A tab: the Page's symbol in gray, or in a piece of its color when you're on it. Home is no
 * longer in the row: it's the Home button beside it (Build 22). The loop's copies are hidden
 * from screen readers and the keyboard, which get the one real row.
 */
function TabLink({ tab, on, copy, seam, centre, edge, onTap }: {
  tab: Tab; on: boolean; copy: boolean; seam: boolean; centre: boolean; edge?: 'first' | 'last'; onTap: (id: string, el: HTMLElement) => void;
}) {
  const rest = 'var(--muted)';
  return (
    <li data-tab={tab.id} data-centre={centre || undefined} aria-hidden={copy || undefined}
      className={`${TAB_WIDTH} shrink-0 snap-center ${copy ? 'app-tab-copy' : ''} ${seam ? 'app-tab-seam' : ''} ${edge === 'first' ? 'ml-auto' : edge === 'last' ? 'mr-auto' : ''}`}>
      <Link href={tab.href} prefetch={!copy} tabIndex={copy ? -1 : undefined} aria-current={on && !copy ? 'page' : undefined}
        onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) onTap(tab.id, e.currentTarget.parentElement!); }}
        className={'flex flex-col items-center gap-0.5 rounded-2xl px-0.5 py-1 text-center text-xs font-bold leading-tight ' + (on ? 'text-ink' : 'text-muted')}>
        <NavSymbol name={tab.icon} color={on ? tab.color : rest} on={on} size={44} />
        <span className="w-full truncate">{tab.label}</span>
      </Link>
    </li>
  );
}
