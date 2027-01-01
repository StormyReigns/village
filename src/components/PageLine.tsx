'use client';

import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowUp, ChevronDown, Ellipsis } from 'lucide-react';
import { useSaidPath } from '@/components/forum/header-path';
import { useHeldPath } from '@/components/forum/ChatPath';
import { SoonLink } from './SoonLink';
import { StripSlot } from './forum/StripTools';
import { WayLine } from '@/components/forum/WayLine';
import { arriveAtPage, getTrail, isPage, leave, subscribeTrail } from '@/lib/chat-trail';
import type { Place } from '@/lib/chat-data';
import { crumbs, forumsHref, type Crumb } from '@/lib/forum';
import { toPageTop } from '@/lib/page-top';

const ForumMenu = lazy(() => import('./ForumMenu'));

// Where you are, on the strip under the ink bar of every page (docs/forums.md, "On every page"): the arrows back and forward, then
// the path, Village › the game › the page. A phone app on the home screen has no browser buttons, so this is the way back.
// In a forum or a chat the path is the forums' own (Build 62): Forums › the forum › the topic › the chat, and the forum's name opens
// the list of forums; from a chat or a topic it goes up to the forum, and the arrow beside it opens the list. Without room it folds into
// "…", which opens the whole of it: its middle first, then its start. In a forum the game's name always shows, whole, and a chat's title is
// cut short for it (Matt, 2026-12-30); elsewhere it goes last, where the page's name would have no room at all (`.bar-path` in globals.css).
// The page's own name, which led nowhere, is the way back to its top: an arrow beside it says so once you're far down (2026-12-31).

/** The least of the last part worth showing beside the game's name, px. */
const LAST_PX = 96;

/** Where a page is, under Village. `pages`: a game's own Pages, by the part of the address after the game. */
export interface PagePlace { /** A forum's pages: which. */ forum?: Place; here?: string; /** What's between Village and `here`. */ via?: Crumb[]; game?: { id: string; name: string }; pages?: Record<string, string> }

export function PageLine({ forum: inForum, here, via = [], game, pages, front = false, chats = false }: PagePlace & {
  /** Village's front page. Told, not read from the address: a line that differs between the two is a
   *  mismatch for everyone who comes before the page's first refresh. */ front?: boolean;
  /** A forum or the Workshop: it says itself which chat is open (useChatStop), so the page isn't a stop of its own. */ chats?: boolean;
}) {
  const path = usePathname(), said = useSaidPath();
  const part = game && path.startsWith(`/g/${game.id}/`) ? decodeURIComponent(path.split('/')[3] ?? '') : '';
  const name = here ?? (path.startsWith('/u/') ? `@${decodeURIComponent(path.split('/')[2])}` : part ? pages?.[part] : undefined);
  // A page still loading may not know what it is: it's a stop once it does.
  const known = front || !!name || !!game || !!inForum;
  const parts: Crumb[] = [
    { label: 'Village', href: '/' }, ...via,
    ...(game ? [{ label: game.name, href: `/g/${game.id}` }] : []),
    ...(name ? [{ label: name, href: part ? `/g/${game!.id}/${part}` : path }] : []),
  ];
  // The forum home stands above every forum, a game's own one too, so it's named the same wherever it's opened from.
  const home = path === forumsHref(game?.id), forum = home ? undefined : inForum;
  const shown = home ? [parts[0], { label: 'Forums', href: path }] : forum ? said ?? crumbs(forum, game?.name ?? null) : parts;
  return (
    <WayLine id={null} header hints={chats} data-page-line="" className="bar-line">
      {/* Home has nowhere above it: a path of only "Village" read as a stray title (Matt, 2026-12-29). */}
      {!front && known && <Path parts={shown} game={home ? undefined : game} forum={forum} tops={!home && !inForum && !chats} settled={home || !chats || !!said} />}
      {!front && chats && <StripSlot />}
      {known && !chats && <Suspense fallback={null}><Stop label={parts.at(-1)!.label} /></Suspense>}
    </WayLine>
  );
}

/** Its room, until the address is known. */
export const PageLineRoom = () => <div className="ch bar-line" />;

function Path({ parts: latest, game, forum, tops, settled }: { parts: Crumb[]; game?: { id: string; name: string }; forum?: Place; /** The page itself scrolls, so its name goes back to the top. */ tops: boolean; /** Off while a forum hasn't said yet what's open. */ settled: boolean }) {
  const { shown: parts, hold } = useHeldPath(latest);
  const row = useRef<HTMLOListElement>(null), box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<{ what: 'path' | 'names'; left: number } | null>(null);
  const path = usePathname(), address = settled ? path + parts.at(-1)!.href : null;
  // A new page closes it; the rest of this one's path arriving doesn't.
  const [seen, setSeen] = useState(address);
  if (address && seen !== address) { setSeen(address); if (seen) setOpen(null); }
  useAway(open !== null, box, () => setOpen(null));

  // One line too long for its room folds, a step at a time. Measured unfolded, so it opens up again when there's room.
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const fit = () => {
      const end = el.querySelector<HTMLElement>('.bar-end a');
      const over = () => [...el.children].reduce((n, li) => n + (li as HTMLElement).offsetWidth, 0) > el.clientWidth + 1 || (end !== null && end.scrollWidth > end.clientWidth + 1);
      delete el.dataset.short;
      if (!over()) return;
      if (el.dataset.mids !== undefined) { el.dataset.short = 'mids'; if (!over()) return; }
      if (!end) return;
      el.dataset.short = 'start';
      if (el.dataset.forum !== undefined) return;
      if (over() && el.dataset.game !== undefined && end.clientWidth < Math.min(LAST_PX, end.scrollWidth)) el.dataset.short = 'all';
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement!);
    // The skin's own letters arrive after the page.
    document.fonts?.ready.then(() => { if (el.isConnected) fit(); });
    return () => ro.disconnect();
  }, [parts]);

  const press = (what: 'path' | 'names', el: HTMLElement) => setOpen(open?.what === what ? null : { what, left: el.getBoundingClientRect().left });
  const far = useFarDown(tops);
  // The part whose name opens a list: a game's, or a forum's.
  const name = forum ? parts[1].label : game?.name, from = name ? 2 : 1, mids = parts.slice(from, -1), end = parts.length > from ? parts.at(-1)! : null;
  const step = <span aria-hidden="true" className="bar-step">›</span>;
  // Below the forum its name is the way up to it, like every other part.
  const up = forum && end ? parts[1].href : !forum && game ? `/g/${game.id}` : null;
  const arrow = <ChevronDown size={14} strokeWidth={2.6} aria-hidden="true" className={open?.what === 'names' ? 'rotate-180' : ''} />;
  return (
    <div ref={box} className="min-w-0 flex-1">
      <nav aria-label="Where this is" onPointerDown={hold}>
        <ol ref={row} className="bar-path" data-game={name ? '' : undefined} data-forum={forum ? '' : undefined} data-mids={mids.length ? '' : undefined}>
          <li className="bar-root"><Part p={parts[0]} here={parts.length === 1} top={tops} /></li>
          {name && (
            <li className="bar-game">{step}
              {/* A game's name is its home (2026-12-30: the Look and your other games are in the Home button's menu). */}
              {up ? <Link href={up} aria-current={parts.length === 2 ? 'page' : undefined}
                onClick={(e) => { if (parts.length === 2 && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); if (tops) toPageTop(); } }}><span className="game-name">{name}</span>{far && parts.length === 2 && <ToTop />}</Link>
              : <button type="button" aria-haspopup="dialog" aria-expanded={open?.what === 'names'} onClick={(e) => press('names', e.currentTarget)}>
                <span className="game-name">{name}</span>
                <span className="sr-only">, switch forums</span>{arrow}
              </button>}
              {up && forum && <button type="button" className="bar-switch" aria-label="Switch forums" aria-haspopup="dialog" aria-expanded={open?.what === 'names'} onClick={(e) => press('names', e.currentTarget)}>{arrow}</button>}
            </li>
          )}
          {end && <li className="bar-more">{step}
            <button type="button" aria-label="Show the full path" aria-haspopup="true" aria-expanded={open?.what === 'path'} onClick={(e) => press('path', e.currentTarget)}><Ellipsis size={16} aria-hidden="true" /></button>
          </li>}
          {mids.map((p) => <li key={p.href} className="bar-mid">{step}<Part p={p} /></li>)}
          {/* Its own element for each place, so a tap on one never counts for the next to take its spot. */}
          {end && <li key={end.href} className="bar-end" data-far={far || undefined}>{step}<Part p={end} here top={tops} />{far && <ToTop />}</li>}
        </ol>
      </nav>
      {open?.what === 'path' && (
        <div className="bar-pop pop w-64" style={{ '--from': `${open.left}px`, '--w': '16rem' } as React.CSSProperties} role="group" aria-label="Full path">
          {parts.map((p, i) => (
            <Fragment key={p.href}>
              <Link href={p.href} scroll={i < parts.length - 1} aria-current={i === parts.length - 1 ? 'page' : undefined} onClick={() => setOpen(null)}
                className={'flex min-h-11 items-center rounded-xl px-3 py-2 text-sm hover:bg-card-2 ' + (i === parts.length - 1 ? 'font-extrabold' : 'font-bold')} style={{ paddingLeft: `${0.75 + i * 0.75}rem` }}>
                {i > 0 && <span aria-hidden="true" className="mr-1.5 text-muted">›</span>}<span className="min-w-0 break-words">{p.label}</span>
              </Link>
            </Fragment>
          ))}
        </div>
      )}
      {open?.what === 'names' && forum && <Suspense fallback={null}><ForumMenu place={forum} left={open.left} onClose={() => setOpen(null)} /></Suspense>}
    </div>
  );
}

/** An open chat the path doesn't name yet, as its page loads: the last part is still the forum, and a tap on it goes there. */
const inUnnamedChat = (href: string) => /[?&](chat|msg)=/.test(window.location.search) && !href.includes('chat=');

function Part({ p, here = false, top = false }: { p: Crumb; here?: boolean; /** Pressed while you're here, it goes back to the page's top. */ top?: boolean }) {
  // The front page isn't fetched till it's reached for (SoonLink.tsx).
  const Way = p.href === '/' ? SoonLink : Link;
  return <Way href={p.href} scroll={!here} aria-current={here ? 'page' : undefined} aria-description={here && top ? 'Back to the top' : undefined}
    onClick={(e) => { if (here && !e.metaKey && !e.ctrlKey && !e.shiftKey && !inUnnamedChat(p.href)) { e.preventDefault(); if (top) toPageTop(); } }}>{p.label}</Way>;
}

/** Beside the page's name once you're far down it. Only a sign: the name it's laid over is what's pressed. */
const ToTop = () => <ArrowUp data-to-top size={14} strokeWidth={2.8} aria-hidden="true" />;

/** Whether the page is more than a screen and a half down, so the way back is worth a sign. */
function useFarDown(on: boolean) {
  const [far, setFar] = useState(false);
  useEffect(() => {
    if (!on) return;
    // Under an open sheet the page is held still, and doesn't say where it is.
    const look = () => { if (!document.documentElement.hasAttribute('data-scroll-locked')) setFar(window.scrollY > window.innerHeight * 1.5); };
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, [on]);
  return on && far;
}

/** A tap anywhere else, or Escape, puts an open menu away. */
function useAway(open: boolean, box: RefObject<HTMLElement | null>, close: () => void) {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) latest.current(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') latest.current(); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open, box]);
}

/** Makes the page a stop on the way back, whenever no chat is open over it. */
function Stop({ label }: { label: string }) {
  const search = useSearchParams().toString(), path = usePathname(), address = path + (search ? `?${search}` : '');
  useLayoutEffect(() => {
    const here = () => arriveAtPage(address, label);
    here();
    // A sheet over the page closed, or the browser stepped back to the page from one.
    const off = subscribeTrail(here);
    window.addEventListener('popstate', here);
    return () => {
      off();
      window.removeEventListener('popstate', here);
      const now = getTrail().here;
      if (now && isPage(now.id)) leave(now.key);
    };
  }, [address, label]);
  return null;
}
