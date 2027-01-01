'use client';

import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, ChevronRight, ClipboardList } from 'lucide-react';
import type { Block, Entry, Page, Route } from '@/data/pages';
import { Popover } from '@/app/g/[game]/workshop/chat/Popover';
import { holdsItself, useHold } from '@/components/chat/useHold';
import { Piece } from '@/components/Piece';
import { useAddress } from '@/components/useAddress';
import { useHint } from '@/components/useHint';
import { useVillager } from '@/components/useVillager';
import { gemCss } from '@/lib/gem-cut';
import { hintDone } from '@/lib/hints';
import { haveKey, holds, holdWords, marked, markWords, partyMarks, runsFor, runsSeen, some, withNames, type Marks, type PartyPlace, type Run } from '@/lib/my-play';
import type { PartyIndex } from '@/lib/planner';
import { gearOf, goWith, withWhom, type Named } from '@/lib/together';
import type { RouteOption } from './EntryPanel';
import { useTicks } from './entries';
import { usePeek } from './Peek';
import { catchUp, onPartyIndex, partyIndex, setMember } from './party-store';
import { useLinks } from './play-store';
import { putTogether, takeApart, type Half } from './put-together';

// My play (docs/blocks/my-play.md, Builds 73 and 78a): hold an entry anywhere in the app and say "I have it", put it in your party, or use it
// with another entry. The entry's
// icon is cut like a gem where there's something to hold (`cut` on Piece and EntryPiece), and wears a small mark once it's marked. One
// listener for a whole Page: a list of 394 has none of its own. On a card the same rows sit on top of the card's own hold menu (Talk.tsx).

/** The hint in a list: an icon presses itself in and says what holding it is for, after this long without a touch (ms), twice ever, never again after a hold. */
export const PLAY_HINT = { name: 'my-play', afterMs: 2500, max: 2, polite: true } as const;
/** The same on an entry's card, where it's read one at a time: a little sooner, with a count of its own, so a list can't use it up (Build 85). */
const CARD_HINT = { name: 'my-play-card', afterMs: 1500, max: 2, polite: true, known: PLAY_HINT.name } as const;
/** The icon gives this soon under a finger (ms), so it's seen within a tenth of a second on a slow phone too; a flick has mostly moved by then. */
export const PRESS_MS = 30;
/** How long Undo stays after a change (ms). */
const UNDO_MS = 7000;
/** Sent by a card's picture when it's tapped: the card's menu opens there (Talk.tsx). */
export const CARD_MENU = 'village:card-menu';

// The picker for "Use with…": fetched as a menu that has the row opens.
const loadUse = () => import('./UseWith');
const UseWith = lazy(loadUse);

type PlayBlock = Pick<Block, 'id' | 'type' | 'fields' | 'look'>;
interface Play {
  gameId: string;
  places: PartyPlace[];
  route: Route | 'all'; routes: RouteOption[]; noun: string;
  me?: string;
  /** An entry's marks, or null where it has nothing to mark. */
  of: (block: PlayBlock, e: Pick<Entry, 'id' | 'name' | 'routes' | 'header'>) => Marks | null;
  /** Resolves to words when the account wouldn't take it. */
  toggle: (key: string) => Promise<string | null>;
  ticks: Set<string>;
  index: PartyIndex | null;
  /** The Page all this is on. */
  page?: string;
  /** Opens the picker for "Use with…". */
  use: (block: PlayBlock, e: Entry) => void;
}
const PlayContext = createContext<Play | null>(null);
/** Null in the Workshop's previews: nothing can be marked there, and nothing says so. */
export const usePlay = () => useContext(PlayContext);

/** The party index on this device, kept current as a party changes. */
export function usePartyIndex(gameId: string) {
  return useSyncExternalStore(onPartyIndex, () => (gameId ? partyIndex(gameId) : null), () => null);
}

/** What a row, tile or picture that can be held carries. */
export const holdMark = (m: Marks | null | undefined) => (m ? { 'data-holds': '' } : {});
/** How an entry's icon is cut: flat with nothing to mark, more light on it once it's marked. */
export const cutOf = (m: Marks | null | undefined) => (m ? (marked({ ...m, who: [] }) ? 'on' as const : 'rest' as const) : undefined);

/**
 * Around everything that shows entries: a Page, the game's home, a card over a chat. `page`: the Page it's on, whose entries it listens
 * for. `more`: Blocks from other Pages whose entries show here too, a Planner's units, classes and items.
 */
export function MyPlayProvider({ gameId, page, more, places = NONE, route, routes, noun = 'Route', children }: {
  gameId: string; page?: Page; more?: Block[]; places?: PartyPlace[]; route: Route | 'all'; routes: RouteOption[]; noun?: string; children: React.ReactNode;
}) {
  const [ticks, toggle] = useTicks(gameId), links = useLinks(gameId);
  const [using, setUsing] = useState<{ block: PlayBlock; entry: Entry } | null>(null);
  const use = useCallback((block: PlayBlock, entry: Entry) => setUsing({ block, entry }), []);
  const index = usePartyIndex(gameId), me = useVillager()?.id, pageId = page?.id;
  // Worked out once for the whole Page, so a list of 394 only looks its rows up.
  const ties = useMemo(() => ({ links: withWhom(links.values(), route), gear: gearOf(index, runsSeen(route, routes).map(([run]) => run)) }), [links, index, route, routes]);
  const play = useMemo<Play>(() => ({
    gameId, places, route, routes, noun, me, toggle, ticks, index, page: pageId, use,
    of: (block, e) => {
      const id = `${block.id}.${e.id}`, key = haveKey(block, e.id), joins = places.some((p) => p.roster === block.id && runsFor(p, e, route, routes).length > 0);
      const at = partyMarks(index, id, route, routes);
      const linked = ties.links.get(id) ?? NO_TIES, gear = (at.party.length && ties.gear.get(e.name)) || NO_TIES;
      const tied = gear.length ? [...gear, ...linked.filter((l) => !gear.some((g) => g.key === l.key))] : linked;
      // One that's with something can always be taken apart, though its Planner may be gone.
      const uses = !e.header && (tied.length > 0 || goWith(places, block.id).length > 0);
      return key || joins || uses || at.party.length ? { have: key ? ticks.has(key) : undefined, joins, ...at, uses, ties: tied } : null;
    },
  }), [gameId, places, route, routes, noun, me, toggle, index, ticks, ties, pageId, use]);
  return (
    <PlayContext.Provider value={play}>
      <style href="gem-cut" precedence="default">{gemCss}</style>
      {children}
      {page && page.blocks.length > 0 && <PageHold page={page} more={more} />}
      {using && <Suspense fallback={null}><UseWith block={using.block} entry={using.entry} onClose={() => setUsing(null)} /></Suspense>}
    </PlayContext.Provider>
  );
}
const NONE: PartyPlace[] = [], NO_TIES: Named[] = [];

/** A card outside a Page's own provider (over a chat) still says what's yours. */
export function WithPlay(p: { gameId: string; route: Route | 'all'; routes: RouteOption[]; children: React.ReactNode }) {
  return usePlay() ? p.children : <MyPlayProvider {...p} />;
}

// ------------------------------------------------------------------ Undo

interface Change { gameId: string; key: string; words: string; undo?: () => void; id: number }
let change: Change | null = null, timer: ReturnType<typeof setTimeout> | undefined, count = 0;
const heard = new Set<() => void>();
function say(next: Omit<Change, 'id'> | null) {
  clearTimeout(timer);
  change = next && { ...next, id: ++count };
  heard.forEach((f) => f());
  if (next) timer = setTimeout(() => say(null), UNDO_MS);
}
const useChange = () => useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f); }; }, () => change, () => null);

/** Flips a mark, and keeps the way back for a moment. */
function useMarking(play: Play, block: Block, entry: Entry) {
  const key = `${block.id}.${entry.id}`, { gameId, me } = play;
  // It stays marked here; the account says why it wouldn't take it.
  const flip = (k: string) => { void play.toggle(k).then((failed) => { if (failed) say({ gameId, key, words: failed }); }); };
  const have = (on: boolean) => {
    const k = haveKey(block, entry.id)!;
    flip(k);
    say({ gameId, key, words: on ? '' : 'No longer marked', undo: () => { say(null); flip(k); } });
  };
  const party = (place: PartyPlace, run: Run, on: boolean) => {
    const go = (now: boolean) => setMember({ gameId, place, run: run.key, block, entry, on: now, me }).then((failed) => { if (failed) say({ gameId, key, words: failed }); });
    void go(on);
    say({ gameId, key, words: on ? '' : 'Out of your party', undo: () => { say(null); void go(!on); } });
  };
  return { have, party };
}

/** Puts an entry with another, or takes them apart, and keeps the way back for a moment. Resolves to words when it couldn't be kept. */
export function usePairing(play: Play, block: string, entry: Entry) {
  const key = `${block}.${entry.id}`, { gameId, places, route, routes, me } = play;
  return (two: Half, on: boolean): Promise<string | null> => {
    const one: Half = { key, name: entry.name, block, categories: entry.categories };
    const done = (on ? putTogether : takeApart)({ gameId, places, route, routes, me, one, two });
    const told = (failed: string | null) => { if (failed) say({ gameId, key, words: failed }); return failed; };
    say({ gameId, key, words: on ? '' : `No longer with ${two.name}`, undo: () => { say(null); void done.undo().then(told); } });
    return done.failed.then(told);
  };
}

// ------------------------------------------------------------------ The menu

type Kind = 'have' | 'party';
const MARK = { have: [Check, 'var(--leaf)'], party: [ClipboardList, 'var(--slate)'] } as const;
/** The marks, small and solid: green for having it, the Planner's slate for the party and what it's with. */
export function MarkPiece({ kind, size = 18, on = true, snap, label }: { kind: Kind; size?: number; on?: boolean; snap?: boolean; label?: string }) {
  const [Icon, color] = MARK[kind];
  return <Piece size={size} color={color} outline={!on} snap={snap} label={label}><Icon size={Math.round(size * (kind === 'have' ? 0.52 : 0.46))} strokeWidth={kind === 'have' ? 3.5 : 2.6} aria-hidden="true" /></Piece>;
}

/** One switch in the menu. */
function Row({ kind, on, note, disabled, onFlip, children }: { kind: Kind; on: boolean; note?: string; disabled?: boolean; onFlip: () => void; children: React.ReactNode }) {
  const [touched, setTouched] = useState(false);
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => { setTouched(true); onFlip(); }}
      className="flex min-h-9 w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left font-bold hover:bg-card-2 disabled:opacity-50 pointer-coarse:min-h-11">
      <span className="grid w-7 shrink-0 place-items-center"><MarkPiece key={String(on)} kind={kind} size={26} on={on} snap={on && touched} /></span>
      <span className="leading-tight">{children}{note && <span className="block text-xs font-normal text-muted">{note}</span>}</span>
    </button>
  );
}

/**
 * What an entry can be marked as today, as switches. With both, the menu stays open so two things can be done in one visit; with one,
 * choosing it is the end of it. Nothing where there's nothing to mark. `onDone`: close the menu.
 */
export function PlayRows({ block, entry, onDone, rest }: { block: Block; entry: Entry; onDone: () => void; /** "I have it" is there already, drawn by who asks (a piece's menu). */ rest?: boolean }) {
  const play = usePlay(), m = play?.of(block, entry);
  if (!play || !m || !holds(m)) return null;
  return <Rows play={play} m={m} block={block} entry={entry} onDone={onDone} rest={rest} />;
}
function Rows({ play, m, block, entry, onDone, rest }: { play: Play; m: Marks; block: Block; entry: Entry; onDone: () => void; rest?: boolean }) {
  const { gameId, me, index } = play;
  const { have, party } = useMarking(play, block, entry);
  const [open, setOpen] = useState(false);
  const parties = play.places.filter((p) => p.roster === block.id).map((place) => ({ place, runs: runsFor(place, entry, play.route, play.routes) })).filter((p) => p.runs.length);
  // Signed in: a party changed on another device is asked for now, when it's about to be needed, not on every Page.
  const asked = useRef(false);
  useEffect(() => {
    if (!me || asked.current) return;
    asked.current = true;
    for (const { place, runs } of parties) catchUp(gameId, place, block, runs.map((r) => r.key), me).catch(() => {});
  });
  useEffect(() => { if (m.uses) loadUse().catch(() => {}); }, [m.uses]);
  const names = withNames(m);
  const only = !(m.have !== undefined && parties.length);
  const inRun = (run: string) => Boolean(index?.byRoute[run]?.members.includes(`${block.id}.${entry.id}`));
  const full = (place: PartyPlace, run: string) => !inRun(run) && (index?.byRoute[run]?.members.length ?? 0) >= place.size;
  const run = (place: PartyPlace, r: Run, words: string, note?: string) => (
    <Row key={place.planner + r.key} kind="party" on={inRun(r.key)} disabled={full(place, r.key)} note={full(place, r.key) ? `Full: ${place.size} of ${place.size}` : note}
      onFlip={() => { party(place, r, !inRun(r.key)); if (only) onDone(); }}>{words}</Row>
  );
  return (
    <div data-my-play className="grid gap-0.5">
      {m.have !== undefined && !rest && <Row kind="have" on={m.have} onFlip={() => { have(!m.have); if (only) onDone(); }}>I have it</Row>}
      {parties.map(({ place, runs }) => (runs.length === 1
        ? run(place, runs[0], 'In my party', runs[0].label && `${runs[0].label}’s run`)
        : (
          <div key={place.planner}>
            {/* No one route picked, and each has its own party: whose run is asked here, and the Page's own filter stays as it is. */}
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-9 w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left font-bold hover:bg-card-2 pointer-coarse:min-h-11">
              <span className="grid w-7 shrink-0 place-items-center"><MarkPiece kind="party" size={26} on={runs.some((r) => inRun(r.key))} /></span>
              <span className="flex-1 leading-tight">In my party<span className="block text-xs font-normal text-muted">{runs.filter((r) => inRun(r.key)).map((r) => r.label).join(', ') || 'Pick whose run'}</span></span>
              <ChevronDown size={16} className={'text-muted transition-transform ' + (open ? 'rotate-180' : '')} aria-hidden="true" />
            </button>
            {open && <div className="thin-scroll ml-4 grid max-h-60 gap-0.5 overflow-y-auto">{runs.map((r) => run(place, r, r.label ?? ''))}</div>}
          </div>
        )))}
      {m.uses && (
        <button type="button" onClick={() => { onDone(); play.use(block, entry); }} className="flex min-h-9 w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left font-bold hover:bg-card-2 pointer-coarse:min-h-11">
          <span className="grid w-7 shrink-0 place-items-center"><MarkPiece kind="party" size={26} on={names.length > 0} /></span>
          <span className="min-w-0 flex-1 leading-tight">Use with…{names.length > 0 && <span className="block text-xs font-normal text-muted">{some(names)}</span>}</span>
          <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** What isn't an entry's hold: a box to tick, something to type in, a link of its own (the phone's own menu; an entry's row is a link that's held like any row: EntryAnchor.tsx), a card with its own menu. */
const NOT_ROW = 'input, textarea, select, label, a[href], [role="checkbox"], [data-check-row], [data-own-menu]';
const heldRow = (t: Element) => t.closest<HTMLElement>('[data-holds]');
interface Open { key: string; x: number; y: number; from?: HTMLElement }

/**
 * The other ways to ask for a held thing's menu: a right-click, the menu key and Shift F10. `own`: what has a hold of its own;
 * `find`: what was held. Gives where the finger last landed, for the hold itself (useHold).
 */
function useMenuKeys(field: RefObject<HTMLElement | null>, own: string, find: (t: Element) => HTMLElement | null, show: (row: HTMLElement, at: { x: number; y: number }, from?: HTMLElement) => void, touched: () => boolean, finger: RefObject<{ x: number; y: number }>) {
  const latest = useRef({ show, touched, find });
  useEffect(() => { latest.current = { show, touched, find }; });
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    const down = (e: TouchEvent) => { const t = e.changedTouches[0]; finger.current = { x: t.clientX, y: t.clientY }; };
    /** Under the row's icon, for a menu asked for with the keyboard. */
    const byKey = (row: HTMLElement) => {
      const r = (row.querySelector('[data-cut]') ?? row).getBoundingClientRect();
      latest.current.show(row, { x: r.left + Math.min(r.width / 2, 40), y: r.bottom }, document.activeElement as HTMLElement);
    };
    const context = (e: MouseEvent) => {
      const t = e.target as Element, row = holdsItself(t, own) ? null : latest.current.find(t);
      if (!row) return;
      // A phone sends this for its own long-press: the hold has it already.
      if (latest.current.touched()) { e.preventDefault(); return; }
      // Words picked to be copied keep the browser's own menu.
      if (window.getSelection()?.toString()) return;
      e.preventDefault();
      if (e.button === 2 && (e.clientX || e.clientY)) latest.current.show(row, { x: e.clientX, y: e.clientY });
      else byKey(row);
    };
    // The menu key and Shift F10 ask for it on Windows by themselves; a Mac has neither.
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey)) return;
      const t = e.target as Element, row = holdsItself(t, own) ? null : latest.current.find(t);
      if (!row) return;
      e.preventDefault();
      byKey(row);
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('contextmenu', context);
    el.addEventListener('keydown', key);
    return () => { el.removeEventListener('touchstart', down); el.removeEventListener('contextmenu', context); el.removeEventListener('keydown', key); };
  }, [field, own, finger]);
}

/** The menu's first line: whose marks these are. */
const MenuTop = ({ name }: { name: string }) => <p className="flex min-w-0 items-center gap-1.5 px-2.5 pb-0.5 pt-1.5 text-xs text-muted"><span className="shrink-0 font-bold text-ink">My play</span><span className="truncate">{name}</span></p>;

/** The one listener for a Page's lists, and the menu it opens where the finger, the mouse or the keyboard is. */
function PageHold({ page, more }: { page: Page; more?: Block[] }) {
  const spot = useRef<HTMLSpanElement>(null), field = useRef<HTMLElement | null>(null), finger = useRef({ x: 0, y: 0 });
  const [menu, setMenu] = useState<Open | null>(null);
  const play = usePlay(), address = useAddress();
  useLayoutEffect(() => { field.current = spot.current?.closest<HTMLElement>('.page-field') ?? null; }, []);
  const hint = useHoldHint(field, page.id, menu !== null || address.has('e') || address.has('peek'));
  const show = (row: HTMLElement, at: { x: number; y: number }, from?: HTMLElement) => {
    const key = row.dataset.entry;
    if (!key) return;
    hint.done();
    setMenu({ key, ...at, from });
  };
  const { touched } = useHold(field, (row) => show(row, finger.current), NOT_ROW, { within: heldRow, pressMs: PRESS_MS });
  useMenuKeys(field, NOT_ROW, heldRow, show, touched, finger);
  const close = useCallback(() => setMenu((was) => { if (was?.from) setTimeout(() => was.from!.focus({ preventScroll: true })); return null; }), []);
  const find = useCallback((key?: string) => {
    const [b, e] = key?.split('.') ?? [], block = page.blocks.find((x) => x.id === b) ?? more?.find((x) => x.id === b), entry = block?.entries.find((x) => x.id === e);
    return block && entry ? { block, entry } : null;
  }, [page, more]);
  const at = find(menu?.key), hinted = find(hint.peek?.key), says = hinted && play?.of(hinted.block, hinted.entry);
  return (
    <>
      <span ref={spot} hidden />
      {at && (
        <Popover anchor={spot} at={menu!} open onClose={close} label={`My play: ${at.entry.name}`}>
          <div data-play-menu className="grid min-w-48 max-w-72 gap-0.5 text-sm">
            <MenuTop name={at.entry.name} />
            <PlayRows block={at.block} entry={at.entry} onDone={close} />
          </div>
        </Popover>
      )}
      {hint.peek && says && <Peeking at={hint.peek} words={holdWords(says)} />}
    </>
  );
}

/** An entry as a linked piece knows it: "block.entry", and the mark "I have it" sets on it, where it has one. */
export interface PieceOf { at?: string; hold?: string }
const plansFrom = (places: PartyPlace[], at = '') => places.filter((p) => p.uses.includes(at.split('.')[0]));
/** Whether holding a linked piece would offer anything, as holding the entry's own row does: it can be had, or a Planner picks from its Block. */
export const pieceHolds = (play: Play | null, of: PieceOf | undefined) => Boolean(of && (of.hold || (play && plansFrom(play.places, of.at).length)));
/** What a linked piece carries so it can be held where it stands, on another entry's tile or card. Nothing when `can` is false. */
export const pieceHold = (can: boolean, { at = '', hold = '' }: PieceOf, name: string): Record<string, string> => (can ? { 'data-holds': '', 'data-hold-piece': at, 'data-hold-key': hold, 'data-hold-name': name } : {});
const PIECE_OWN = 'input, textarea, select';
const heldPiece = (t: Element) => t.closest<HTMLElement>('[data-hold-piece]');

/**
 * Around linked pieces that can be held (a recipe's tiles, its card): one listener for all of them. A piece is another Block's entry, so
 * "I have it" is there at once and the rest of what its own hold offers follows as the entry arrives; a tap still opens its card.
 */
export function PieceHold(p: { children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const play = usePlay();
  // A preview in the Workshop: nothing can be marked.
  return play ? <Held play={play} {...p} /> : <div {...p} />;
}
function Held({ play, children, ...rest }: { play: Play; children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const box = useRef<HTMLDivElement>(null), spot = useRef<HTMLSpanElement>(null), finger = useRef({ x: 0, y: 0 }), peek = usePeek();
  const [menu, setMenu] = useState<Piecing | null>(null);
  const { done } = useHint(PLAY_HINT.name, null, PLAY_HINT);
  const show = (row: HTMLElement, at: { x: number; y: number }, from?: HTMLElement) => {
    const { holdPiece = '', holdKey, holdName = '' } = row.dataset, next: Piecing = { key: holdPiece, hold: holdKey || undefined, name: holdName, ...at, from };
    done();
    setMenu(next);
    const href = row.getAttribute('href');
    // Usually here already: a finger or a mouse on it has asked for it (EntryLink, Recipes).
    void (href && peek ? peek.find(href) : Promise.resolve(null)).then((found) => setMenu((now) => (now === next ? { ...now, found } : now)));
  };
  const { touched } = useHold(box, (row) => show(row, finger.current), PIECE_OWN, { within: heldPiece, pressMs: PRESS_MS });
  useMenuKeys(box, PIECE_OWN, heldPiece, show, touched, finger);
  const close = useCallback(() => setMenu((was) => { if (was?.from) setTimeout(() => was.from!.focus({ preventScroll: true })); return null; }), []);
  return (
    <div ref={box} {...rest}>
      {children}
      <span ref={spot} hidden />
      {menu && (
        <Popover anchor={spot} at={menu} open onClose={close} label={`My play: ${menu.name}`}>
          <div data-play-menu className="grid min-w-48 max-w-72 gap-0.5 text-sm">
            <MenuTop name={menu.name} />
            <PieceRows play={play} menu={menu} onDone={close} />
          </div>
        </Popover>
      )}
    </div>
  );
}
/** `found`: the entry, once it's here; null when it couldn't be fetched. */
type Piecing = Open & { name: string; hold?: string; found?: { block: Block; entry: Entry } | null };
function PieceRows({ play, menu: { key, hold, found }, onDone }: { play: Play; menu: Piecing; onDone: () => void }) {
  const plans = plansFrom(play.places, key), joins = plans.filter((p) => p.roster === key.split('.')[0]).length;
  return (
    <>
      {hold && <Row kind="have" on={play.ticks.has(hold)} onFlip={() => { void play.toggle(hold); if (!joins) onDone(); }}>I have it</Row>}
      {found ? <PlayRows block={found.block} entry={found.entry} onDone={onDone} rest />
        // On its way: as tall as what comes, so nothing moves under a finger.
        : found === undefined ? plans.length > 0 && Array.from({ length: joins + 1 }, (_, i) => <span key={i} aria-hidden="true" className="shimmer h-9 rounded-xl pointer-coarse:h-11" />)
        : !hold && <p role="status" className="px-2.5 pb-1.5 text-muted">Couldn’t load that. Tap it to open its card.</p>}
    </>
  );
}

// ------------------------------------------------------------------ The hint

/** A finger's gesture, so its hint is a finger's too; a mouse has the right-click everyone knows. */
const useFinger = () => useSyncExternalStore(() => () => {}, () => matchMedia('(hover: none)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches, () => false);

interface Peek { key: string; style: React.CSSProperties }
/** Once the player pauses on a list: the first icon in view that can be held presses itself in, and says what for. Not under an open card (`busy`), which has its own. */
function useHoldHint(field: RefObject<HTMLElement | null>, pageId: string, busy: boolean) {
  const touch = useFinger();
  const { showing, done } = useHint(PLAY_HINT.name, touch && !busy ? pageId : null, PLAY_HINT);
  const [peek, setPeek] = useState<Peek | null>(null);
  useEffect(() => {
    if (!showing) return;
    const over = document.querySelector('[role="dialog"][aria-modal="true"]');
    const row = over ? undefined : [...(field.current?.querySelectorAll<HTMLElement>('[data-holds]') ?? [])].find((r) => {
      const b = r.getBoundingClientRect();
      return b.height > 0 && b.top > 140 && b.bottom < window.innerHeight - 200;
    });
    const icon = row?.querySelector('[data-cut]')?.getBoundingClientRect();
    if (!row || !icon) return;
    row.dataset.pressing = '';
    // At the end of its row, level with the icon; under the icon of a tile, which has no room beside it.
    const r = row.getBoundingClientRect(), wide = r.width > 280;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- where the icon is, known only once it's time
    setPeek({ key: row.dataset.entry ?? '', style: wide ? { right: window.innerWidth - r.right + 8, top: icon.top + icon.height / 2 - 20 } : { left: Math.max(8, Math.min(icon.left, window.innerWidth - 232)), top: icon.bottom } });
    return () => { delete row.dataset.pressing; setPeek(null); };
  }, [showing, field]);
  return { peek, done };
}
/** What a hold is for, in words beside the icon for a moment: nothing to press. */
const PEEK = 'play-peek pointer-events-none flex h-10 w-max items-center whitespace-nowrap rounded-2xl bg-card px-3.5 text-sm font-bold text-ink shadow-soft ring-1 ring-line';
const Peeking = ({ at, words }: { at: Peek; words: string }) => <div data-play-peek aria-hidden="true" className={PEEK + ' fixed z-(--z-sticky)'} style={at.style}>{words}</div>;

/** The same on a card (Build 85): its picture presses itself in once the player has looked at the card for a moment. `turn`: the entry, or null when there's nothing to say. */
function useCardHint(icon: RefObject<HTMLElement | null>, turn: string | null) {
  const touch = useFinger(), [seen, setSeen] = useState(false), on = touch && turn !== null;
  // Only while it's all in view, so it's never counted as shown where it wasn't.
  useEffect(() => {
    const el = icon.current;
    if (!on || !el) return;
    const io = new IntersectionObserver((now) => setSeen(now.at(-1)!.isIntersecting), { threshold: 1 });
    io.observe(el);
    return () => io.disconnect();
  }, [icon, on]);
  return useHint(CARD_HINT.name, on && seen ? turn : null, CARD_HINT).showing;
}

// ------------------------------------------------------------------ The marks

/** Beside an entry's name in a list. */
export function PlayMarks({ marks: m, size = 16 }: { marks: Marks | null | undefined; size?: number }) {
  if (!m || !marked(m)) return null;
  const names = withNames(m);
  return (
    <span data-marks className="inline-flex shrink-0 items-center gap-1 self-center">
      {m.have && <MarkPiece kind="have" size={size} label="You have it" />}
      {(m.party.length > 0 || names.length > 0) && <MarkPiece kind="party" size={size} label={m.party.length ? 'In your party' : `With ${names.join(', ')}`} />}
    </span>
  );
}
/** On the corner of an entry's icon, where there's no name beside it. */
export function IconMarks({ marks, size = 18, className = '' }: { marks: Marks | null | undefined; size?: number; className?: string }) {
  return marks && marked(marks) ? <span className={'pointer-events-none absolute ' + className}><PlayMarks marks={marks} size={size} /></span> : null;
}

/**
 * The picture or piece on an entry's card. Where the entry can be marked it's a button: a hold anywhere on the card opens the card's menu,
 * and so does a tap here, which is also the way in for a keyboard.
 */
export function CardIcon({ block, entry, live, children }: { block: PlayBlock; entry: { name: string }; /** In the app, not a preview. */ live: boolean; children: (cut: ReturnType<typeof cutOf>) => React.ReactNode }) {
  const play = usePlay(), m = live && play && 'id' in entry ? play.of(block, entry as Entry) : null;
  const btn = useRef<HTMLButtonElement>(null), [own, setOwn] = useState<{ x: number; y: number } | null>(null), close = useCallback(() => setOwn(null), [setOwn]);
  const pressing = useCardHint(btn, m && holds(m) && !marked(m) && !own ? `${block.id}.${(entry as Entry).id}` : null);
  if (!m) return <>{children(undefined)}</>;
  // Nothing to open where it's only marked from elsewhere (an item planned for someone).
  const does = holds(m);
  const inside = <>{children(cutOf(m))}<IconMarks marks={m} size={26} className="right-0 top-[9%]" /></>;
  if (!does) return <span className="relative inline-block">{inside}</span>;
  return (<>
    <button ref={btn} type="button" {...{ 'data-hold-too': '' }} data-card-icon data-pressing={pressing ? '' : undefined} aria-haspopup="dialog" aria-label={`My play: ${entry.name}`} className="relative inline-block rounded-2xl"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect(), at = { x: r.left + 12, y: r.bottom };
        // The card's own menu takes it. One with no chat (nothing in the database behind it) has none, so it opens here.
        if (e.currentTarget.dispatchEvent(new CustomEvent(CARD_MENU, { bubbles: true, cancelable: true, detail: at }))) { void hintDone(PLAY_HINT.name); setOwn(at); }
      }}>
      {inside}
      {pressing && <span data-play-peek aria-hidden="true" data-capture-hide className={PEEK + ' absolute left-full top-1/2 z-10 -mt-5 ml-3'}>{holdWords(m)}</span>}
    </button>
    {own && (
      <Popover anchor={btn} at={own} open onClose={close} label={`My play: ${entry.name}`}>
        <div className="grid min-w-48 max-w-72 text-sm"><PlayRows block={block as Block} entry={entry as Entry} onDone={close} /></div>
      </Popover>
    )}
  </>);
}

/** Under the name on a card: what it's marked as, in one quiet line, with Undo for a moment after a change. */
export function PlayLine({ block, entry }: { block: PlayBlock; entry: Pick<Entry, 'id' | 'name' | 'routes' | 'header'> }) {
  const play = usePlay(), now = useChange();
  const m = play?.of(block, entry), key = `${block.id}.${entry.id}`;
  const mine = now && now.gameId === play?.gameId && now.key === key ? now : null;
  const words = m ? markWords(m) : [];
  if (!play || (!words.length && !mine)) return null;
  // On the Party Page itself, or for someone in no party, there's nowhere else to go.
  const there = play.index?.href !== `/g/${play.gameId}/${play.page}`;
  const href = play.index && there && (m?.party.length ? `${play.index.href}#member-${entry.id}` : play.index.href);
  return (
    <p data-play-line role="status" className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
      {mine?.words && <span>{mine.words}</span>}
      {words.map((w, i) => (
        <span key={w.text}>
          {(i > 0 || mine?.words) && <span aria-hidden="true">· </span>}
          {w.party && href ? <Link href={href} className="underline decoration-line underline-offset-2 hover:text-ink">{w.text}</Link> : w.text}
        </span>
      ))}
      {mine?.undo && <button type="button" data-capture-hide onClick={mine.undo} className="tap relative px-1 font-bold text-ink underline underline-offset-2">Undo</button>}
    </p>
  );
}
