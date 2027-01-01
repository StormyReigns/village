'use client';

import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { HOLD_TOO } from '@/components/chat/useHold';
import { useAddress } from '@/components/useAddress';
import type { Block, Entry, Page, Route } from '@/data/pages';
import { sharePath } from '@/data/pages/links';
import { KinProvider } from '@/components/classes/kin';
import { EntryPanel, preloadEntryCard, type RouteOption } from './EntryPanel';
import { LinksProvider } from './EntryLinks';
import { clearKey } from '@/components/world/PictureMap';
import { OpenFirst, onRoute, rememberEntry } from './entries';
import { peekEntry } from './peek-action';
import { WithPlay } from './MyPlay';
import { usePeekHere, type OpenCard } from './peek-here';
import { listOrder } from '@/lib/collect';
import { DEADLINE } from '@/lib/fields';
import { hasDeadlines } from './ListFields';
import { peekOf, warmPeek, type Peeked } from '@/lib/peek';
import { resolveItem } from '@/data/pages/links';
import { MatesProvider } from './EntryLinks';
import { holdScroll } from '@/lib/scroll-lock';
import { Tip } from '@/components/Tip';
import { Overlay } from '@/components/Overlay';
import { Piece } from '@/components/Piece';
import { X } from 'lucide-react';
import { FixSeed } from '@/components/fix/seed';

// Pop-ups never switch Pages (Matt, 2026-11-17). A link to an entry, inside a card or a pop-up,
// opens that entry in a pop-up on top, even when it lives on another Page. Closing it (X, Esc,
// the backdrop or Back) shows what was there before, e.g. the unit whose class you tapped.
// It's kept in the address as ?peek=<page>/<item>, so Back closes it like the first pop-up.
// On the game's home, which has every Page already, an entry opens at once with no trip to the
// server (Matt, 2026-12-14: Just built was slow to open); elsewhere a card-shaped placeholder
// shows until the server answers.

interface PeekApi {
  open: OpenCard;
  prefetch: (href: string) => void;
  /** The entry itself, with its Block: what holding a piece of it needs (PieceHold, MyPlay.tsx). Null when it isn't one, or couldn't be fetched. */
  find: (href: string) => Promise<{ block: Block; entry: Entry } | null>;
}

const PeekContext = createContext<PeekApi | null>(null);

/** Where an entry link points, if it's an entry of this game: its Page and item, and the place in it a walkthrough opens at. */
function parse(href: string, gameId: string): { page: string; item: string; step: string } | null {
  const m = href.match(/^\/g\/([^/?#]+)\/([^/?#]+)(?:\/([^/?#]+))?(?:\?e=([^&#]+))?(?:&step=([a-z0-9]{6}))?$/);
  if (!m || m[1] !== gameId) return null;
  const item = m[3] ?? m[4];
  return item ? { page: m[2], item: decodeURIComponent(item), step: m[5] ? `~${m[5]}` : '' } : null;
}

const cache = new Map<string, Promise<Peeked | null>>();
function load(gameId: string, page: string, item: string) {
  const key = `${gameId}/${page}/${item}`;
  let p = cache.get(key);
  if (!p) {
    p = peekEntry(gameId, page, item).catch(() => null);
    cache.set(key, p);
  }
  return p;
}

/** Soon, but not in the way of anything the page is doing (a phone without requestIdleCallback: a moment later). */
const whenIdle = (f: () => void) => {
  if ('requestIdleCallback' in window) window.requestIdleCallback(f, { timeout: 1500 });
  else setTimeout(f, 200);
};

export function PeekProvider({ gameId, page, pages, route, routes, spoilers, children }: {
  gameId: string; page: Page; route: Route | 'all'; routes: RouteOption[]; spoilers: boolean; children: React.ReactNode;
  /** Every Page in full (the game's home has them): entries anywhere open from these, at once. */
  pages?: Page[];
}) {
  const router = useRouter();
  const address = useAddress(), first = useContext(OpenFirst);
  // A reload or a shared address has both cards: this one waits for the one it's on top of, which the address names a moment later
  // (PageView). The one drawn last is on top.
  const [under, setUnder] = useState(!first);
  if (!under && address.get('e')) setUnder(true);
  const param = under ? address.get('peek') : null;
  // "page/item", and "~step" for a place in a walkthrough.
  const [at, item, step] = useMemo(() => {
    if (!param) return [null, null];
    const [whole, step] = param.split('~'), i = whole.indexOf('/');
    return i > 0 ? [whole.slice(0, i), whole.slice(i + 1), step] : [null, null];
  }, [param]);

  /** `opened`: from here, so closing it is a step back. */
  const set = useCallback((value: string | null, how: 'push' | 'replace', opened = false) => {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set('peek', value);
    else url.searchParams.delete('peek');
    if (how === 'push') window.history.pushState({ villagePeek: true }, '', url);
    else window.history.replaceState({ villagePeek: opened || Boolean(window.history.state?.villagePeek) }, '', url);
  }, []);

  const api = useMemo<PeekApi>(() => ({
    open: (href, how = 'push') => {
      const to = parse(href, gameId);
      if (!to) return false;
      // The page stops gliding and holds still now, in the tap, before the pop-up is drawn (src/lib/scroll-lock.ts).
      holdScroll();
      set(`${to.page}/${to.item}${to.step}`, how, true);
      return true;
    },
    prefetch: (href) => {
      const to = parse(href, gameId);
      if (!to || to.page === page.id) return;
      if (!pages) { void load(gameId, to.page, to.item); return; }
      // Everything is here already: work out its Page's links while the page is idle, and fetch the card's picture.
      const at = pages.find((p) => p.id === to.page);
      const hit = at && resolveItem(at, to.item);
      if (hit?.entry) preloadEntryCard(hit.entry, hit.block);
      whenIdle(() => warmPeek(gameId, pages, to.page));
    },
    find: async (href) => {
      const to = parse(href, gameId);
      if (!to) return null;
      const here = to.page === page.id ? page : pages?.find((p) => p.id === to.page);
      const hit = here ? resolveItem(here, to.item) : await load(gameId, to.page, to.item);
      return hit?.entry ? { block: hit.block, entry: hit.entry } : null;
    },
  }), [gameId, page, pages, set]);

  // The Home button's search, outside this, opens its finds here.
  usePeekHere(api.open);

  const close = useCallback(() => {
    if (window.history.state?.villagePeek) window.history.back();
    else set(null, 'replace');
  }, [set]);

  // An entry on this Page needs no trip to the server.
  const local = useMemo<Peeked | null>(() => {
    if (at !== page.id || !item) return null;
    const [b, e] = item.includes('.') ? item.split('.') : [null, item];
    const block = b ? page.blocks.find((x) => x.id === b) : page.blocks.find((x) => x.entries.some((y) => y.id === e));
    const entry = block?.entries.find((y) => y.id === e);
    return block && entry ? { page: { id: page.id, title: page.title, tint: page.tint }, block, entry, sharePath: sharePath(gameId, page, block, entry), links: { targets: {}, incoming: {} }, kin: [] } : null;
  }, [at, item, page, gameId]);

  // An entry on another Page, when every Page is here (the game's home).
  const near = useMemo<Peeked | null>(() => (pages && at && item && at !== page.id ? peekOf(gameId, pages, at, item) : null), [pages, at, item, page.id, gameId]);

  const [remote, setRemote] = useState<{ key: string; data: Peeked | null } | null>(null);
  const key = at && item && at !== page.id && !near ? `${at}/${item}` : null;
  useEffect(() => {
    if (!key || !at || !item) return;
    let live = true;
    load(gameId, at, item).then((data) => {
      if (!live) return;
      // Not an entry after all (moved, removed): go there the usual way.
      if (!data) { router.push(`/g/${gameId}/${at}/${encodeURIComponent(item)}`); return; }
      setRemote({ key, data });
    });
    return () => { live = false; };
  }, [key, at, item, gameId, router]);

  const shown = local ?? near ?? (key && remote?.key === key ? remote.data : null);
  const loading = Boolean(key) && !shown;

  return (
    <PeekContext.Provider value={api}>
      {children}
      {shown && <PeekPanel peeked={shown} step={step} gameId={gameId} route={route} routes={routes} spoilers={spoilers} local={Boolean(local)}
        onGo={(e) => set(`${shown.page.id}/${shown.block.id}.${e.id}`, 'replace')} onClose={close} />}
      {loading && <PeekSkeleton onClose={close} />}
    </PeekContext.Provider>
  );
}

/**
 * While a card from another Page is on its way: the card's own frame (handle, the close button, its piece and lines
 * where the name and details go) in the split outline, the loading look, so it opens at once and fills in.
 */
export function PeekSkeleton({ onClose }: { onClose: () => void }) {
  return (
    <Overlay onClose={onClose} className="flex items-end justify-center overscroll-none bg-ink/30 backdrop-blur-sm sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-label="Opening" aria-busy="true" onClick={(e) => e.stopPropagation()}
        className="rise flex w-full max-w-lg flex-col rounded-t-[2rem] bg-card shadow-soft sm:rounded-[2rem]">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-line sm:hidden" aria-hidden="true" />
        <div className="flex items-center gap-1 px-4 pt-3">
          <span className="h-3 w-24 animate-pulse rounded-full bg-card-2" aria-hidden="true" />
          <span className="ml-auto" />
          <button onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full bg-card-2 ring-1 ring-line"><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="px-5 pb-8 pt-3" aria-hidden="true">
          <div className="flex items-center gap-4">
            <Piece size={136} outline />
            <div className="min-w-0 flex-1 space-y-2.5">
              <span className="block h-6 w-3/4 animate-pulse rounded-full bg-card-2" />
              <span className="block h-4 w-1/3 animate-pulse rounded-full bg-card-2" />
            </div>
          </div>
          <div className="mt-6 space-y-2.5">
            <span className="block h-3.5 w-full animate-pulse rounded-full bg-card-2" />
            <span className="block h-3.5 w-11/12 animate-pulse rounded-full bg-card-2" />
            <span className="block h-3.5 w-2/3 animate-pulse rounded-full bg-card-2" />
          </div>
        </div>
      </div>
    </Overlay>
  );
}

export function PeekPanel({ peeked, step, gameId, route, routes, spoilers, local, pull, onGo, onClose }: {
  peeked: Peeked; step?: string; gameId: string; route: Route | 'all'; routes: RouteOption[]; spoilers: boolean; local: boolean;
  /** A swipe down closes it too (a card over a chat, src/components/forum/CardSheet.tsx). */
  pull?: boolean;
  onGo: (e: Entry) => void; onClose: () => void;
}) {
  const { block, entry } = peeked;
  // A card opened in a pop-up counts as looked at, for the home's Recent chips (docs/app-design.md).
  useEffect(() => {
    rememberEntry(gameId, { href: `/g/${gameId}/${peeked.page.id}?e=${block.id}.${entry.id}`, name: entry.name, where: peeked.page.title === block.title ? block.title : `${peeked.page.title} · ${block.title}` });
  }, [gameId, peeked.page.id, peeked.page.title, block.id, block.title, entry.id, entry.name]);
  // The arrows step through the entries the player would see on that Page, in the order it lists them.
  const list = useMemo(() => listOrder(block.entries.filter((e) => e.id === entry.id || ((!block.byRoute || onRoute(e, route)) && (spoilers || !e.spoiler))), block, hasDeadlines(block, DEADLINE)),
    [block, entry.id, route, spoilers]);
  // Its fix sheet opens at once from this Block (FixSeed), the rest of the game following.
  const seed = useMemo(() => ({ ...peeked.page, short: peeked.page.title, icon: '', blurb: '', blocks: [block] }), [peeked.page, block]);
  // Its tags show who else has them, under them: there's no list behind this card to narrow.
  const mates = useMemo(() => ({ block, list, color: `var(--${peeked.page.tint})`, href: (e: Entry) => `/g/${gameId}/${peeked.page.id}?e=${block.id}.${e.id}` }),
    [block, list, gameId, peeked.page.id, peeked.page.tint]);
  const panel = (
    <FixSeed.Provider value={seed}><MatesProvider value={mates}>
      <EntryPanel entry={entry} block={block} list={list} route={route} routes={routes} gameId={gameId} sharePath={peeked.sharePath} step={step}
        color={`var(--${peeked.page.tint})`}
        place={block.look === 'map' ? { clearKey: clearKey(block, entry), here: peeked.here ?? [] } : undefined}
        pull={pull} onGo={onGo} onClose={onClose} />
    </MatesProvider></FixSeed.Provider>
  );
  // An entry of this Page already has its links and classes from the Page around it.
  if (local) return panel;
  return <WithPlay gameId={gameId} route={route} routes={routes}><KinProvider kin={peeked.kin}><LinksProvider links={peeked.links}>{panel}</LinksProvider></KinProvider></WithPlay>;
}

/** Gets an entry link's pop-up ready ahead of a tap (Just built, as its pieces come into view). */
export function usePeekPrefetch() {
  return useContext(PeekContext)?.prefetch;
}

/** Opens an entry's address over the page, or fetches it ahead, for a list with one listener for all its links. Null outside a Page. */
export const usePeek = () => useContext(PeekContext);

/**
 * A link to an entry. Inside a game's Pages it opens the entry in a pop-up on top; with a
 * modifier key (new tab) or outside a Page (Workshop previews), it's a plain link.
 */
export function EntryLink({ href, className, title, hold, held, label, children }: {
  href: string; className?: string; title?: string; children: React.ReactNode;
  /** It's an entry's own row or icon: held, it opens My play like any other (EntryAnchor.tsx). */
  hold?: boolean; label?: string;
  /** What a piece of it carries where it can be held (`pieceHold`, MyPlay.tsx). */
  held?: Record<string, string>;
}) {
  const peek = useContext(PeekContext);
  const link = (
    <Link href={href} className={className} aria-label={label} prefetch={peek ? false : undefined} {...held} {...(hold ? { [HOLD_TOO]: '' } : {})} draggable={hold || held?.['data-hold-piece'] ? false : undefined}
      onPointerEnter={() => peek?.prefetch(href)} onTouchStart={() => peek?.prefetch(href)}
      onClick={(e) => {
        if (!peek || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (peek.open(href)) e.preventDefault();
      }}>
      {children}
    </Link>
  );
  // A title is the one tooltip (components/Tip.tsx), not the browser's own.
  return title ? <Tip bare text={title}>{link}</Tip> : link;
}
