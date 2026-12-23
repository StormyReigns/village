'use client';

import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, MessageCircle, Pencil, X } from 'lucide-react';
import { entryThread } from '@/lib/threads';
import { gamePlace } from '@/lib/chat-data';
import { forumHref } from '@/lib/forum';
import { FixSeed } from '@/components/fix/seed';
import { useRouter } from 'next/navigation';
import type { Block, Entry, Route } from '@/data/pages';
import type { Change, RouteName } from '@/lib/changes';
import { agoWords, byPart, markOf, pendingOf, waitingWords, wordDiff, type Ghost } from '@/lib/ghost';
import { CHECK_SHOWS_IT, canCheck, checkWords, confirmDraft, unconfirmDraft } from '@/lib/checks';
import { browserClient } from '@/lib/supabase/browser';
import { useVillager } from '@/components/useVillager';
import { SignInSheet } from '@/components/SignInPrompt';
import { recheck, reloadWaiting, useCheck, useGhosts } from './waiting';
import { setShown, useShows } from './shows';

// A waiting update drawn over the live entry, on its own card (Build 14, docs/blocks/ghosts.md). The card's parts
// wrap themselves in GhostMark (the frame: violet dashed edge and hatch, a "New" or "Removed" tag) and GhostBody
// (the words: kept, struck or added), placed by the change keys (src/lib/changes.ts). Outside ghost view both draw
// their children as they are, so the card costs nothing when there's no update.

interface Scope {
  parts: Map<string, Change[]>;
  routeName: (r: Route) => string;
  /** Parts the card drew a mark for in this render; the rest are listed in the ghost's line ("Also"). */
  seen: Set<string>;
  /** 'pending': the player's own view with updates they keep in it; only a part two of them change is marked. */
  mode?: 'ghost' | 'pending';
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
  const { scope, changes } = useMarked(k, filter);
  if (!changes.length) return <>{children}</>;
  if (scope?.mode === 'pending') {
    return (
      <span data-pending-twice className={`ghost-part ghost-pending ${inline ? 'ghost-inline' : 'block'} ${className}`}>
        <span className="ghost-tag">Newer update</span>{children}
      </span>
    );
  }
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
  if (!changes?.length || !scope || scope.mode === 'pending') return <>{children}</>;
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
export function useGhostView({ gameId, block, entry, routes, host, onEdit }: {
  gameId: string; block: Block; entry: Entry; routes: RouteName[];
  /** Your own waiting update's "Edit": the card's edit mode on it (Build 17). */
  onEdit?: (g: Ghost) => void;
  /** The card's box: the bar sits over its top edge, and it's what a sideways swipe moves along. */
  host: React.RefObject<HTMLElement | null>;
}) {
  const ghosts = useGhosts(gameId, block, entry, routes);
  const router = useRouter();
  const me = useVillager();
  // Updates this player keeps in their own view ("Show in my app"), laid into the card while it isn't in ghost view.
  const shows = useShows(gameId, me === undefined ? undefined : me?.id ?? null);
  const kept = ghosts.filter((g) => !g.removal && shows.has(g.draft.id));
  const pending = kept.length ? pendingOf(entry, kept) : null;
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

  // `reuse`: take over the step the card's editor put in the history (after posting), rather than adding one.
  const show = (n = 0, reuse = false) => {
    const el = scrollerOf(host.current);
    spot.current = { el, top: el ? el.scrollTop : window.scrollY };
    setAt(n);
    if (!pushed.current) {
      // A fresh state object, never Next's own (see useOpenEntry), so Back closes ghost view.
      if (reuse) window.history.replaceState({ villageGhost: true }, '', window.location.href);
      else window.history.pushState({ villageGhost: true }, '', window.location.href);
      pushed.current = true;
    }
  };
  const close = () => {
    if (pushed.current) { pushed.current = false; window.history.back(); }
    setAt(null);
    restore();
  };
  // Listening while it's open, and after: if every update was sent on while it was open, the card is back to normal
  // and Back still has its step to take.
  const started = at !== null;
  useEffect(() => {
    if (!started) return;
    const onPop = () => {
      // Back from a sheet opened over the ghost (its talk) lands on the ghost's own step: it stays open.
      if ((window.history.state as { villageGhost?: boolean } | null)?.villageGhost) return;
      if (pushed.current) { pushed.current = false; setAt(null); restore(); }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [started, restore]);

  // Back from signing in to check one (?ghost=<draft>): that update opens again, once, with its talk (&talk=1).
  const wanted = useRef<string | null | undefined>(undefined);
  const [talkNow, setTalkNow] = useState(false);
  // Just posted from the card (Build 17): that update opens as soon as it's loaded, with a note.
  const [posted, setPosted] = useState<string | null>(null);
  const reuse = useRef(false);
  useEffect(() => {
    if (wanted.current === undefined) {
      const p = new URLSearchParams(window.location.search);
      wanted.current = p.get('ghost');
      if (wanted.current && p.get('talk') === '1') setTalkNow(true);
    }
    const n = wanted.current ? ghosts.findIndex((g) => g.draft.id === wanted.current) : -1;
    if (n < 0) return;
    wanted.current = null;
    const url = new URL(window.location.href);
    url.searchParams.delete('ghost');
    url.searchParams.delete('talk');
    window.history.replaceState(window.history.state, '', url);
    show(n, reuse.current);
    reuse.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when the updates arrive
  }, [ghosts, posted]);
  /** After posting from the card: open the player's update (new or replaced) once it's loaded. */
  const focusDraft = (id: string) => { wanted.current = id; reuse.current = true; setPosted(id); };

  const step = (d: number) => setAt((x) => (x === null ? x : Math.max(0, Math.min(ghosts.length - 1, x + d))));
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
  const onPointerDown = (p: React.PointerEvent) => {
    if (!open || p.pointerType === 'mouse') return;
    swipe.current = { x: p.clientX, y: p.clientY };
  };
  const onPointerUp = (p: React.PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || !open) return;
    const dx = p.clientX - s.x, dy = p.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  };
  const onPointerCancel = () => { swipe.current = null; };

  /** Keys while open: Escape closes, ← → step. True when it used the key. */
  const onKey = (e: KeyboardEvent) => {
    if (!open) return false;
    // A sheet opened over the card (signing in, a picture) has the keys, not the ghost under it.
    const top = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].at(-1);
    if (top && !top.contains(host.current)) return false;
    if (e.key === 'Escape') { close(); return true; }
    if (e.key === 'ArrowLeft') { step(-1); return true; }
    if (e.key === 'ArrowRight') { step(1); return true; }
    return false;
  };

  const routeName = useCallback((r: Route) => routes.find((o) => o.key === r)?.label ?? r, [routes]);
  // A new set each render, filled by the marks as the card draws.
  const seen = new Set<string>();
  const scope: Scope | null = ghost && !ghost.removal ? { parts: byPart(ghost.changes), routeName, seen } : null;
  // In your own view, only a part two kept updates both change is marked (the newer one shows).
  const pendingScope: Scope | null = !open && pending?.twice.length
    ? { mode: 'pending', routeName, seen, parts: new Map(pending.twice.map((k) => [k, pending.newest.get(k)!.changes.filter((c) => c.key === k)])) }
    : null;

  const cue = ghosts.length > 0 && !open ? (
    <div data-capture-hide className="mb-4 flex flex-wrap items-center gap-2">
      {pending && <span data-pending className="ghost-cue rounded-full px-2.5 py-0.5 text-xs font-bold">Pending · only in your app</span>}
      <button type="button" onClick={() => show()} className="ghost-cue inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold">
        <span className="ghost-dot" aria-hidden="true" /> {waitingWords(ghosts.length)}
      </button>
    </div>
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
      {posted === ghost.draft.id && (
        <p role="status" data-posted className="rounded-2xl bg-leaf-soft px-3 py-2 text-sm font-bold text-leaf">Your update is up and shows in your app. Others can check it now.</p>
      )}
      <GhostActions gameId={gameId} ghost={ghost} onGone={close} onEdit={onEdit} />
      <GhostTalk gameId={gameId} block={block} entry={entry} routes={routes} ghost={ghost} ghosts={ghosts} startOpen={talkNow}
        onPick={(id) => { const n = ghosts.findIndex((g) => g.draft.id === id); if (n >= 0) setAt(n); else router.push(`/g/${gameId}/workshop?draft=${id}`); }} />
    </div>
  ) : null;

  const pickDraft = (id: string) => { const n = ghosts.findIndex((g) => g.draft.id === id); if (n >= 0) show(n); else router.push(`/g/${gameId}/workshop?draft=${id}`); };
  /** The entry's chat, on its own card: there whether or not an update is waiting (docs/forums.md, "One home per chat").
   *  In ghost view the update's line above the card has it. */
  const talk = !open && entry.ref ? (
    <div data-capture-hide className="mt-4">
      <GhostTalk key={entry.id} gameId={gameId} block={block} entry={entry} routes={routes} ghosts={ghosts} startOpen={false} onPick={pickDraft} />
    </div>
  ) : null;

  /** The card, wrapped for ghost view: marks placed by key, or the whole card marked for a removal. */
  const wrap = (card: React.ReactNode) => {
    if (!ghost) return pendingScope ? <GhostScope.Provider value={pendingScope}>{card}</GhostScope.Provider> : card;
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
  const content: Entry = ghost ? { ...entry, ...ghost.shown }
    // Built from the kept updates alone, so a part one of them takes away is gone here too.
    : pending ? { ...pending.content, id: entry.id, ref: entry.ref } : entry;
  return { ghosts, open, ghost, cue, bar, head, talk, wrap, content, close, onKey, focusDraft, swipe: { onPointerDown, onPointerUp, onPointerCancel } };
}

/**
 * Under a ghost: "I saw this in my game" (a check, src/lib/checks.ts), how many saw it, "Show in my app", and for the
 * update's own author, Withdraw. A removal request is checked in the Workshop.
 */
function GhostActions({ gameId, ghost, onGone, onEdit }: { gameId: string; ghost: Ghost; onGone: () => void; onEdit?: (g: Ghost) => void }) {
  const me = useVillager();
  const id = ghost.draft.id;
  const shows = useShows(gameId, me === undefined ? undefined : me?.id ?? null);
  const check = useCheck(gameId, id);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [signIn, setSignIn] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  if (ghost.removal) return null;
  const mine = Boolean(me && me.id === ghost.draft.authorId);
  const shown = shows.has(id);
  const said = (e: string | null) => setNote(!e ? '' : /slow down/i.test(e) ? e : /permission|security|JWT/i.test(e) ? 'Sign in again to do that.' : "Couldn't save that. Try again.");

  const toggleCheck = async () => {
    const db = browserClient();
    if (!me || !db) { setSignIn(true); return; }
    if (!canCheck(me.id, ghost.draft.authorId)) return;
    setBusy(true);
    const e = check.mine ? await unconfirmDraft(db, id, me.id) : await confirmDraft(db, id, me.id);
    if (!e) {
      await recheck(gameId, id, !check.mine);
      if (!check.mine && CHECK_SHOWS_IT) said(await setShown(gameId, id, true));
      else setNote('');
    } else said(e);
    setBusy(false);
  };
  const withdraw = async () => {
    const db = browserClient();
    if (!db) return;
    setBusy(true);
    const { error } = await db.rpc('own_draft', { d: id, what: 'withdraw' });
    setBusy(false);
    if (error) { setNote(/decided/i.test(error.message) ? 'This update has already been decided.' : "Couldn't withdraw it. Try again."); return; }
    await setShown(gameId, id, false);
    onGone();
    reloadWaiting(gameId);
  };
  // Back here after signing in, with this update open again.
  const back = () => { const u = new URL(window.location.href); u.searchParams.set('ghost', id); return u.pathname + u.search; };

  return (
    <div data-ghost-actions className="mt-1 grid gap-2">
      {!mine && (
        <button type="button" onClick={toggleCheck} disabled={busy} aria-pressed={check.mine}
          className={'inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-60 '
            + (check.mine ? 'bg-leaf-soft text-leaf ring-1 ring-leaf' : 'btn-primary')}>
          {check.mine ? <><Check size={16} strokeWidth={3} aria-hidden="true" /> You saw this in your game</> : 'I saw this in my game'}
        </button>
      )}
      <p data-checks className="text-center text-xs text-muted">{checkWords(check.seen)}</p>
      <label className="inline-flex items-center gap-2 justify-self-start text-sm font-bold">
        <input type="checkbox" checked={shown} onChange={async (e) => said(await setShown(gameId, id, e.target.checked))} className="size-4 accent-[#8b3dff]" />
        Show in my app
      </label>
      {mine && !withdrawing && (
        <div className="flex flex-wrap items-center gap-3">
          {onEdit && (
            <button type="button" onClick={() => onEdit(ghost)} className="editable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold">
              <Pencil size={14} aria-hidden="true" /> Edit
            </button>
          )}
          <button type="button" onClick={() => setWithdrawing(true)} className="text-sm font-bold text-muted underline underline-offset-2 hover:text-berry">Withdraw</button>
        </div>
      )}
      {mine && withdrawing && (
        <p role="group" aria-label="Withdraw this update" className="flex flex-wrap items-center gap-2 text-sm">
          Take this update back? It leaves the queue.
          <button type="button" onClick={withdraw} disabled={busy} className="rounded-full bg-berry px-3 py-1 font-bold text-white disabled:opacity-60">Withdraw</button>
          <button type="button" onClick={() => setWithdrawing(false)} className="rounded-full px-3 py-1 font-bold ring-1 ring-line">Keep it</button>
        </p>
      )}
      {note && <p role="alert" className="text-sm text-berry">{note}</p>}
      {signIn && <SignInSheet next={back()} forWhat="say you saw this in your game" onClose={() => setSignIn(false)} />}
    </div>
  );
}

/** How many messages the entry's thread has (players' words, not notes), as the Workshop counts them. */
async function talkCount(gameId: string, key: string, draftIds: string): Promise<number> {
  const db = browserClient();
  if (!db) return 0;
  const { count } = await db.from('chat_messages').select('id', { count: 'exact', head: true })
    .eq('game_id', gameId).eq('kind', 'chat').is('removed_at', null)
    .or([`thread_key.eq.${key}`, ...(draftIds ? [`linked_draft_id.in.(${draftIds})`] : [])].join(','));
  return count ?? 0;
}

// The talk's sheet is loaded the first time a ghost opens, so a tap on "Discussion" opens it without waiting.
type Sheet = typeof import('./DiscussionSheet').default;
let TalkSheet: Sheet | null = null;
let talkLoading: Promise<Sheet> | null = null;
const loadTalk = () => (talkLoading ??= import('./DiscussionSheet').then((m) => (TalkSheet = m.default)).catch((err) => { talkLoading = null; throw err; }));

/**
 * "Discussion (4)", or "Discuss" when nobody has said anything yet (Build 16; on every entry's card from Build 27): the
 * entry's one chat, opened as a sheet over the app. Opening it is a step in the browser's history, so the phone's Back closes it and leaves the
 * ghost where it was; Back to that step from another chat opens it again (Build 28).
 */
function GhostTalk({ gameId, block, entry, routes, ghost, ghosts, startOpen, onPick }: {
  gameId: string; block: Block; entry: Entry; routes: RouteName[]; ghosts: Ghost[]; startOpen: boolean;
  /** The update it's opened from; none on the entry's own card, whose chat is the same one. */
  ghost?: Ghost; onPick: (draftId: string) => void;
}) {
  const page = useContext(FixSeed);
  const key = entryThread(block.id, entry);
  const draftIds = ghosts.map((g) => g.draft.id).join(',');
  const [count, setCount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [, loaded] = useReducer((n: number) => n + 1, 0);
  // Counted again each time the sheet closes (something may have been said).
  const [asked, recount] = useReducer((n: number) => n + 1, 0);
  const pushed = useRef(false);
  useEffect(() => {
    let live = true;
    talkCount(gameId, key, draftIds).then((n) => { if (live) setCount(n); }, () => {});
    return () => { live = false; };
  }, [gameId, key, draftIds, asked]);
  // On an ordinary card it waits until the card has settled: most players are only reading.
  const soon = ghost ? 0 : 1500;
  useEffect(() => {
    const t = setTimeout(() => { loadTalk().then(() => loaded(), () => {}); }, soon);
    return () => clearTimeout(t);
  }, [soon]);

  const show = useCallback(() => {
    setOpen(true);
    if (!pushed.current) {
      window.history.pushState({ villageTalk: key }, '', window.location.href);
      pushed.current = true;
    }
    if (!TalkSheet) loadTalk().then(() => loaded(), () => {});
  }, [key]);
  // Back (or forward) to the step this chat was opened in, from a chat it led to: open again.
  useEffect(() => {
    const reopen = () => {
      if (pushed.current || (window.history.state as { villageTalk?: string } | null)?.villageTalk !== key) return;
      pushed.current = true;
      show();
    };
    reopen();
    window.addEventListener('popstate', reopen);
    return () => window.removeEventListener('popstate', reopen);
  }, [key, show]);
  const shut = useCallback(() => {
    setOpen(false);
    if (pushed.current) { pushed.current = false; window.history.back(); }
    recount();
  }, []);
  useEffect(() => {
    if (!open) return;
    const onPop = () => {
      if ((window.history.state as { villageTalk?: string } | null)?.villageTalk) return;
      if (pushed.current) { pushed.current = false; setOpen(false); recount(); }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [open]);
  const started = useRef(false);
  useEffect(() => {
    if (!startOpen || started.current) return;
    started.current = true;
    show();
  }, [startOpen, show]);

  // Signing in from the sheet comes back to this update with its talk open; from the entry's card, to the chat's home.
  const next = () => {
    if (!ghost) return forumHref(gamePlace(gameId), { chat: key });
    const u = new URL(window.location.href);
    u.searchParams.set('ghost', ghost.draft.id);
    u.searchParams.set('talk', '1');
    return u.pathname + u.search;
  };
  const Sheet = TalkSheet;
  return (
    <>
      <button type="button" onClick={show} data-ghost-talk
        className="inline-flex items-center gap-1.5 justify-self-start rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
        <MessageCircle size={15} aria-hidden="true" /> {count ? `Discussion (${count})` : 'Discuss'}
      </button>
      {open && Sheet && (
        <Sheet gameId={gameId} page={page && page.blocks.some((b) => b.id === block.id) ? page : null} block={block} entry={entry}
          draftIds={draftIds ? draftIds.split(',') : []} routes={routes} signInNext={next()}
          onDraft={(id) => { shut(); onPick(id); }} onLeave={() => { pushed.current = false; setOpen(false); }} onClose={shut} />
      )}
    </>
  );
}
