'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Block, Entry, Route } from '@/data/pages';
import type { Change, RouteName } from '@/lib/changes';
import { agoWords, byPart, markOf, waitingWords, wordDiff, type Ghost } from '@/lib/ghost';
import { useGhosts } from './waiting';

// A waiting update drawn over the live entry, on its own card (Build 14, docs/blocks/ghosts.md). The card's parts
// wrap themselves in GhostMark (the frame: violet dashed edge and hatch, a "New" or "Removed" tag) and GhostBody
// (the words: kept, struck or added), placed by the change keys (src/lib/changes.ts). Outside ghost view both draw
// their children as they are, so the card costs nothing when there's no update.

interface Scope {
  parts: Map<string, Change[]>;
  routeName: (r: Route) => string;
  /** Parts the card drew a mark for in this render; the rest are listed in the ghost's line ("Also"). */
  seen: Set<string>;
}
const GhostScope = createContext<Scope | null>(null);
/** The changes of the nearest GhostMark, for the GhostBody inside it. */
const MarkChanges = createContext<Change[] | null>(null);

const matches = (key: string, k: string) => (k.endsWith('*') ? key.startsWith(k.slice(0, -1)) : key === k);

function useMarked(k: string | string[], filter?: (c: Change) => boolean) {
  const scope = useContext(GhostScope);
  if (!scope) return { scope, changes: [] as Change[] };
  const keys = Array.isArray(k) ? k : [k];
  const changes: Change[] = [];
  for (const [key, cs] of scope.parts) {
    if (!keys.some((x) => matches(key, x))) continue;
    const mine = filter ? cs.filter(filter) : cs;
    if (mine.length) { changes.push(...mine); scope.seen.add(key); }
  }
  return { scope, changes };
}

/** The frame around one part of a card that a waiting update changes. */
export function GhostMark({ k, filter, inline = false, className = '', children }: {
  /** The part's key, or several; a key ending in * matches every key that starts with it. */
  k: string | string[];
  /** Only some of its changes (a route's versions, or not). */
  filter?: (c: Change) => boolean;
  inline?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const { changes } = useMarked(k, filter);
  if (!changes.length) return <>{children}</>;
  const mark = markOf(changes);
  const Tag = inline ? 'span' : 'div';
  return (
    <MarkChanges.Provider value={changes}>
      <Tag data-ghost={mark} className={`ghost-part ${inline ? 'ghost-inline' : 'block'} ${className}`}>
        {mark !== 'changed' && <span className="ghost-tag">{mark === 'new' ? 'New' : 'Removed'}</span>}
        {children}
      </Tag>
    </MarkChanges.Provider>
  );
}

/** The words of a marked part: as they'll be when it's new, struck through when it's taken away, and the changed
 *  words beside the old ones when it's changed. */
export function GhostBody({ inline = false, children }: { inline?: boolean; children: React.ReactNode }) {
  const changes = useContext(MarkChanges);
  const scope = useContext(GhostScope);
  if (!changes?.length || !scope) return <>{children}</>;
  const mark = markOf(changes);
  const Tag = inline ? 'span' : 'div';
  if (mark === 'new') return <>{children}</>;
  if (mark === 'removed') return <Tag className="ghost-gone">{children}</Tag>;
  return (
    <Tag className={inline ? '' : 'mt-1 grid gap-1 leading-relaxed'}>
      {changes.map((c, i) => (
        <Tag key={`${c.key}.${c.route ?? ''}.${c.stat ?? ''}.${i}`} className={inline ? '' : 'block'}>
          {c.route && <span className="font-bold">As {scope.routeName(c.route)}: </span>}
          {c.stat && !inline && <span className="font-bold">{c.label}: </span>}
          <Diff before={c.before} after={c.after} />
        </Tag>
      ))}
    </Tag>
  );
}

/** Words kept, struck (old) and highlighted (new). */
export function Diff({ before, after }: { before?: string; after?: string }) {
  const pieces = wordDiff(before, after);
  const words = (t: string) => t.split(' ').map((w, i) => (w === '\n' ? <br key={i} /> : <span key={i}>{i > 0 && ' '}{w}</span>));
  return (
    <>
      {pieces.map((p, i) => {
        const gap = i > 0 ? ' ' : '';
        if (p.op === 'same') return <span key={i}>{gap}{words(p.text)}</span>;
        if (p.op === 'del') return <span key={i}>{gap}<del className="ghost-del"><span className="sr-only">was </span>{words(p.text)}</del></span>;
        return <span key={i}>{gap}<ins className="ghost-ins"><span className="sr-only">now </span>{words(p.text)}</ins></span>;
      })}
    </>
  );
}

/** One number a waiting update changes (a stat box), or undefined. */
export function useGhostStat(statKey: string): Change | undefined {
  const scope = useContext(GhostScope);
  if (!scope) return undefined;
  for (const cs of scope.parts.values()) {
    const c = cs.find((x) => x.stat === statKey);
    if (c) return c;
  }
  return undefined;
}

/** A stat's value in ghost view: the old number struck beside the new one. */
export function StatDiff({ change }: { change: Change }) {
  return (
    <span className="inline-flex items-baseline gap-1">
      {change.before !== undefined && <del className="ghost-del text-[0.7em]"><span className="sr-only">was </span>{change.before}</del>}
      {change.after !== undefined ? <ins className="ghost-ins"><span className="sr-only">now </span>{change.after}</ins> : <span>–</span>}
    </span>
  );
}

/** Changes the card has no place for (its order, map pin, wiki page, a field that's switched off), listed above it. */
function AlsoChanges({ changes }: { changes: Change[] }) {
  const scope = useContext(GhostScope);
  const rest = scope ? changes.filter((c) => !scope.seen.has(c.key)) : [];
  if (!rest.length) return null;
  return (
    <ul data-ghost="changed" aria-label="Also in this update" className="ghost-part order-1 mb-4 grid gap-0.5 px-3 py-2 text-sm">
      {rest.map((c, n) => <li key={n}><span className="font-bold">{c.label}: </span><Diff before={c.before} after={c.after} /></li>)}
    </ul>
  );
}

/** The nearest box that scrolls (the card's panel, or the page). */
function scrollerOf(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/**
 * Ghost view for one entry's card: the cue ("1 update waiting"), the bar (‹ 1/3 › and close) and what the card
 * draws while it's open. Opening is a step in the browser's history, like the fix sheet, so the phone's Back closes
 * it; closing puts the card back where it was scrolled to.
 */
export function useGhostView({ gameId, block, entry, routes, host }: {
  gameId: string; block: Block; entry: Entry; routes: RouteName[];
  /** The card's box: the bar sits over its top edge, and it's what a sideways swipe moves along. */
  host: React.RefObject<HTMLElement | null>;
}) {
  const ghosts = useGhosts(gameId, block, entry, routes);
  const [at, setAt] = useState<number | null>(null);
  const open = at !== null && ghosts.length > 0;
  const i = open ? Math.min(at, ghosts.length - 1) : 0;
  const ghost: Ghost | null = open ? ghosts[i] : null;
  const pushed = useRef(false);
  const spot = useRef<{ el: HTMLElement | null; top: number } | null>(null);

  const restore = useCallback(() => {
    const s = spot.current;
    spot.current = null;
    if (!s) return;
    requestAnimationFrame(() => { if (s.el) s.el.scrollTop = s.top; else window.scrollTo({ top: s.top }); });
  }, []);

  const show = () => {
    const el = scrollerOf(host.current);
    spot.current = { el, top: el ? el.scrollTop : window.scrollY };
    setAt(0);
    if (!pushed.current) {
      // A fresh state object, never Next's own (see useOpenEntry), so Back closes ghost view.
      window.history.pushState({ villageGhost: true }, '', window.location.href);
      pushed.current = true;
    }
  };
  const close = useCallback(() => {
    if (pushed.current) { pushed.current = false; window.history.back(); }
    setAt(null);
    restore();
  }, [restore]);
  // Listening while it's open, and after: if every update was sent on while it was open, the card is back to normal
  // and Back still has its step to take.
  const started = at !== null;
  useEffect(() => {
    if (!started) return;
    const onPop = () => { if (pushed.current) { pushed.current = false; setAt(null); restore(); } };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [started, restore]);

  const step = useCallback((d: number) => setAt((x) => (x === null ? x : Math.max(0, Math.min(ghosts.length - 1, x + d)))), [ghosts.length]);
  // Each update opens on its first changed part.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      const el = host.current?.querySelector<HTMLElement>('[data-ghost]');
      el?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, 60);
    return () => clearTimeout(t);
  }, [open, i, host]);

  // A sideways swipe on the card moves between updates (touch only; a mouse uses the arrows).
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = useCallback((p: React.PointerEvent) => {
    if (!open || p.pointerType === 'mouse') return;
    swipe.current = { x: p.clientX, y: p.clientY };
  }, [open]);
  const onPointerUp = useCallback((p: React.PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || !open) return;
    const dx = p.clientX - s.x, dy = p.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  }, [open, step]);
  const onPointerCancel = useCallback(() => { swipe.current = null; }, []);

  /** Keys while open: Escape closes, ← → step. True when it used the key. */
  const onKey = useCallback((e: KeyboardEvent) => {
    if (!open) return false;
    if (e.key === 'Escape') { close(); return true; }
    if (e.key === 'ArrowLeft') { step(-1); return true; }
    if (e.key === 'ArrowRight') { step(1); return true; }
    return false;
  }, [open, close, step]);

  const routeName = useCallback((r: Route) => routes.find((o) => o.key === r)?.label ?? r, [routes]);
  // A new set each render, filled by the marks as the card draws.
  const seen = new Set<string>();
  const scope: Scope | null = ghost && !ghost.removal ? { parts: byPart(ghost.changes), routeName, seen } : null;

  const cue = ghosts.length > 0 && !open ? (
    <button type="button" data-capture-hide onClick={show} className="ghost-cue mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold">
      <span className="ghost-dot" aria-hidden="true" /> {waitingWords(ghosts.length)}
    </button>
  ) : null;

  const bar = ghost ? (
    <div data-capture-hide role="toolbar" aria-label="Waiting updates"
      className="absolute left-1/2 top-0 z-(--z-sticky) flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5">
      <span className="ghost-bar inline-flex h-8 items-center rounded-full px-1 text-sm font-bold">
        <button type="button" onClick={() => step(-1)} disabled={i === 0} aria-label="Previous update" className="grid size-7 place-items-center rounded-full hover:bg-white/15 disabled:opacity-30"><ChevronLeft size={16} aria-hidden="true" /></button>
        <span aria-live="polite" className="min-w-8 text-center tabular-nums">{i + 1}/{ghosts.length}</span>
        <button type="button" onClick={() => step(1)} disabled={i === ghosts.length - 1} aria-label="Next update" className="grid size-7 place-items-center rounded-full hover:bg-white/15 disabled:opacity-30"><ChevronRight size={16} aria-hidden="true" /></button>
      </span>
      <button type="button" onClick={close} aria-label="Close updates" className="ghost-bar grid size-8 place-items-center rounded-full hover:opacity-90"><X size={16} aria-hidden="true" /></button>
    </div>
  ) : null;

  const head = ghost ? (
    <div data-ghost-head className="mb-4 grid gap-1.5 text-sm">
      <p>
        <span className="font-bold">{ghost.title}</span>
        <span className="text-muted"> · by {ghost.draft.author} · {agoWords(ghost.draft.createdAt)}</span>
        {ghost.draft.theory && <span className="ml-1.5 rounded-full bg-card-2 px-2 py-0.5 text-xs font-bold text-muted">Theory</span>}
      </p>
      {/* Voting and the talk about this update come here (Builds 15 and 16). */}
      <div data-ghost-slot="votes" className="empty:hidden" />
    </div>
  ) : null;

  /** The card, wrapped for ghost view: marks placed by key, or the whole card marked for a removal. */
  const wrap = (card: React.ReactNode) => {
    if (!ghost) return card;
    if (ghost.removal) return <div data-ghost="removed" className="ghost-part ghost-removed block p-2"><span className="ghost-tag">Removed</span>{card}</div>;
    // "Also" is drawn after the card, once its marks have said which parts they placed, and shown above it.
    return (
      <GhostScope.Provider value={scope}>
        <div className="flex flex-col">
          <div className="order-2 min-w-0">{card}</div>
          <AlsoChanges changes={ghost.changes} />
        </div>
      </GhostScope.Provider>
    );
  };

  // Keeps the entry's id and card, so parts that need them (its community tier, party mark) still draw.
  const content: Entry = ghost ? { ...entry, ...ghost.shown } : entry;
  return { ghosts, open, ghost, cue, bar, head, wrap, content, close, onKey, swipe: { onPointerDown, onPointerUp, onPointerCancel } };
}
