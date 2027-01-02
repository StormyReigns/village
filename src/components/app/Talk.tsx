'use client';

import { useCallback, useContext, useEffect, useReducer, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircle, Pencil, Plus, Share2 } from 'lucide-react';
import { ConcernItems } from '@/components/concern/ConcernItems';
import { useGame } from '@/components/GamesProvider';
import { entryThings } from '@/lib/concerns';
import { basePicture, mapsOf } from '@/lib/world-map';
import type { Block, Entry } from '@/data/pages';
import type { RouteName } from '@/lib/changes';
import type { Ghost } from '@/lib/ghost';
import { badgeText, TALK_HINT } from '@/lib/chat-bubble';
import { gamePlace } from '@/lib/chat-data';
import { forumHref } from '@/lib/forum';
import { HOME_MOTION } from '@/lib/home-motion';
import { OPEN_TALK, type TalkAsk } from '@/lib/open-talk';
import { blockThread, entryThread } from '@/lib/threads';
import { CONTROL } from '@/lib/tip';
import { MenuItem, Popover } from '@/app/g/[game]/workshop/chat/Popover';
import { BubbleArt } from '@/components/chat/BubbleArt';
import { holdsItself, useHold } from '@/components/chat/useHold';
import { FixSeed } from '@/components/fix/seed';
import { Tip } from '@/components/Tip';
import { useHint } from '@/components/useHint';
import { hintDone } from '@/lib/hints';
import { holds } from '@/lib/my-play';
import { CARD_MENU, PLAY_HINT, PlayRows, PRESS_MS, usePlay } from './MyPlay';
import { useTalkCount } from './talk-counts';

// The sheet's code is fetched once a chat here could be opened, so a tap on the bubble opens it without waiting.
type Sheet = typeof import('./DiscussionSheet').default;
let TalkSheet: Sheet | null = null;
let talkLoading: Promise<Sheet> | null = null;
const loadTalk = () => (talkLoading ??= import('./DiscussionSheet').then((m) => (TalkSheet = m.default)).catch((err) => { talkLoading = null; throw err; }));

const NO_GHOSTS: Ghost[] = [];
/** Things on a card with a tap or a long-press of their own: holding them isn't holding the card. */
const OWN = `${CONTROL}, form, [contenteditable="true"], iframe, video, canvas`;
/** On a card that can be marked only these are left alone: what's typed in or played, and a linked entry with a hold of its own. Every other
 *  control there does its own thing on a tap, and a hold on it is a hold on the card (Matt, 2027-01-01: one that landed on the tier letter opened the tier list). */
const OWN_MARKED = 'input, textarea, select, form, [contenteditable="true"], iframe, video, canvas, [data-hold-piece]';
/** The one icon on the page that may bounce: the first in view. */
let bouncer: symbol | null = null;

/**
 * An entry's or a Block's way into its one chat (Build 36, docs/forums.md, "Ways in"): a small bubble with its number of
 * messages, or a quiet one with no number while nobody has spoken (2026-12-25), in the corner beside the pencil or Share; and
 * the press-and-hold menu (a right-click on a computer) of `host`. It opens as a sheet over the app, a step in the browser's history, so the
 * phone's Back closes it and leaves what was under it; Back to that step from another chat opens it again (Build 28).
 */
export function Talk({ gameId, block, entry, routes, host, ghost, ghosts = NO_GHOSTS, startOpen = false, onPick }: {
  gameId: string; block: Block; routes: RouteName[];
  /** None: the Block's own chat. */
  entry?: Entry;
  /** What's held for the menu: the entry's card, or the Block's name. */
  host: RefObject<HTMLElement | null>;
  /** The update showing on the card, if one is: signing in comes back to it. */
  ghost?: Ghost | null; ghosts?: Ghost[]; startOpen?: boolean;
  /** An update in the talk was tapped. */
  onPick?: (draftId: string) => void;
}) {
  const router = useRouter();
  const seed = useContext(FixSeed), page = seed?.blocks.some((b) => b.id === block.id) ? seed : null;
  const key = entry ? entryThread(block.id, entry) : blockThread(block.id);
  const draftIds = ghosts.map((g) => g.draft.id).join(',');
  // A Block only being tried out in the Workshop has no chat.
  const real = Boolean(entry || page);
  const [count, recount] = useTalkCount(gameId, real ? key : null, draftIds);
  const [open, setOpen] = useState(false);
  const [, loaded] = useReducer((n: number) => n + 1, 0);
  const pushed = useRef(false);
  const some = Boolean(count);
  useEffect(() => {
    if (!some) return;
    // It waits until the page has settled: most players are only reading.
    const t = setTimeout(() => { loadTalk().then(() => loaded(), () => {}); }, 1500);
    return () => clearTimeout(t);
  }, [some]);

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
  // Counted again each time the sheet closes (something may have been said).
  const shut = useCallback(() => {
    setOpen(false);
    if (pushed.current) { pushed.current = false; window.history.back(); }
    recount();
  }, [recount]);
  useEffect(() => {
    if (!open) return;
    const onPop = () => {
      if ((window.history.state as { villageTalk?: string } | null)?.villageTalk) return;
      if (pushed.current) { pushed.current = false; setOpen(false); recount(); }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [open, recount]);
  const started = useRef(false);
  useEffect(() => {
    if (!startOpen || started.current) return;
    started.current = true;
    show();
  }, [startOpen, show]);

  // Opened from something else on the card: "Ask the staff" about a video taken down (src/lib/open-talk.ts).
  useEffect(() => {
    if (!real) return;
    const asked = (e: Event) => {
      const at = (e as CustomEvent<TalkAsk>).detail;
      if (e.defaultPrevented || at.gameId !== gameId || at.key !== key) return;
      e.preventDefault();
      show();
    };
    window.addEventListener(OPEN_TALK, asked);
    return () => window.removeEventListener(OPEN_TALK, asked);
  }, [real, gameId, key, show]);

  // The menu, where the finger or the mouse is.
  const [menu, setMenu] = useState<{ x: number; y: number; tools: string[] } | null>(null);
  const spot = useRef<HTMLSpanElement>(null), finger = useRef({ x: 0, y: 0 });
  const closeMenu = useCallback(() => setMenu(null), []);
  /** The card's own buttons, so the menu does exactly what they do. */
  const tool = (name: string) => (host.current?.closest('[data-capture]') ?? host.current)?.querySelector<HTMLElement>(`[data-tool="${name}"]`);
  // What it can be marked as sits on top (docs/blocks/my-play.md), so an entry has one hold and one menu.
  const play = usePlay(), marks = entry && play?.of(block, entry), plays = Boolean(marks && holds(marks));
  const openMenu = (at: { x: number; y: number }) => {
    if (!real) return;
    if (plays) void hintDone(PLAY_HINT.name);
    loadTalk().then(() => loaded(), () => {});
    setMenu({ ...at, tools: [entry ? 'fix' : 'add', 'share'].filter((t) => tool(t)) });
  };
  const press = (name: string) => { setMenu(null); tool(name)?.click(); };
  const { touched } = useHold(host, () => openMenu(finger.current), plays ? OWN_MARKED : OWN, plays ? { pressMs: PRESS_MS } : undefined);
  const latest = useRef({ openMenu, touched });
  useEffect(() => { latest.current = { openMenu, touched }; });
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const down = (e: TouchEvent) => { const t = e.changedTouches[0]; finger.current = { x: t.clientX, y: t.clientY }; };
    const context = (e: MouseEvent) => {
      // A phone sends this for its own long-press: the hold has it already.
      if (latest.current.touched()) { e.preventDefault(); return; }
      // A mouse on a link still gets the browser's menu for it.
      if (holdsItself(e.target as Element, OWN)) return;
      // Words picked to be copied keep the browser's own menu.
      if (window.getSelection()?.toString()) return;
      e.preventDefault();
      latest.current.openMenu({ x: e.clientX, y: e.clientY });
    };
    // The card's picture, tapped (CardIcon in MyPlay.tsx).
    const asked = (e: Event) => { e.stopPropagation(); e.preventDefault(); latest.current.openMenu((e as CustomEvent<{ x: number; y: number }>).detail); };
    // A card in a list (Timeline, a cast's profile): the Page's own hold leaves it to this one.
    el.setAttribute('data-own-menu', plays ? 'marks' : '');
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('contextmenu', context);
    el.addEventListener(CARD_MENU, asked);
    return () => { el.removeAttribute('data-own-menu'); el.removeEventListener('touchstart', down); el.removeEventListener('contextmenu', context); el.removeEventListener(CARD_MENU, asked); };
  }, [host, plays]);
  // The card holds still under its menu (a profile slides with a finger).
  const menuOpen = menu !== null;
  useEffect(() => {
    const el = host.current;
    if (!menuOpen || !el) return;
    el.setAttribute('data-menu', '');
    return () => el.removeAttribute('data-menu');
  }, [menuOpen, host]);

  // The hint, on entries only: the first icon in view, one at a time.
  const icon = useRef<HTMLButtonElement>(null), who = useRef(Symbol());
  const [inView, setInView] = useState(false);
  const hints = Boolean(entry) && some;
  useEffect(() => {
    const el = icon.current, id = who.current;
    if (!hints || !el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const free = () => { if (bouncer === id) bouncer = null; };
    const io = new IntersectionObserver((seen) => {
      const now = seen.at(-1)!.isIntersecting;
      if (now) bouncer ??= id; else free();
      setInView(now && bouncer === id);
    }, { threshold: 1 });
    io.observe(el);
    return () => { io.disconnect(); free(); };
  }, [hints]);
  const { showing, done } = useHint(TALK_HINT.name, hints && inView && !open && !menuOpen ? key : null, TALK_HINT);
  const tap = () => { done(); show(); };

  // Signing in from the sheet comes back to this update with its talk open; from the card or a Block, to the chat's home.
  const next = () => {
    if (!ghost) return forumHref(gamePlace(gameId), { chat: key });
    const u = new URL(window.location.href);
    u.searchParams.set('ghost', ghost.draft.id);
    u.searchParams.set('talk', '1');
    return u.pathname + u.search;
  };
  // What a concern here could be about: an entry's pictures, or its words; a Block's map.
  const gameName = useGame(gameId)?.shortTitle ?? gameId;
  const about = () => (entry ? entryThings(entry, `${entry.name}, in ${gameName}`)
    : mapsOf(block).map((m) => ({ ref: `map-pictures/${basePicture(m).picture}`, where: `The map of ${m.name}, in ${gameName}`, label: `The map ${m.name}` })));
  const Sheet = TalkSheet, name = entry ? 'Discussion' : `${block.title} discussion`;
  // On its way to the bubble: the sheet's code, for one nobody has spoken in, which isn't fetched ahead.
  const near = () => { if (!TalkSheet) loadTalk().then(() => loaded(), () => {}); };
  return (
    <>
      <span ref={spot} hidden />
      {real && (
        <Tip text={some ? `${name}: ${count} ${count === 1 ? 'message' : 'messages'}` : entry ? 'Start a chat' : `Start a chat about ${block.title}`} className="shrink-0">
          <button ref={icon} type="button" onClick={tap} onPointerEnter={near} onFocus={near} data-capture-hide data-ghost-talk={entry ? '' : undefined} data-block-talk={entry ? undefined : ''}
            aria-label={some ? `${name} (${count})` : entry ? 'Start a chat' : `Start a chat about ${block.title}`} data-quiet={some ? undefined : ''} data-hint={showing ? '' : undefined} className="tap talk-icon"
            style={{ '--hm-ease': HOME_MOTION.ease, '--hm-hint': `${HOME_MOTION.idleHintMs}ms` } as CSSProperties}>
            <span className="talk-icon-art"><BubbleArt width={22} /></span>{some && badgeText(count!)}
          </button>
        </Tip>
      )}
      <Popover anchor={spot} at={menu ?? undefined} open={menuOpen} onClose={closeMenu} label={`${entry?.name ?? block.title} options`}>
        <div data-hold-menu className="grid min-w-44 max-w-72 gap-0.5 text-sm">
          {plays && entry && <><PlayRows block={block} entry={entry} onDone={closeMenu} /><hr className="mx-2 my-0.5 border-line" /></>}
          <MenuItem onClick={() => { setMenu(null); tap(); }} icon={<MessageCircle size={15} aria-hidden="true" />}>{some ? `Discussion (${count})` : 'Start a chat'}</MenuItem>
          {menu?.tools.includes('fix') && <MenuItem onClick={() => press('fix')} icon={<Pencil size={15} aria-hidden="true" />}>Fix</MenuItem>}
          {menu?.tools.includes('add') && <MenuItem onClick={() => press('add')} icon={<Plus size={15} aria-hidden="true" />}>Add</MenuItem>}
          {menu?.tools.includes('share') && <MenuItem onClick={() => press('share')} icon={<Share2 size={15} aria-hidden="true" />}>Share</MenuItem>}
          {menuOpen && <ConcernItems things={about()} gameId={gameId} onPick={closeMenu} />}
        </div>
      </Popover>
      {open && Sheet && (
        <Sheet gameId={gameId} page={page} block={block} entry={entry} draftIds={draftIds ? draftIds.split(',') : []} routes={routes} signInNext={next()}
          onDraft={(id) => { shut(); if (onPick) onPick(id); else router.push(`/g/${gameId}/workshop?draft=${id}`); }}
          onLeave={() => { pushed.current = false; setOpen(false); }} onClose={shut} />
      )}
    </>
  );
}
