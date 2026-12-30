'use client';

import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ChevronDown, Ellipsis } from 'lucide-react';
import { useSaidPath } from '@/components/forum/header-path';
import { useHeldPath } from '@/components/forum/ChatPath';
import { WayLine } from '@/components/forum/WayLine';
import { arriveAtPage, getTrail, isPage, leave, subscribeTrail } from '@/lib/chat-trail';
import type { Crumb } from '@/lib/forum';

const GameMenu = lazy(() => import('./GameMenu'));

// Where you are, in the header of every page (Build 61, docs/forums.md, "On every page"): the arrows back and forward, then
// the path, Village › the game › the page. A phone app on the home screen has no browser buttons, so this is the way back.
// The game's name opens the list of games. On a phone the game stands above the page, in the one row (`.bar-path` in
// globals.css); where the path has no room its middle folds into "…", which opens the whole of it.

/** Where a page is, under Village. `pages`: a game's own Pages, by the part of the address after the game. */
export interface PagePlace { here?: string; /** What's between Village and `here`. */ via?: Crumb[]; game?: { id: string; name: string }; pages?: Record<string, string> }

export function PageLine({ here, via = [], game, pages, front = false, chats = false, look = false }: PagePlace & {
  /** Village's front page. Told, not read from the address: it's built as another one (/home/new), and a line that differs
   *  between the two is a mismatch for everyone who comes before the page's first refresh. */ front?: boolean;
  /** A forum or the Workshop: it says itself which chat is open (useChatStop), so the page isn't a stop of its own. */ chats?: boolean;
  /** The game's screens wear a skin, so its list has the Look. */ look?: boolean;
}) {
  const path = usePathname(), said = useSaidPath();
  const part = game && path.startsWith(`/g/${game.id}/`) ? decodeURIComponent(path.split('/')[3] ?? '') : '';
  const name = here ?? (path.startsWith('/u/') ? `@${decodeURIComponent(path.split('/')[2])}` : part ? pages?.[part] : undefined);
  // A page still loading may not know what it is: it's a stop once it does.
  const known = front || !!name || !!game;
  const parts: Crumb[] = [
    { label: 'Village', href: '/' }, ...via,
    ...(game ? [{ label: game.name, href: `/g/${game.id}` }] : []),
    ...(name ? [{ label: name, href: part ? `/g/${game!.id}/${part}` : path }] : []),
  ];
  const shown = chats && said ? said : parts;
  return (
    <WayLine id={null} header hints={chats} data-page-line="" className="bar-line">
      {/* Home has nowhere above it: a path of only "Village" read as a stray title (Matt, 2026-12-29). */}
      {!front && known && <Path parts={shown} game={game} look={look} settled={!chats || !!said} />}
      {known && !chats && <Suspense fallback={null}><Stop label={parts.at(-1)!.label} /></Suspense>}
    </WayLine>
  );
}

/** Its room, until the address is known. */
export const PageLineRoom = () => <div className="ch bar-line" />;

function Path({ parts: latest, game, look, settled }: { parts: Crumb[]; game?: { id: string; name: string }; look: boolean; /** Off while a forum hasn't said yet what's open. */ settled: boolean }) {
  const { shown: parts, hold } = useHeldPath(latest);
  const row = useRef<HTMLOListElement>(null), box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<{ what: 'path' | 'games'; left: number } | null>(null);
  const path = usePathname(), address = settled ? path + parts.at(-1)!.href : null;
  // A new page closes it; the rest of this one's path arriving doesn't.
  const [seen, setSeen] = useState(address);
  if (address && seen !== address) { setSeen(address); if (seen) setOpen(null); }
  useAway(open !== null, box, () => setOpen(null));

  // One line too long for its room folds its middle. Measured unfolded, so it opens up again when there's room.
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const fit = () => {
      delete el.dataset.short;
      el.style.removeProperty('--name');
      // The page's own name gives way before the row overflows, so it's asked too.
      const end = el.querySelector<HTMLElement>('.bar-end a');
      if (el.scrollWidth > el.clientWidth + 1 || (end && end.scrollWidth > end.clientWidth + 1)) el.dataset.short = '';
      // On a phone the game's name shows whole: a long one, or a skin's wide letters, is set a little smaller.
      const name = el.querySelector<HTMLElement>('.game-name');
      if (name && name.scrollWidth > name.clientWidth) el.style.setProperty('--name', String(Math.max(0.72, Math.floor((name.clientWidth / name.scrollWidth) * 100) / 100)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement!);
    // The skin's own letters arrive after the page.
    document.fonts?.ready.then(() => { if (el.isConnected) fit(); });
    return () => ro.disconnect();
  }, [parts]);

  const press = (what: 'path' | 'games', el: HTMLElement) => setOpen(open?.what === what ? null : { what, left: el.getBoundingClientRect().left });
  const from = game ? 2 : 1, mids = parts.slice(from, -1), end = parts.length > from ? parts.at(-1)! : null;
  const step = <span aria-hidden="true" className="bar-step">›</span>;
  return (
    <div ref={box} className="min-w-0 flex-1">
      <nav aria-label="Where this is" onPointerDown={hold}>
        <ol ref={row} className="bar-path" data-game={game ? '' : undefined} data-mids={mids.length ? '' : undefined}>
          <li className="bar-root"><Part p={parts[0]} here={parts.length === 1} /></li>
          {game && (
            <li className="bar-game">{step}
              <button type="button" aria-haspopup="dialog" aria-expanded={open?.what === 'games'} onClick={(e) => press('games', e.currentTarget)}>
                <span className="game-name">{game.name}</span>
                <span className="sr-only">, switch games</span>
                <ChevronDown size={14} strokeWidth={2.6} aria-hidden="true" className={open?.what === 'games' ? 'rotate-180' : ''} />
              </button>
            </li>
          )}
          {end && <li className="bar-more">{step}
            <button type="button" aria-label="Show the full path" aria-haspopup="true" aria-expanded={open?.what === 'path'} onClick={(e) => press('path', e.currentTarget)}><Ellipsis size={16} aria-hidden="true" /></button>
          </li>}
          {mids.map((p) => <li key={p.href} className="bar-mid">{step}<Part p={p} /></li>)}
          {/* Its own element for each place, so a tap on one never counts for the next to take its spot. */}
          {end && <li key={end.href} className="bar-end">{step}<Part p={end} here /></li>}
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
      {open?.what === 'games' && game && (
        <Suspense fallback={null}><GameMenu gameId={game.id} look={look} left={open.left} onClose={() => setOpen(null)} /></Suspense>
      )}
    </div>
  );
}

/** An open chat the path doesn't name yet, as its page loads: the last part is still the forum, and a tap on it goes there. */
const inUnnamedChat = (href: string) => /[?&](chat|msg)=/.test(window.location.search) && !href.includes('chat=');

function Part({ p, here = false }: { p: Crumb; here?: boolean }) {
  return <Link href={p.href} scroll={!here} aria-current={here ? 'page' : undefined}
    onClick={(e) => { if (here && !e.metaKey && !e.ctrlKey && !e.shiftKey && !inUnnamedChat(p.href)) e.preventDefault(); }}>{p.label}</Link>;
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
