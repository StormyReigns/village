'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { ArrowLeftRight, Check, Clock, Hammer, House, MessageCircle, Plus, Search, Share2, Signpost, Users, X } from 'lucide-react';
import { MenuItem } from '@/app/g/[game]/workshop/chat/Popover';
import { Overlay } from '@/components/Overlay';
import { Piece } from '@/components/Piece';
import { usePlayerPrefs } from '@/components/usePlayerPrefs';
import { useTrayDrag } from '@/components/useTrayDrag';
import { allHits, findIn, searchHint } from '@/lib/app-search';
import { STICK } from '@/lib/home-motion';
import { inText, routeNoun } from '@/lib/kept';
import type { HomeSide } from '@/lib/home-side';
import type { NavGame, NavPage } from './AppNav';
import { colorFor, initials, useRecentNow } from './entries';
import { FOUND_ROW, Found } from './Found';
import { loadFinds, useFinds } from './find-data';
import { FIND_STEP, openCard } from './peek-here';
import type { OverParts, Stick } from './stick';
import { useWaitingTotal } from './waiting';

// What the smart Home button opens (docs/home-button.md): the search that comes up with a finger, the hold menu, and the
// whole menu for a mouse or keyboard. Loaded once the page has settled, and on a phone put in the page then, out of sight,
// so a finger never waits for it.

/** What's open, and what each choice does (HomeStick.tsx). */
export interface HomeUse {
  game: NavGame; pages: NavPage[]; page?: NavPage;
  /** On the game's home. */
  atHome: boolean;
  /** Puts away what's open. `on`: going on to what was picked, not back to the page. */
  close: (on?: boolean) => void;
  say: (words: string) => void;
  share: () => void;
}

// ---- Search ----

/** The box and what it finds: the inside of the search sheet. */
function SearchParts({ use, query, setQuery, input, grab, autoFocus }: {
  use: HomeUse; query: string; setQuery: (q: string) => void; input?: RefObject<HTMLInputElement | null>; grab?: RefObject<HTMLDivElement | null>; autoFocus?: boolean;
}) {
  const { game, pages, close } = use;
  return (
    <>
      {/* Pulled down by its top, the sheet closes. */}
      <div ref={grab} className={'shrink-0 px-4 pb-1.5 ' + (grab ? 'touch-none pt-2.5' : 'pt-4')}>
        {grab && <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" aria-hidden="true" />}
        <div className="flex items-center gap-1">
          <label className="flex h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-2xl bg-card-2 px-3.5 ring-2 ring-signal">
            <Search size={20} className="shrink-0" aria-hidden="true" />
            <input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="off" spellCheck={false}
              autoFocus={autoFocus} placeholder={searchHint(pages.filter((p) => p.count > 0))} aria-label={`Search ${game.shortTitle}`}
              // On a phone, Search puts the keyboard away, to see everything found.
              onKeyDown={(e) => { if (e.key === 'Enter' && matchMedia('(pointer: coarse)').matches) e.currentTarget.blur(); }}
              className="h-full min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden" />
            {query && (
              // Empties the box and stays in it, so the keyboard doesn't go away.
              <button type="button" onClick={(e) => { setQuery(''); e.currentTarget.closest('label')?.querySelector('input')?.focus({ preventScroll: true }); }} aria-label="Clear what you typed"
                className="tap grid size-6 shrink-0 place-items-center rounded-full bg-muted/25 text-ink">
                <X size={14} strokeWidth={2.6} aria-hidden="true" />
              </button>
            )}
          </label>
          <button type="button" onClick={() => close()} aria-label="Close search" className="tap shrink-0 rounded-full px-2.5 py-2 font-bold text-muted hover:bg-card-2 hover:text-ink">Close</button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(1.5rem+env(safe-area-inset-bottom)+var(--find-keyboard,0px))]" data-find-list>
        <Finds use={use} query={query} />
      </div>
    </>
  );
}

function Finds({ use, query }: { use: HomeUse; query: string }) {
  const { game, pages, close } = use;
  const router = useRouter();
  const [prefs, setPrefs, ready] = usePlayerPrefs(game.id);
  const recent = useRecentNow(game.id);
  const finds = useFinds(game.id);
  const all = useMemo(() => (Array.isArray(finds) ? allHits(finds) : []), [finds]);
  const route = ready ? prefs.route : 'all';
  const found = useMemo(() => findIn(all, query, route), [all, query, route]);

  // An entry's card opens over the screen you're on; without one that can (the forum), and for a guide, it's the Page.
  const link = (href: string, inPage: boolean, cls: string, children: ReactNode) => (
    <Link href={href} className={cls} prefetch={false} onClick={(e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      // The search's own step in history becomes what was picked: Back from there is the page it was opened on.
      const how = window.history.state?.[FIND_STEP] ? 'replace' : 'push';
      close(true);
      if (inPage || !openCard(href, how)) router[how](href);
    }}>{children}</Link>
  );
  /** Its Page's own color. */
  const tint = (href: string) => pages.find((p) => new RegExp(`^/g/${game.id}/${p.id}(?:[?#/]|$)`).test(href))?.tint;
  const small = 'mb-1 mt-3 px-2 text-sm font-bold text-muted';
  if (query.trim() && finds === 'failed') {
    return (
      <div className="grid justify-items-start gap-2 px-2 py-3 text-sm text-muted">
        Search couldn&apos;t load.
        <button type="button" onClick={() => loadFinds(game.id)} className="btn-primary rounded-full px-3 py-1.5 font-bold">Try again</button>
      </div>
    );
  }
  if (query.trim() && finds === 'loading') {
    return <div role="status" aria-label="Loading" className="mt-3 grid gap-1">{[0, 1, 2, 3].map((n) => <div key={n} className="shimmer mx-2 my-1.5 h-[42px] rounded-2xl" />)}</div>;
  }
  if (found) {
    return (
      <ul className="mt-2 grid gap-1" data-found>
        <Found gameId={game.id} pages={finds as Exclude<typeof finds, string>} all={all} query={query} found={found} route={route} routes={game.routes} noun={routeNoun(game.routeQuestion)}
          onAll={() => setPrefs({ route: 'all' })} link={link} />
      </ul>
    );
  }
  if (!recent.length) return <p className="px-2 py-3 text-sm text-muted">Type a name, or half of one. A typo is fine.</p>;
  return (
    <>
      <h3 className={small}>Opened lately</h3>
      <ul className="grid gap-1">
        {recent.slice(0, 6).map((r) => (
          <li key={r.href}>
            {link(r.href, !r.href.includes('?e='), FOUND_ROW, (
              <>
                <Piece size={46} color={tint(r.href) ? `var(--${tint(r.href)})` : colorFor(r.where)}>{initials(r.name)}</Piece>
                <span className="min-w-0"><span className="block font-bold leading-tight">{r.name}</span><span className="block text-sm text-muted">{r.where}</span></span>
              </>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}

/** How much of the sheet a phone's keyboard covers: Android makes the page shorter, an iPhone lays it over the page. */
function useKeyboardRoom(sheet: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const vv = window.visualViewport, el = sheet.current;
    if (!on || !vv || !el) return;
    const look = () => {
      if (vv.scale > 1.02) return;
      el.style.setProperty('--find-keyboard', `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`);
      // Safari may slide the page up to show the box: the sheet comes along.
      el.style.setProperty('--find-top', `${Math.max(0, Math.round(vv.offsetTop))}px`);
    };
    look();
    vv.addEventListener('resize', look);
    vv.addEventListener('scroll', look);
    return () => { vv.removeEventListener('resize', look); vv.removeEventListener('scroll', look); el.style.removeProperty('--find-keyboard'); el.style.removeProperty('--find-top'); };
  }, [sheet, on]);
}

/** The search on a computer: a sheet in the middle of the screen. */
export function WideSearch({ use, query, setQuery }: { use: HomeUse; query: string; setQuery: (q: string) => void }) {
  const { game, close } = use;
  useEffect(() => { loadFinds(game.id); }, [game.id]);
  return (
    <Overlay onClose={() => close()}>
      <div role="dialog" aria-modal="true" aria-label={`Search ${game.shortTitle}`} data-home-search onClick={(e) => e.stopPropagation()}
        className="hb-sheet flex h-[min(36rem,86dvh)] w-full max-w-lg flex-col rounded-t-[2rem] bg-card text-ink shadow-soft sm:rounded-[2rem]">
        <SearchParts use={use} query={query} setQuery={setQuery} autoFocus />
      </div>
    </Overlay>
  );
}

// ---- The menus ----

export type View = 'main' | 'route' | 'add';
interface Row { id: string; icon: ReactNode; label: string; note?: string; on?: boolean; run: () => void }

/** More Blocks than this to add to, and they get a list of their own. */
const ADD_ROWS = 2;

/** The choices for the Page you're on, most used first. */
function useRows(use: HomeUse, view: View, setView: (v: View) => void, icon: number): { title: string; rows: Row[] } {
  const { game, page, atHome, close, say, share } = use;
  const router = useRouter();
  const [prefs, setPrefs, ready] = usePlayerPrefs(game.id);
  const waiting = useWaitingTotal(game.id, page ? page.blocks.map((b) => b.id) : []);
  const home = `/g/${game.id}`, q = page ? `page=${encodeURIComponent(page.id)}&` : '';
  const noun = routeNoun(game.routeQuestion), route = ready ? prefs.route : 'all';
  const go = (href: string) => { close(true); router.push(href); };
  // The Block's own "+" in the page opens its add sheet over the app; without it (not drawn yet), the Workshop's.
  const add = (id: string) => {
    const plus = document.querySelector<HTMLAnchorElement>(`#${CSS.escape(id)} a[href$="workshop?add=${CSS.escape(id)}"]`);
    if (!plus) return go(`${home}/workshop?add=${encodeURIComponent(id)}`);
    close(true);
    requestAnimationFrame(() => plus.click());
  };
  const plus = <Plus size={icon} aria-hidden="true" />;
  const adds = (page?.blocks ?? []).filter((b) => b.add).map((b) => ({ id: `add-${b.id}`, icon: plus, label: `Add to ${b.title}`, run: () => add(b.id) }));

  if (view === 'route') {
    const pick = (key: typeof prefs.route, label: string) => {
      setPrefs({ route: key });
      close(true);
      say(key === 'all' ? `Showing every ${inText(noun)}` : `${noun}: ${label}`);
    };
    const row = (key: typeof prefs.route, label: string) => ({ id: `route-${key}`, icon: route === key ? <Check size={icon} strokeWidth={2.6} aria-hidden="true" /> : null, label, on: route === key, run: () => pick(key, label) });
    return { title: game.routeQuestion ?? noun, rows: [...game.routes.map((r) => row(r.key, r.label)), row('all', `Every ${inText(noun)}`)] };
  }
  if (view === 'add' && page) return { title: `Add to ${page.title}`, rows: adds.map((a, i) => ({ ...a, label: page.blocks.filter((b) => b.add)[i].title })) };

  const rows: Row[] = [];
  if (adds.length > ADD_ROWS) rows.push({ id: 'add', icon: plus, label: `Add to ${page!.title}`, note: 'Pick a list', run: () => setView('add') });
  else rows.push(...adds);
  // Nothing waiting: no row that leads nowhere. On the home it isn't counted (that would ask about every Block).
  if (page ? waiting : atHome) rows.push({ id: 'waiting', icon: <Clock size={icon} aria-hidden="true" />,
    label: page ? `${waiting} ${waiting === 1 ? 'update' : 'updates'} waiting` : 'Updates waiting', note: 'Tell us if they look right', run: () => go(`${home}/workshop?${q}tab=drafts`) });
  if (game.routes.length && (page ? page.byRoute : atHome)) rows.push({ id: 'route', icon: <Signpost size={icon} aria-hidden="true" />,
    label: `${noun}: ${route === 'all' ? 'All' : game.routes.find((r) => r.key === route)?.label ?? route}`, note: `Change which ${inText(noun)} you see`, run: () => setView('route') });
  const about = page?.title ?? game.shortTitle;
  rows.push({ id: 'talk', icon: <MessageCircle size={icon} aria-hidden="true" />, label: `Talk about ${about}`, run: () => go(`${home}/workshop?${q}tab=chat`) });
  rows.push({ id: 'share', icon: <Share2 size={icon} aria-hidden="true" />, label: page || atHome ? `Share ${about}` : 'Share this page', run: () => { close(true); share(); } });
  return { title: about, rows };
}

/** Everything the button does, for a mouse or keyboard: the hold menu's choices with the tap and the swipes. */
export function WholeMenu({ use, view, setView, goHome, search, builders, side, move }: {
  use: HomeUse; view: View; setView: (v: View) => void; goHome: () => void; search: () => void; builders: () => void;
  side: HomeSide; /** To the other side of the bar (the phone's bar only). */ move?: () => void;
}) {
  const { game, page, close } = use;
  const router = useRouter();
  const { title, rows } = useRows(use, view, setView, 15);
  const line = <hr className="my-0.5 border-line" />;
  const items = rows.map((r) => <MenuItem key={r.id} onClick={r.run} icon={r.icon ?? <span className="block size-[15px]" />} note={r.note}>{r.label}</MenuItem>);
  if (view !== 'main') return <><p className="px-3 pb-0.5 pt-1.5 text-xs font-bold text-muted">{title}</p>{items}</>;
  return (
    <>
      <MenuItem onClick={goHome} icon={<House size={15} aria-hidden="true" />}>{game.shortTitle} home</MenuItem>
      <MenuItem onClick={search} icon={<Search size={15} aria-hidden="true" />}>Search</MenuItem>
      {line}
      {items}
      {line}
      <MenuItem onClick={() => { close(true); router.push(`/g/${game.id}/workshop${page ? `?page=${encodeURIComponent(page.id)}` : ''}`); }} icon={<Hammer size={15} aria-hidden="true" />}>
        {page ? `${page.title} in the Workshop` : 'Open the Workshop'}
      </MenuItem>
      <MenuItem onClick={builders} icon={<Users size={15} aria-hidden="true" />}>Builders and supporters</MenuItem>
      {move && <>{line}<MenuItem onClick={move} icon={<ArrowLeftRight size={15} aria-hidden="true" />}>Move this button to the {side === 'right' ? 'left' : 'right'}</MenuItem></>}
    </>
  );
}

// ---- On a phone ----

/**
 * The search sheet and the hold menu, in the page and out of sight until a finger brings them up; Stick moves them
 * (stick.ts), and `data-off` hides them. `locked`: the page holds still (once the sheet has come to rest, so the finger's
 * last moments aren't spent on it).
 */
export function PhoneOver({ use, stick, open, locked, view, setView, query, setQuery, onReady }: {
  use: HomeUse; stick: Stick; open: 'search' | 'hold' | null; locked: boolean; view: View; setView: (v: View) => void;
  query: string; setQuery: (q: string) => void; onReady: (parts: OverParts | null, input: HTMLInputElement | null) => void;
}) {
  const { game, close } = use;
  const sheet = useRef<HTMLDivElement>(null), dim = useRef<HTMLDivElement>(null), menu = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const { title, rows } = useRows(use, view, setView, 20);
  useLayoutEffect(() => {
    if (!sheet.current || !dim.current || !menu.current) return;
    onReady({ sheet: sheet.current, dim: dim.current, menu: menu.current }, input.current);
    return () => onReady(null, null);
  }, [onReady]);
  useKeyboardRoom(sheet, open === 'search');
  const grab = useTrayDrag<HTMLDivElement>({
    ignore: 'button',
    threshold: 8,
    onMove: (dy) => { if (sheet.current) stick.put('sheet', 1 - (dy < 0 ? dy * 0.1 : dy) / sheet.current.offsetHeight); },
    onEnd: ({ dy, speed, moved }) => {
      if (!moved) { if (stick.at('sheet') !== 1) stick.aim('sheet', 1); return; }
      if (speed > STICK.closeSpeed || dy / (sheet.current?.offsetHeight ?? 1) > STICK.closeAt) close(); else stick.aim('sheet', 1);
    },
  });
  return (
    <Overlay onClose={() => close()} lock={locked} className="hb-over" data-home-over data-open={open ?? undefined}>
      <div ref={dim} data-off="" className="hb-dim" />
      {/* A dialog only while it's open: a card's keys and the video dock look for the topmost one in the page. */}
      <div ref={sheet} data-off="" role={open === 'search' ? 'dialog' : undefined} aria-modal={open === 'search' || undefined} aria-label={`Search ${game.shortTitle}`} data-home-search onClick={(e) => e.stopPropagation()} className="hb-find">
        <SearchParts use={use} query={query} setQuery={setQuery} input={input} grab={grab} />
      </div>
      {/* The nearest to your thumb is the most used, so it runs from the bottom up. */}
      <div ref={menu} data-off="" role="menu" aria-label="Quick actions" data-home-menu="hold" onClick={(e) => e.stopPropagation()} className="hb-quick">
        <p className="px-2.5 pb-0.5 pt-1 text-sm font-bold text-muted">{title}</p>
        {(view === 'main' ? [...rows].reverse() : rows).map((r) => (
          <button key={r.id} type="button" role="menuitem" data-quick={r.id} aria-current={r.on || undefined} onClick={r.run} className="hb-row">
            <span className="grid w-5 shrink-0 place-items-center">{r.icon}</span>
            <span className="min-w-0"><span className="block leading-tight">{r.label}</span>{r.note && <small className="block font-normal text-muted">{r.note}</small>}</span>
          </button>
        ))}
      </div>
    </Overlay>
  );
}
