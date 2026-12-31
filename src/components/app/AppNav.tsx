'use client';

import Link from 'next/link';
import { WorkshopLink } from '@/components/PageLinks';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { ArrowLeft, Hammer } from 'lucide-react';
import type { Route, Tint } from '@/data/pages';
import { NavSymbol } from '@/components/Icon';
import { TINT } from './tint';
import { Piece, pieceHeight } from '@/components/Piece';
import { initials } from './entries';
import { HomeStick } from './HomeStick';
import { usePagePath } from '@/components/usePagePath';
import { useHomeSide } from './useHomeSide';
import { HOME_SIDE_JS } from '@/lib/home-side';
import { homeMotionCss } from '@/lib/home-motion';
import { useBadge } from '@/components/chat/badge';
import { BubbleArt } from '@/components/chat/BubbleArt';
import { LiveDot } from '@/components/forum/LiveDot';
import { useForumNews } from '@/components/forum/news';
import { useViewAsSetting } from '@/components/viewAs';
import { badgeText } from '@/lib/chat-bubble';
import { forumsHref } from '@/lib/forum';
import { toPageTop } from '@/lib/page-top';
import { LIVE } from '@/lib/forum-live';
import { CHAT_GREEN, NAV_COLOR, labelSize, tabFit, tabMin, tabsRoom, tabWidths } from '@/lib/nav-tabs';
import { glide } from '@/lib/motion';

export interface NavPage {
  id: string; title: string; short: string; icon: string; tint: Tint; count: number;
  /** Its Blocks, for the Home button's quick actions; `add`: entries can be added to it. */
  blocks: { id: string; title: string; add: boolean }[];
  /** Something on it differs by route. */
  byRoute: boolean;
  /** It has a Planner: its symbol is cut like what can be put in it (docs/blocks/my-play.md). */
  party?: boolean;
}
export interface NavGame { id: string; shortTitle: string; cover?: string; routes: { key: Route; label: string }[]; routeQuestion?: string }

/** The game's badge: an ink piece with its initials, or its cover cut to the piece. */
function GameMark({ game }: { game: NavGame }) {
  return <Piece size={44} color="var(--ink)" image={game.cover}>{game.cover ? null : initials(game.shortTitle)}</Piece>;
}

interface ForumNews { /** The number: what's new for you, and a moderator's reports. */ text: string; reports: boolean; /** When its forum was last spoken in. */ news: string | null }
const forumName = ({ text }: ForumNews) => (text ? `Forum, ${text} new for you` : undefined);
const ForumCount = ({ forum }: { forum: ForumNews }) => forum.text && <span aria-hidden="true" data-badge data-reports={forum.reports ? '' : undefined} className={'count-badge ' + (forum.reports ? 'bg-report! text-white!' : '')}>{forum.text}</span>;

/** Forum's symbol in navigation: the header's green chat bubble, filled, so it stands out from the Pages' line symbols. In a gem only when you're on it. */
function ForumSymbol({ on = false, size }: { on?: boolean; size: number }) {
  if (on) return <Piece size={size} color={CHAT_GREEN}><span className="forum-bubble" data-on><BubbleArt width={Math.round(size * 0.52)} /></span></Piece>;
  return <span className="forum-bubble grid shrink-0 place-items-center" style={{ width: size, height: pieceHeight(size) }}><BubbleArt width={size === 44 ? 38 : 32} /></span>;
}

/**
 * The game app's navigation: a sidebar on computers, a bottom tab bar on phones. The ink
 * top bar (in the app's layout) carries the game's name, the Workshop and your account.
 */
export function AppNav({ game, pages, bar = false }: { game: NavGame; pages: NavPage[]; /** Only the bar (the forum has no sidebar). */ bar?: boolean }) {
  const path = usePagePath();
  const home = `/g/${game.id}`;
  const current = pages.find((p) => path.startsWith(`${home}/${p.id}`));
  const news = useForumNews(game.id);
  const badge = useBadge(), reports = useViewAsSetting() === 'self' ? badge.reports : 0;
  const forum: ForumNews = { text: badgeText(badge.count + reports), reports: reports > 0, news };

  return (
    <>
      {/* Computers: sidebar */}
      {!bar && <aside className="hidden lg:col-start-1 lg:row-start-1 lg:block">
        {/* One column the sidebar's width, so nothing inside can push it under the Blocks (the Look
            switch did, 2026-12-12). */}
        <div className="sticky top-24 grid grid-cols-[minmax(0,1fr)] gap-4">
          {/* "App home", with the Home button's menu on right-click or its "…" (Build 22). */}
          <HomeStick variant="side" game={game} pages={pages} current={current}>
            <GameMark game={game} />
            <span className="min-w-0">
              <span className="block truncate font-display text-lg leading-tight">{game.shortTitle}</span>
              <span className="block text-xs font-bold text-muted">App home</span>
            </span>
          </HomeStick>
          <nav aria-label="Pages" className="grid gap-1">
            {/* First, a tile of its own: it's where everyone talks. */}
            <Link href={forumsHref(game.id)} data-forum-tile aria-label={forumName(forum)} className="forum-tile mb-2 flex items-center gap-3 rounded-2xl px-2 py-1.5 font-extrabold transition">
              <ForumSymbol size={40} />
              <span className="min-w-0 flex-1 truncate text-ink">Forum</span>
              {news && <LiveDot at={news} ms={LIVE.tabMs} />}
              <ForumCount forum={forum} />
            </Link>
            {pages.map((p) => {
              const on = p.id === current?.id;
              const t = TINT[p.tint];
              return (
                <Link key={p.id} href={`${home}/${p.id}`} prefetch aria-current={on ? 'page' : undefined}
                  className={'flex items-center gap-3 rounded-2xl px-2 py-1.5 transition ' + (on ? `${t.soft} font-extrabold` : 'font-bold hover:bg-card-2')}>
                  <NavSymbol name={p.icon} color={`var(--${p.tint})`} on={on} cut={p.party ? 'rest' : undefined} />
                  <span className="min-w-0 flex-1 truncate text-ink">{p.title}</span>
                  {/* A Page of the player's own (Party) has no entries to count. */}
                  {p.count > 0 && <span className="text-xs text-muted">{p.count}</span>}
                </Link>
              );
            })}
          </nav>
          <div className="grid gap-1 px-2 text-sm font-bold">
            <WorkshopLink gameId={game.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-muted hover:bg-card hover:text-ink">
              <Hammer size={16} className="text-leaf" aria-hidden="true" /> Workshop
            </WorkshopLink>
            <Link href="/" className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-muted hover:bg-card hover:text-ink">
              <ArrowLeft size={16} aria-hidden="true" /> Village square
            </Link>
          </div>
        </div>
      </aside>}

      <TabBar game={game} home={home} pages={pages} path={path} current={current} forum={forum} />
    </>
  );
}

// The row loops: it's laid out COPIES times over and you swipe through the middle copy.
// Whenever it comes to rest, the view hops back to the matching spot in the middle copy;
// every copy looks the same, so the hop can't be seen. Three copies each side is more than
// one fling can cross.
const COPIES = 7, MID = 3;
// The bar is two parts (Build 46): the tabs, scrolling in their own area, and Home's slot, with a thin divider between
// them. The area shows whole tabs and exactly half of the next one, cut hard at its edge, so it's plain the row goes on
// (src/lib/nav-tabs.ts has the widths and the colors). On the game's home the row starts at its first Page; on a Page
// that Page's tab takes the middle place, with its neighbours on both sides.
// Once per device, the first time the row loops, it gives a little nudge sideways and back.
const NUDGED = 'village:tabs-nudged';

// Puts the current tab in its place in the row. This runs as a tiny script in the server's
// HTML, so the tab is already there before the app has started. The bar can arrive a
// moment after the rest of the page, parked in a hidden holder until it's put in place; the
// script waits for that (checking once a frame, just before the screen is drawn), so the bar
// is never drawn in one place and then moved. `data-first`: the tab goes first in the row, not in the middle.
const PLACE_JS = "(function(){var r=document.currentScript.parentNode.querySelector('.app-tabs'),n=0;(function f(){if(!r)return;if(r.closest('[hidden]')){if(n++<600)requestAnimationFrame(f);return}var e=r.querySelector('[data-place]');if(e){var a=r.getBoundingClientRect(),b=e.getBoundingClientRect(),k=r.hasAttribute('data-first')?0:Math.floor(Math.floor(r.clientWidth/b.width)/2);r.scrollLeft+=b.left-a.left-k*b.width}})()})()";
function place(r: HTMLElement, e: HTMLElement, first: boolean, smooth: boolean) {
  const a = r.getBoundingClientRect(), b = e.getBoundingClientRect();
  const before = first ? 0 : Math.floor(Math.floor(r.clientWidth / b.width) / 2);
  r.scrollTo({ left: r.scrollLeft + b.left - a.left - before * b.width, behavior: smooth ? glide() : 'instant' });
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
interface Tab { id: string; href: string; label: string; icon: string; /** Its gem's color when you're on it. */ color: string; /** Its symbol's when you're not. */ rest: string; party?: boolean }

/**
 * Phones: every Page in one row that you swipe sideways, round and round, and the Home button (HomeStick) in a slot of
 * its own at the right (or the left, the player's choice). The tabs stop at the divider beside that slot and never slide
 * under it. When every tab fits (a tablet, say), there's one row, sitting
 * in the middle, that doesn't scroll. It keeps clear of the iPhone's home swipe at the bottom.
 */
function TabBar({ game, home, pages, path, current: page, forum }: { game: NavGame; home: string; pages: NavPage[]; path: string; current?: NavPage; /** The Forum tab wears the chat bubble's number, the bubble being away on a phone here (Build 61). */ forum: ForumNews }) {
  // The forum home (docs/forums.md), with this game's forum first, is the last tab, after its Pages.
  const current = page?.id ?? (path === `${home}/forum` || path === forumsHref(game.id) ? FORUM_TAB : '');
  const tabs: Tab[] = [
    ...pages.map((p) => ({ id: p.id, href: `${home}/${p.id}`, label: p.short, icon: p.icon, color: `var(--${p.tint})`, rest: NAV_COLOR[p.tint], party: p.party })),
    { id: FORUM_TAB, href: forumsHref(game.id), label: 'Forum', icon: '', color: CHAT_GREEN, rest: CHAT_GREEN },
  ];
  // Three always fit on a phone beside the Home button.
  const loops = tabs.length > 3;
  const copies = loops ? COPIES : 1, mid = loops ? MID : 0;
  const min = tabMin(tabs.map((t) => t.label));
  // The tab the row is placed by: the current Page's, in the middle, or the first Page's, first, on the game's home.
  const first = !current;
  const placeBy = current || tabs[0]?.id || '';

  // The tab you tap lights up and slides to its place at once, before its Page has loaded.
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
    if (row.current) place(row.current, el, false, true);
  };

  // Whenever the bar shows: straight to its place, no slide. That's the first time, and also
  // coming back to the game from elsewhere on the site: Next.js keeps the game's screens
  // hidden meanwhile, and a hidden row forgets how far it was scrolled, so it would come back
  // at the far start (with nothing before it to swipe to). React runs the effects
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
    const el = fresh ? r.querySelector<HTMLElement>('[data-place]') : nearest(r, placeBy);
    if (el) place(r, el, first, !fresh);
  }, [current, placeBy, first]);

  // When the bar changes width (the phone turned sideways), the current tab goes straight
  // back to its place.
  useEffect(() => {
    const r = row.current;
    if (!r) return;
    let width = r.clientWidth;
    const seen = new ResizeObserver(() => {
      if (r.clientWidth === width) return;
      width = r.clientWidth;
      const el = r.querySelector<HTMLElement>('[data-place]');
      if (el) place(r, el, r.hasAttribute('data-first'), false);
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
        r.scrollTo({ left: start + r.clientWidth / 10, behavior: glide() });
      }, 900),
      window.setTimeout(() => r.scrollTo({ left: start, behavior: glide() }), 1350),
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
    <nav aria-label="Pages" data-home-side={side} suppressHydrationWarning style={{ '--tabs-room': `${tabsRoom(min)}px` } as CSSProperties} className="fixed inset-x-0 bottom-0 z-(--z-tray) flex border-t border-line bg-card lg:hidden">
      {firstPaint && <script dangerouslySetInnerHTML={{ __html: HOME_SIDE_JS }} />}
      {/* The Home button's timings (src/lib/home-motion.ts), for its menu and its sheet on a computer. */}
      <style>{homeMotionCss}</style>
      <style>{tabWidths(tabs.length, min)}</style>
      <HomeStick variant="bar" game={game} pages={pages} current={page} />
      {/* The tabs' own part of the bar: they're measured against it, and cut hard at its edges (each skin draws the edge
          at the divider its own way). */}
      <div className="app-tabs-frame relative min-w-0 flex-1">
      <ul ref={row} data-fit={tabFit(tabs.length, min)} data-first={first || undefined} className="app-tabs chip-strip flex w-full snap-x snap-mandatory overflow-x-auto pointer-fine:snap-none">
        {Array.from({ length: copies }, (_, c) => tabs.map((t, i) => (
          <TabLink key={`${c}:${t.id}`} tab={t} forum={t.id === FORUM_TAB ? forum : undefined} on={on === t.id} copy={c !== mid} placed={c === mid && t.id === placeBy}
            edge={c !== mid ? undefined : i === 0 ? 'first' : i === tabs.length - 1 ? 'last' : undefined} onTap={tap} />
        )))}
      </ul>
      </div>
      {firstPaint && <script dangerouslySetInnerHTML={{ __html: PLACE_JS }} />}
    </nav>
  );
}

/**
 * A tab: the Page's symbol in its color, a bit muted, or in a gem of its full color when you're on it. The words stay in
 * the skin's own ink. The Forum's is the header's green chat bubble (ForumSymbol), the row's fixed landmark, with the count of what's new for
 * you and a dot while someone's talking there. The loop's copies are hidden from screen readers and the keyboard, which get the one real row.
 */
function TabLink({ tab, on, copy, placed, edge, forum, onTap }: {
  tab: Tab; forum?: ForumNews; on: boolean; copy: boolean; placed: boolean; edge?: 'first' | 'last'; onTap: (id: string, el: HTMLElement) => void;
}) {
  const size = labelSize(tab.label);
  return (
    <li data-tab={tab.id} data-place={placed || undefined} aria-hidden={copy || undefined}
      className={`shrink-0 snap-start ${copy ? 'app-tab-copy' : ''} ${edge === 'first' ? 'ml-auto' : edge === 'last' ? 'mr-auto' : ''}`}>
      <Link href={tab.href} prefetch={!copy} tabIndex={copy ? -1 : undefined} aria-current={on && !copy ? 'page' : undefined} data-on={on || undefined} data-forum-tab={forum ? '' : undefined}
        aria-label={forum && forumName(forum)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          onTap(tab.id, e.currentTarget.parentElement!);
          // The tab of the page you're on goes back to its top, as in any phone app.
          if (window.location.pathname + window.location.search === tab.href) { e.preventDefault(); toPageTop(); }
        }}
        className="nav-tile">
        {forum ? (
          <span className="forum-gem">
            <ForumSymbol on={on} size={44} />
            {forum.news && <LiveDot at={forum.news} ms={LIVE.tabMs} />}
            <ForumCount forum={forum} />
          </span>
        ) : <NavSymbol name={tab.icon} color={tab.color} rest={tab.rest} on={on} size={44} cut={tab.party ? 'rest' : undefined} />}
        <span className="nav-label" style={size < 12 ? { fontSize: size, letterSpacing: tab.label.length > 10 ? '-0.04em' : undefined } : undefined}>{tab.label}</span>
      </Link>
    </li>
  );
}
