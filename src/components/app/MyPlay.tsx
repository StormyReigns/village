'use client';

import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import Link from 'next/link';
import { Bell, Check, ChevronDown, ChevronRight, ClipboardList } from 'lucide-react';
import type { Block, Entry, Page, Route } from '@/data/pages';
import { Popover } from '@/app/g/[game]/workshop/chat/Popover';
import { holdsItself, useHold } from '@/components/chat/useHold';
import { Piece } from '@/components/Piece';
import { useHint } from '@/components/useHint';
import { useVillager } from '@/components/useVillager';
import { gemCss } from '@/lib/gem-cut';
import { haveKey, holds, marked, markWords, partyMarks, remindKey, runsFor, runsSeen, some, withNames, type Marks, type PartyPlace, type Run } from '@/lib/my-play';
import type { PartyIndex } from '@/lib/planner';
import { gearOf, goWith, withWhom, type Named } from '@/lib/together';
import type { RouteOption } from './EntryPanel';
import { useTicks } from './entries';
import { catchUp, onPartyIndex, partyIndex, setMember } from './party-store';
import { useLinks } from './play-store';
import { putTogether, takeApart, type Half } from './put-together';

// My play (docs/blocks/my-play.md, Builds 73 and 78a): hold an entry anywhere in the app and say "I have it", put it in your party, use it
// with another entry, or ask to be reminded of it. The entry's
// icon is cut like a gem where there's something to hold (`cut` on Piece and EntryPiece), and wears a small mark once it's marked. One
// listener for a whole Page: a list of 394 has none of its own. On a card the same rows sit on top of the card's own hold menu (Talk.tsx).

/** The hint: an icon presses itself in and the menu peeks, after this long without a touch (ms), twice ever, never again after a hold. */
export const PLAY_HINT = { name: 'my-play', afterMs: 2500, max: 2, polite: true } as const;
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
 * for. On the Party Page itself the party is changed in the Planner, so the marks there say only what you have.
 */
export function MyPlayProvider({ gameId, page, places = NONE, route, routes, noun = 'Route', children }: {
  gameId: string; page?: Page; places?: PartyPlace[]; route: Route | 'all'; routes: RouteOption[]; noun?: string; children: React.ReactNode;
}) {
  const [ticks, toggle] = useTicks(gameId), links = useLinks(gameId);
  const [using, setUsing] = useState<{ block: PlayBlock; entry: Entry } | null>(null);
  const use = useCallback((block: PlayBlock, entry: Entry) => setUsing({ block, entry }), []);
  const saved = usePartyIndex(gameId), me = useVillager()?.id;
  const away = useMemo(() => places.filter((p) => p.page !== page?.id), [places, page?.id]);
  const index = saved && page?.id && saved.href === `/g/${gameId}/${page.id}` ? null : saved;
  // Worked out once for the whole Page, so a list of 394 only looks its rows up.
  const ties = useMemo(() => ({ links: withWhom(links.values(), route), gear: gearOf(index, runsSeen(route, routes).map(([run]) => run)) }), [links, index, route, routes]);
  const play = useMemo<Play>(() => ({
    gameId, places: away, route, routes, noun, me, toggle, ticks, index, use,
    of: (block, e) => {
      const id = `${block.id}.${e.id}`, key = haveKey(block, e.id), joins = away.some((p) => p.roster === block.id && runsFor(p, e, route, routes).length > 0);
      const at = partyMarks(index, id, route, routes);
      const linked = ties.links.get(id) ?? NO_TIES, gear = (at.party.length && ties.gear.get(e.name)) || NO_TIES;
      const tied = gear.length ? [...gear, ...linked.filter((l) => !gear.some((g) => g.key === l.key))] : linked;
      // One that's with something can always be taken apart, though its Planner may be gone.
      const uses = !e.header && (tied.length > 0 || goWith(away, block.id).length > 0), remind = ticks.has(remindKey(block.id, e.id));
      return key || joins || uses || remind || at.party.length ? { have: key ? ticks.has(key) : undefined, joins, ...at, uses, ties: tied, remind } : null;
    },
  }), [gameId, away, route, routes, noun, me, toggle, index, ticks, ties, use]);
  return (
    <PlayContext.Provider value={play}>
      <style href="gem-cut" precedence="default">{gemCss}</style>
      {children}
      {page && page.blocks.length > 0 && <PageHold page={page} />}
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
  const remind = (on: boolean) => {
    const k = remindKey(block.id, entry.id);
    flip(k);
    say({ gameId, key, words: on ? '' : 'No longer a reminder', undo: () => { say(null); flip(k); } });
  };
  const party = (place: PartyPlace, run: Run, on: boolean) => {
    const go = (now: boolean) => setMember({ gameId, place, run: run.key, block, entry, on: now, me }).then((failed) => { if (failed) say({ gameId, key, words: failed }); });
    void go(on);
    say({ gameId, key, words: on ? '' : 'Out of your party', undo: () => { say(null); void go(!on); } });
  };
  return { have, party, remind };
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

type Kind = 'have' | 'party' | 'remind';
const MARK = { have: [Check, 'var(--leaf)'], party: [ClipboardList, 'var(--slate)'], remind: [Bell, 'var(--plum)'] } as const;
/** The marks, small and solid: green for having it, the Planner's slate for the party and what it's with, a plum bell for a reminder. */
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
export function PlayRows({ block, entry, onDone }: { block: Block; entry: Entry; onDone: () => void }) {
  const play = usePlay(), m = play?.of(block, entry);
  if (!play || !m || !holds(m)) return null;
  return <Rows play={play} m={m} block={block} entry={entry} onDone={onDone} />;
}
function Rows({ play, m, block, entry, onDone }: { play: Play; m: Marks; block: Block; entry: Entry; onDone: () => void }) {
  const { gameId, me, index } = play;
  const { have, party, remind } = useMarking(play, block, entry);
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
      {m.have !== undefined && <Row kind="have" on={m.have} onFlip={() => { have(!m.have); if (only) onDone(); }}>I have it</Row>}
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
      {!entry.header && <Row kind="remind" on={m.remind} onFlip={() => { remind(!m.remind); if (only) onDone(); }}>Remind me</Row>}
    </div>
  );
}

/** What isn't an entry's hold: a box to tick, something to type in, a link of its own (the phone's own menu; an entry's row is a link that's held like any row: EntryAnchor.tsx), a card with its own menu. */
const NOT_ROW = 'input, textarea, select, label, a[href], [role="checkbox"], [data-check-row], [data-own-menu]';
const heldRow = (t: Element) => t.closest<HTMLElement>('[data-holds]');
interface Open { key: string; x: number; y: number; from?: HTMLElement }

/** The one listener for a Page's lists, and the menu it opens where the finger, the mouse or the keyboard is. */
function PageHold({ page }: { page: Page }) {
  const spot = useRef<HTMLSpanElement>(null), field = useRef<HTMLElement | null>(null), finger = useRef({ x: 0, y: 0 });
  const [menu, setMenu] = useState<Open | null>(null);
  useLayoutEffect(() => { field.current = spot.current?.closest<HTMLElement>('.page-field') ?? null; }, []);
  const hint = useHoldHint(field, page.id, menu !== null);
  const show = (row: HTMLElement, at: { x: number; y: number }, from?: HTMLElement) => {
    const key = row.dataset.entry;
    if (!key) return;
    hint.done();
    setMenu({ key, ...at, from });
  };
  const { touched } = useHold(field, (row) => show(row, finger.current), NOT_ROW, { within: heldRow, pressMs: PRESS_MS });
  const latest = useRef({ show, touched });
  useEffect(() => { latest.current = { show, touched }; });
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
      const t = e.target as Element, row = holdsItself(t, NOT_ROW) ? null : heldRow(t);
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
      const t = e.target as Element, row = holdsItself(t, NOT_ROW) ? null : heldRow(t);
      if (!row) return;
      e.preventDefault();
      byKey(row);
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('contextmenu', context);
    el.addEventListener('keydown', key);
    return () => { el.removeEventListener('touchstart', down); el.removeEventListener('contextmenu', context); el.removeEventListener('keydown', key); };
  }, []);
  const close = useCallback(() => setMenu((was) => { if (was?.from) setTimeout(() => was.from!.focus({ preventScroll: true })); return null; }), []);
  const at = useMemo(() => {
    const [b, e] = menu?.key.split('.') ?? [], block = page.blocks.find((x) => x.id === b), entry = block?.entries.find((x) => x.id === e);
    return block && entry ? { block, entry } : null;
  }, [menu?.key, page]);
  return (
    <>
      <span ref={spot} hidden />
      {at && (
        <Popover anchor={spot} at={menu!} open onClose={close} label={`My play: ${at.entry.name}`}>
          <div data-play-menu className="grid min-w-48 max-w-72 gap-0.5 text-sm">
            <p className="flex min-w-0 items-center gap-1.5 px-2.5 pb-0.5 pt-1.5 text-xs text-muted"><span className="shrink-0 font-bold text-ink">My play</span><span className="truncate">{at.entry.name}</span></p>
            <PlayRows block={at.block} entry={at.entry} onDone={close} />
          </div>
        </Popover>
      )}
      {hint.peek && <Peeking at={hint.peek} />}
    </>
  );
}

// ------------------------------------------------------------------ The hint

/** Once the player pauses on a list: the first icon in view that can be held presses itself in, and the menu peeks out from it. */
function useHoldHint(field: RefObject<HTMLElement | null>, pageId: string, busy: boolean) {
  // A finger's gesture; a mouse has the right-click everyone knows.
  const touch = useSyncExternalStore(() => () => {}, () => matchMedia('(hover: none)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches, () => false);
  const { showing, done } = useHint(PLAY_HINT.name, touch && !busy ? pageId : null, PLAY_HINT);
  const [peek, setPeek] = useState<{ x: number; y: number } | null>(null);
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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- where the icon is, known only once it's time
    setPeek({ x: icon.left + icon.width / 2, y: icon.bottom });
    return () => { delete row.dataset.pressing; setPeek(null); };
  }, [showing, field]);
  return { peek, done };
}
/** The top of the menu, showing for a moment: a picture of it, nothing to press. */
function Peeking({ at }: { at: { x: number; y: number } }) {
  return (
    <div data-play-peek aria-hidden="true" className="play-peek pointer-events-none fixed z-(--z-sticky) flex items-center gap-2.5 rounded-2xl bg-card py-2 pl-3 pr-4 text-sm font-bold shadow-soft ring-1 ring-line" style={{ left: at.x, top: at.y }}>
      <MarkPiece kind="have" size={24} on={false} /> I have it
    </div>
  );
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
      {m.remind && <MarkPiece kind="remind" size={size} label="You asked to be reminded" />}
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
  if (!m) return <>{children(undefined)}</>;
  // Nothing to open where it's only marked from elsewhere (an item planned for someone).
  const does = holds(m);
  const inside = <>{children(cutOf(m))}<IconMarks marks={m} size={26} className="right-0 top-[9%]" /></>;
  if (!does) return <span className="relative inline-block">{inside}</span>;
  return (<>
    <button ref={btn} type="button" {...{ 'data-hold-too': '' }} data-card-icon aria-haspopup="dialog" aria-label={`My play: ${entry.name}`} className="relative inline-block rounded-2xl"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect(), at = { x: r.left + 12, y: r.bottom };
        // The card's own menu takes it. One with no chat (nothing in the database behind it) has none, so it opens here.
        if (e.currentTarget.dispatchEvent(new CustomEvent(CARD_MENU, { bubbles: true, cancelable: true, detail: at }))) setOwn(at);
      }}>
      {inside}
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
  const href = play.index && (m?.party.length ? `${play.index.href}?e=${key}` : play.index.href);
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
