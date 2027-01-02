'use client';

import type { Roster } from '@/lib/planner';
import type { SheetBlock, SheetsHome } from '@/lib/player-sheets';
import { builtByCount } from '@/lib/live-credit';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, Clock, Eye, EyeOff, Signpost, Users } from 'lucide-react';
import type { Block, Page, Route, Tint } from '@/data/pages';
import { SoonLink } from '@/components/SoonLink';
import { BlockIcon } from '@/components/Icon';
import { GLITCH, Piece } from '@/components/Piece';
import { wordColor } from '@/lib/skins';
import { Tip } from '@/components/Tip';
import { ScrollRow } from '@/components/ScrollRow';
import { usePlayerPrefs } from '@/components/usePlayerPrefs';
import { usePhone } from '@/components/usePhone';
import { useHold } from '@/components/chat/useHold';
import { KeptChip, KeptPin, KeptPinsProvider, KeptStrip, RouteKeptProvider, useKeptGone } from '@/components/Kept';
import { routeFilter, routeNoun } from '@/lib/kept';
import { BlockView, type BlockContext } from './Blocks';
import { TextLinksProvider } from './TextLinks';
import { useGameNames } from './entry-names';
import { KinProvider } from '@/components/classes/kin';
import type { Kin } from '@/lib/class-fit';
import type { BlockLinks } from '@/lib/entry-links';
import { LinksProvider } from './EntryLinks';
import { EntryLink, PeekProvider } from './Peek';
import { ComingUpPlace, NewHere, NextForYou, RouteLine } from './HomeNext';
import { landOn, landOnHash } from '@/lib/land';
import { useStored } from '@/components/useStored';
import { useAddress } from '@/components/useAddress';
import { BEEN_HERE, homeScript, type ComesUp } from '@/lib/first-draw';
import { HelpBuild, Welcome } from './HomeHooks';
import { JustBuilt } from './JustBuilt';
import { GLOSSARY, IN_GAME_DATES } from '@/data/glossary';
import type { Mention } from '@/data/pages/links';
import type { RouteOption } from './EntryPanel';
import { OpenFirst, colorFor, onRoute, useRecent, useTicks } from './entries';
import { EntryHrefs } from './EntryAnchor';
import { EarlyHands } from './EarlyHands';
import { PageSearch } from './PageSearch';
import { MyPlayProvider } from './MyPlay';
import type { PartyPlace } from '@/lib/my-play';
import type { GameOutline } from '@/lib/whole-game';
import { useWholeGame } from '@/components/useWholeGame';
import { entriesOf } from '@/lib/fields';
import { TINT } from './tint';
import { AllQuestions, QuestionBar, type QPage } from '@/components/questions/Questions';
import { CommunitiesCard } from '@/components/communities/Communities';
import { LaunchCard } from './LaunchCard';
import { MadeBy } from './MadeBy';
import { FixSeed } from '@/components/fix/seed';
import { useWaitingPage } from './waiting';
import { ShowNotes } from './ShowNotes';
import { useShowsPage } from './shows';
import { glide } from '@/lib/motion';

/**
 * A game counts as still being built (its front page says so, with what needs help) until it has this
 * many entries and this share of them filled in. Fortune's Weave, at 559 and 44% (2026-11-21), is built.
 */
const BUILT_COUNT = 100;
const BUILT_SHARE = 0.3;

export interface AppGame {
  id: string;
  shortTitle: string;
  title: string;
  routes: RouteOption[];
  /** "Which Flame Lord are you playing?" */
  routeQuestion?: string;
  /** When in the game players choose: "You choose in Chapter 8" (set by builders in the game's settings). */
  routeWhen?: string;
  /** Started by a Builder and not launched for players yet (docs/games.md). */
  building?: boolean;
  /** Who made the game itself (src/lib/made-by.ts). */
  madeBy?: string;
  /** Who started it (they can't vote to launch their own game). */
  createdBy?: string;
}


/**
 * Pick your route on a Page: one small chip that opens the phone's own picker. Remembered on this device, so once one is
 * picked it's the chip every remembered filter shows ("Flame Lord: Cai ×"): its words change the route, the × shows All.
 */
function RouteMenu({ game, route, onPick }: { game: AppGame; route: Route | 'all'; onPick: (r: Route | 'all') => void }) {
  const noun = routeNoun(game.routeQuestion);
  const picker = (
    <select value={route} onChange={(e) => onPick(e.target.value as Route | 'all')} aria-label={game.routeQuestion ?? 'Route'}
      className="absolute inset-0 w-full cursor-pointer opacity-0">
      <option value="all">All</option>
      {game.routes.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
    </select>
  );
  const kept = routeFilter(route, game.routes, noun, () => onPick('all'));
  if (kept) return <KeptChip label={kept.label} short={kept.short} onClear={kept.clear} picker={picker} />;
  return (
    <Tip text={`Pick your ${noun.replace(/^Route$/, 'route')} to see only what fits your playthrough`}>
      <span className="relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-card px-2.5 text-sm font-bold ring-1 ring-line focus-within:ring-2 sm:px-3 focus-within:ring-sky hover:ring-ink">
        <Signpost size={14} className="max-sm:hidden" aria-hidden="true" />
        <span className="whitespace-nowrap">{noun}: All</span>
        <ChevronDown size={14} aria-hidden="true" />
        {picker}
      </span>
    </Tip>
  );
}

/** A phone's hold is the tab's own there, link or not; on a computer the Block's name has it (Talk.tsx). */
const NOTHING = ':not(*)', EVERYTHING = '*';

/** How narrow a name may get in a phone's row: two lines, never three. The longer line of its evenest split, in ems. */
function twoLines(name: string) {
  const words = name.split(' ');
  return Math.min(...words.map((_, i) => Math.max(words.slice(0, i).join(' ').length, words.slice(i).join(' ').length))) * 0.58;
}

/**
 * One Block's name in the row. On a phone it's the Block's heading too (Build 71), so holding it opens the menu that holding
 * the heading did: the Block's Talk is asked for it, the way a right-click on the heading asks.
 */
function BlockTab({ block, on, n, numbers, solid, phone, onGo }: { block: Block; on: boolean; n: number | null; /** Whether a phone shows it. */ numbers: boolean; solid: string; phone: boolean; onGo: () => void }) {
  const tab = useRef<HTMLAnchorElement>(null);
  const menu = useCallback(() => {
    const el = tab.current, head = el?.closest('.page-field')?.querySelector(`#${CSS.escape(block.id)} [data-block-head]`);
    if (!el || !head) return;
    const at = el.getBoundingClientRect();
    head.dispatchEvent(new MouseEvent('contextmenu', { clientX: at.left + Math.min(at.width / 2, 60), clientY: at.bottom, cancelable: true }));
  }, [block.id]);
  const { touched } = useHold(tab, menu, phone ? NOTHING : EVERYTHING);
  return (
    <a ref={tab} href={`#${block.id}`} data-chip={block.id} aria-current={on ? 'true' : undefined} draggable={phone ? false : undefined}
      onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) onGo(); }}
      // A phone sends this for its own long-press: the hold has it already.
      onContextMenu={phone ? (e) => { e.preventDefault(); if (!touched()) menu(); } : undefined}
      style={{ '--two-lines': `${twoLines(n === null || !numbers ? block.title : `${block.title}\u00a0${n}`)}em` } as React.CSSProperties}
      className={'block-tab inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm font-bold ring-1 transition-colors sm:shrink-0 ' + (on ? `${solid} text-white` : 'bg-card/80 ring-line hover:ring-ink')}>
      {/* Icons only on wider screens, so a phone fits more names. No count on a Tier list or Planner: it ranks or picks
          another Block's entries and holds none itself, so it always said 0 (the 2026-12-10 review). */}
      <span className="hidden sm:inline-flex"><BlockIcon name={block.icon} size={14} /></span><span><span data-tab-name>{block.title}</span>{n !== null && <span data-tab-count className={on ? 'opacity-80' : 'text-muted'}>&nbsp;{n}</span>}</span>
    </a>
  );
}

/**
 * A Page's Blocks, always in reach (Build 63): the row sticks just under the header while the Page scrolls, marks the Block being
 * read, and slides itself to keep that one in view. A tap jumps to the Block. Only on a Page with more than one Block. On a phone
 * they're the Blocks' headings (Build 71; Matt: "both critical and overlooked"): plain names, a line under the one in view, and
 * that Block's "…" and "+" at the row's end (each Block puts its own there: InBar in BlockHead.tsx). On a computer they're
 * chips. `children`: the route and spoilers (on a phone only the spoilers, on a Page with a route); a filter that's on and scrolled
 * away stands in their place there (KeptPin). `counts`: whether a phone has room for how many each holds.
 */
function BlockChips({ page, tint, count, counts, children }: { page: Page; tint: Tint; count: (b: Block) => number | null; counts: boolean; children?: React.ReactNode }) {
  const t = TINT[tint];
  const phone = usePhone();
  const bar = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(page.blocks[0]?.id);
  // The Block a tap on its name went to, and where the page came to rest: it's the one in view until the page moves on, even when the
  // page is too short to bring it all the way up (its tools are the ones in the row).
  const went = useRef<{ id: string; until: number; y: number } | null>(null);
  const ids = page.blocks.map((b) => b.id).join(' ');
  // A filter that's on and scrolled away has a place in the row, and the names give up their numbers for it.
  const gone = useKeptGone(at), numbers = counts && !gone.length;
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    let frame = 0, top = parseFloat(getComputedStyle(el).top) || 0;
    // Where a jump puts each Block: asked once, not on every frame of a scroll.
    let lands = new WeakMap<Element, number>();
    const landing = (s: Element) => {
      if (!lands.has(s)) lands.set(s, parseFloat(getComputedStyle(s).scrollMarginTop) || 0);
      return lands.get(s)!;
    };
    const read = () => {
      frame = 0;
      // Under an open sheet the page is held still, and only as tall as the screen: the Block in view is the one it was.
      if (document.documentElement.hasAttribute('data-scroll-locked')) return;
      const box = el.getBoundingClientRect();
      // Pinned: it gets a panel of its own behind it, so what scrolls under doesn't show through (the skin's own panel).
      const stuck = box.top <= top + 0.5 && window.scrollY > 0;
      if (stuck !== el.hasAttribute('data-stuck')) { el.toggleAttribute('data-stuck', stuck); el.classList.toggle('surface', stuck); }
      // The Block being read: the last one that has reached the place a jump puts it (on a phone, its own heading gone under the row).
      let now = '';
      // Its own Page's Blocks: Next may be keeping another screen, put away, with Blocks of the same names.
      const block = (id: string) => el.parentElement?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
      for (const id of ids.split(' ')) {
        const s = block(id);
        if (s && (!now || s.getBoundingClientRect().top <= landing(s) + 16)) now = id;
      }
      // At the very end of the Page a short last Block can't reach the row: it's the one in view all the same. Not on a Page that hasn't
      // moved: a short one is at its end from the start.
      if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) now = [...ids.split(' ')].reverse().find((id) => block(id)) ?? now;
      const to = went.current;
      if (to) {
        if (performance.now() < to.until) to.y = window.scrollY;
        if (Math.abs(window.scrollY - to.y) <= 4) now = to.id; else went.current = null;
      }
      if (now) setAt((was) => (was === now ? was : now));
    };
    // Read once a frame at most, and only while the page moves.
    const later = () => { if (!frame) frame = requestAnimationFrame(read); };
    const resized = () => { lands = new WeakMap(); top = parseFloat(getComputedStyle(el).top) || 0; later(); };
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', resized);
    later();
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', later); window.removeEventListener('resize', resized); };
  }, [ids]);
  // The filled chip stays in sight: the row moves itself sideways, never the page.
  useEffect(() => {
    const row = bar.current?.querySelector<HTMLElement>('.chip-strip'), chip = row?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!row || !chip) return;
    const r = row.getBoundingClientRect(), c = chip.getBoundingClientRect();
    if (c.left >= r.left - 1 && (c.right <= r.right - 8 || c.width > r.width - 8)) return;
    // A chip wider than the row shows from its start; any other sits in the middle.
    row.scrollTo({ left: row.scrollLeft + c.left - r.left - Math.max(2, (r.width - c.width) / 2), behavior: glide() });
  }, [at]);
  return (
    <div ref={bar} data-block-chips data-capture-hide className="block-chips sticky z-[calc(var(--z-sticky)-2)] -mx-4 mt-0.5 flex items-center gap-1.5 px-5 sm:-mx-5 sm:mt-2 sm:px-6"
      style={{ top: 'var(--header-h)', height: 'var(--tabs-h)' }}>
      <div className="min-w-0 flex-1">
        <ScrollRow as="nav" label="Blocks on this Page" progress={false} className={'block-tabs flex items-center gap-4 px-0.5 sm:gap-1.5 sm:py-1' + (numbers ? '' : ' block-tabs-short')}>
          {page.blocks.map((b) => (
            <BlockTab key={b.id} block={b} on={b.id === at} n={count(b)} numbers={numbers} solid={`${t.solid} ${t.ring}`} phone={phone === true} onGo={() => { went.current = { id: b.id, until: performance.now() + 900, y: window.scrollY }; setAt(b.id); landOn(b.id); }} />
          ))}
        </ScrollRow>
      </div>
      <KeptPin on={gone} />
      {children}
      {page.blocks.map((b) => <span key={b.id} data-tools-for={b.id} className={'shrink-0 items-center gap-1.5 sm:hidden ' + (b.id === at ? 'flex' : 'hidden')} />)}
    </div>
  );
}

/** The welcome note for someone come by a link. Under a card it waits till the card is closed (Build 85); a guide is read in the page. */
function Greet({ game, card }: { game: AppGame; card: boolean }) {
  const open = useAddress().has('e'), [opened, setOpened] = useState(false);
  if (open && !opened) setOpened(true);
  return card && (open || !opened) ? null : <Welcome game={game} />;
}

export function PageView({ game, page, openOnLoad, scrollTo, mentions, pages = [], questionsPage, kin, blockLinks, rosters, parties, sheetBlocks, sheetsHome }: {
  game: AppGame; page: Page; openOnLoad?: string; scrollTo?: string;
  mentions?: Record<string, Mention[]>;
  /** Units and classes: what this Page's cards know about the kin Block (src/lib/class-fit.ts). */
  kin?: Kin[];
  /** Links across Blocks: what this Page's links point at, and other sides from elsewhere (src/lib/entry-links.ts). */
  blockLinks?: BlockLinks;
  /** Every Page, for the Ask sheet's "Which Page is it about?" (src/components/questions). */
  pages?: QPage[];
  /** The Page that lists every open question (questionsPage in src/lib/questions.ts). */
  questionsPage?: string;
  /** Planner Blocks: the roster each picks from (plannerRosters in src/lib/planner.ts). */
  rosters?: Record<string, Roster>;
  /** The game's parties a unit can be put in from here (partyPlaces in src/lib/my-play.ts). */
  parties?: PartyPlace[];
  /** Planner Blocks: what a sheet can be made from (sheetBlocks in src/lib/player-sheets.ts). */
  sheetBlocks?: SheetBlock[];
  sheetsHome?: SheetsHome | null;
}) {
  const { names: links, settled: linksIn } = useGameNames(game.id, page);
  const textLinks = useMemo(() => ({ game: game.id, names: links, settled: linksIn, terms: GLOSSARY[game.id] ?? {}, gameDates: IN_GAME_DATES.has(game.id) }), [links, linksIn, game.id]);
  // Arriving from a share link: open that entry (or bring that Block into view), then show
  // the usual Page address so the panel's arrows, close and Back work as normal. "resume" is kept: back from signing
  // in, or Resume on unsent work, it reopens the fix sheet on that card (useFixSheet), and the proxy sends ?e= links
  // here with it (it used to be dropped, so the sheet never reopened).
  useEffect(() => {
    if (!openOnLoad && !scrollTo) return;
    const base = `/g/${game.id}/${page.id}`;
    // "resume" reopens a fix sheet; "ghost" reopens a waiting update after signing in to check it (Ghost.tsx); "peek" is
    // the card open on top of this one (Peek.tsx), so a reload or a shared address keeps it (dropped until 2026-12-26); "step" is the place in a walkthrough it opens at.
    const here = new URLSearchParams(window.location.search);
    const rest = new URLSearchParams([...here].filter(([k]) => k === 'resume' || k === 'ghost' || k === 'peek' || k === 'step'));
    if (openOnLoad) window.history.replaceState({}, '', `${base}?e=${openOnLoad}${rest.size ? `&${rest}` : ''}`);
    else {
      window.history.replaceState({}, '', `${base}${rest.size ? `?${rest}` : ''}#${scrollTo}`);
      return landOn(scrollTo!, { hold: 2000, wait: 3000 });
    }
  }, [openOnLoad, scrollTo, game.id, page.id]);
  const [prefs, setPrefs, ready] = usePlayerPrefs(game.id);
  // Waiting updates for every card on this Page, in one query once it shows (waiting.ts), with a Planner's roster.
  useWaitingPage(game.id, [...page.blocks.map((b) => b.id), ...Object.values(rosters ?? {}).map((r) => r.block.id)]);
  // And the updates you keep in your own view, read again so any that were decided leave it (shows.ts).
  useShowsPage(game.id);
  // A link straight to a Block ("#accessories"): the browser looks for it before the page has it, so it's followed here.
  useEffect(() => landOnHash(), [game.id, page.id]);
  // What the Planners here pick from: their units, classes and items are held on this Page too.
  const picks = useMemo(() => [...new Set(Object.values(rosters ?? {}).flatMap((r) => [r.block, ...(r.classes ? [r.classes.block] : []), ...Object.values(r.slots ?? {}).map((s) => s.block)]))], [rosters]);
  const byRoute = game.routes.length > 0 && page.blocks.some((b) => b.byRoute);
  const hasSpoilers = page.blocks.some((b) => b.entries.some((e) => e.spoiler));
  const t = TINT[page.tint];
  const kept = useMemo(() => routeFilter(prefs.route, game.routes, routeNoun(game.routeQuestion), () => setPrefs({ route: 'all' })), [prefs.route, game.routes, game.routeQuestion, setPrefs]);
  const ctx: BlockContext = {
    gameId: game.id,
    page,
    solo: page.blocks.length === 1,
    tabs: page.blocks.length > 1,
    pageTitle: page.title,
    tint: page.tint,
    route: byRoute ? prefs.route : 'all',
    routes: game.routes,
    kept: byRoute ? kept : null,
    spoilers: prefs.spoilers,
    onShowSpoilers: () => setPrefs({ spoilers: true }),
    mentions,
    rosters,
    sheetBlocks,
    sheetsHome: sheetsHome ?? undefined,
    onPickRoute: byRoute ? (r) => setPrefs({ route: r }) : undefined,
    routeNoun: routeNoun(game.routeQuestion),
    pages: pages.length ? pages : undefined,
  };

  const chips = page.blocks.length > 1;
  // The questions bar: beside the title on a computer, under the Blocks on a phone (the top of a phone is for the answer).
  const phone = usePhone();
  const qPages = pages.length ? pages : [{ id: page.id, title: page.title, short: page.short, tint: page.tint }];
  const questions = <QuestionBar gameId={game.id} page={page} pages={qPages} links={links} />;
  // The spoiler switch, its word always beside it (Build 63b).
  const eye = (className: string) => hasSpoilers && (
        <Tip text={prefs.spoilers ? 'Spoilers are showing. Tap to hide them again' : 'Spoilers are hidden. Tap to show story secrets'} className={'shrink-0 ' + className}>
          <button onClick={() => setPrefs({ spoilers: !prefs.spoilers })} aria-pressed={prefs.spoilers}
            aria-label={prefs.spoilers ? 'Spoilers shown' : 'Spoilers hidden'}
            className={'tap inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-bold ring-1 sm:gap-1.5 sm:px-3 sm:text-sm ' + (prefs.spoilers ? 'bg-signal text-ink ring-signal' : 'bg-card text-muted ring-line hover:text-ink hover:ring-ink')}>
            {prefs.spoilers ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}Spoilers
          </button>
        </Tip>
  );
  // The route and spoilers: at the end of the chips' row, or beside the search on a Page with one Block. On a phone the row of Blocks is
  // for their names (Build 71), so the route is beside the search on every Page, and the spoilers too where there's no route. With one,
  // they're in the row of Blocks, or in the header of the Page's only Block.
  const eyeInHead = !chips && byRoute;
  // Until this device's route is read, a quiet placeholder rather than a flash of "All".
  const waiting = (className: string) => <span className={'inline-block h-8 w-36 shrink-0 animate-pulse rounded-full bg-card ring-1 ring-line ' + className} aria-hidden="true" />;
  const pickRoute = <RouteMenu game={game} route={prefs.route} onPick={(r) => setPrefs({ route: r })} />;
  const settings = !chips && (byRoute || hasSpoilers) && (
    <span className="flex min-w-0 items-center gap-1.5">
      {byRoute && (ready ? pickRoute : waiting(''))}
      {eye(eyeInHead ? 'max-sm:hidden' : '')}
    </span>
  );
  if (eyeInHead) ctx.headTool = eye('sm:hidden');
  // With several Blocks the route has another place on a phone: one of the two is drawn, once the screen's size is known.
  const known = ready && phone !== null;
  const chipSettings = (byRoute || hasSpoilers) && (
    <span data-row-settings className={'flex min-w-0 items-center gap-1.5' + (byRoute && hasSpoilers ? '' : ' max-sm:hidden')}>
      {byRoute && (known ? !phone && pickRoute : waiting('max-sm:hidden'))}
      {eye('')}
    </span>
  );

  return (
    <KeptPinsProvider>
    {/* A Page is a field of its color; its Blocks sit on it as white panels (brand rules in CLAUDE.md). */}
    <div className={`page-field -mx-4 -mt-4 px-4 pb-6 pt-1.5 sm:mx-0 sm:mt-0 sm:rounded-3xl sm:p-5 ${t.soft}`} style={{ '--tint': `var(--${page.tint})`, '--tint-word': `var(--${page.tint}-word)`, ...(chips ? { '--chips-h': 'var(--tabs-h)' } : {}) } as React.CSSProperties}>
      <EarlyHands />
      {(openOnLoad || scrollTo) && <Greet game={game} card={Boolean(openOnLoad) && !page.blocks.some((b) => b.type === 'guide' && openOnLoad!.startsWith(`${b.id}.`))} />}
      {/* Kept small so a player reaches the entries fast (Build 63: on a phone the first entry starts in the top third). One search
          for the whole Page, then its Blocks as chips that stay under the header while the Page scrolls. On a phone the title row
          gives its place to them: the path just above names the Page, and a Page with one Block shows its title in that Block's
          header. On a computer the title row is as it was, the questions bar beside it. */}
      <header className="relative px-1">
        <div className="flex items-center gap-x-4 max-sm:contents">
          <div className="flex min-w-0 items-center gap-2.5 max-sm:contents">
            <span className="max-sm:hidden"><Piece size={44} color={`var(--${page.tint})`}><BlockIcon name={page.icon} size={15} strokeWidth={2.4} /></Piece></span>
            <h1 className="truncate font-display text-2xl leading-tight max-sm:sr-only">{page.title}</h1>
            <p className="sr-only">{page.blurb}</p>
          </div>
          {/* What players have asked about this Page, one at a time, and Ask (docs/blocks/questions.md). On a phone it's under the Blocks. */}
          <div className="min-w-0 flex-1 max-sm:hidden">{phone === false ? questions : <div className="h-10" aria-hidden="true" />}</div>
        </div>
        {/* On a phone the search takes the whole row while it's in use; what follows it in the row gives way (globals.css, `.find-row`), so it stays first. */}
        <div className="find-row flex items-center gap-1.5 sm:mt-2.5">
          <PageSearch className="min-w-38 flex-1" links={blockLinks} gameId={game.id} gameName={game.shortTitle} page={page} short={chips && !byRoute ? hasSpoilers && 'hint' : byRoute || hasSpoilers} askPages={qPages} route={ctx.route} routes={game.routes} noun={routeNoun(game.routeQuestion)} spoilers={prefs.spoilers} />
          {!chips && settings && <span className="flex min-w-0 shrink">{settings}</span>}
          {chips && (byRoute ? known ? phone && <span className="flex min-w-0 shrink">{pickRoute}</span> : waiting('sm:hidden') : eye('sm:hidden'))}
        </div>
      </header>
      {/* Not inside the header: it stays pinned for as long as the Page is on screen. */}
      {chips && <BlockChips page={page} tint={page.tint} counts={!(byRoute && hasSpoilers)} count={(b) => ((ready || !b.byRoute) && b.type !== 'tierlist' && b.type !== 'planner' ? entriesOf(b).filter((e) => onRoute(e, ctx.route) && (prefs.spoilers || !e.spoiler)).length : null)}>{chipSettings}</BlockChips>}
      {!chips && <KeptStrip />}

      <EntryHrefs gameId={game.id} page={page}><OpenFirst.Provider value={openOnLoad ?? null}><TextLinksProvider value={textLinks}><KinProvider kin={kin}><LinksProvider links={blockLinks}><FixSeed.Provider value={page}>
      <RouteKeptProvider value={kept}><MyPlayProvider gameId={game.id} page={page} more={picks} places={parties} route={ready ? prefs.route : 'all'} routes={game.routes} noun={routeNoun(game.routeQuestion)}><PeekProvider gameId={game.id} page={page} route={ctx.route} routes={game.routes} spoilers={prefs.spoilers}>
        <ShowNotes gameId={game.id} />
        <div className={(chips ? 'mt-0.5' : 'mt-1.5') + ' grid gap-3 sm:mt-3 sm:gap-4'}>
          {/* A Block that differs by route waits for the saved route, so it never shows All's view first. */}
          {/* Its last Block was deleted (docs/workshop.md, "Deleting a Block"). */}
          {!page.blocks.length && (
            <p className="app-block rounded-2xl p-6 text-center text-sm text-muted">
              Nothing is on this Page right now. <a href={`/g/${game.id}/workshop?page=${page.id}`} className="font-bold underline underline-offset-2">Suggest something for it</a>
            </p>
          )}
          {page.blocks.map((b) => byRoute && b.byRoute && !ready
            ? <div key={b.id} role="status" aria-label="Loading" className="h-72 animate-pulse rounded-2xl bg-card ring-1 ring-line" />
            : <BlockView key={b.id} block={b} ctx={ctx} />)}
          {questionsPage === page.id && <AllQuestions gameId={game.id} pages={pages} allPages={[page]} />}
          {phone && <div className="min-w-0 px-1 sm:hidden">{questions}</div>}
        </div>
      </PeekProvider></MyPlayProvider></RouteKeptProvider>
      </FixSeed.Provider></LinksProvider></KinProvider></TextLinksProvider></OpenFirst.Provider></EntryHrefs>
    </div>
    </KeptPinsProvider>
  );
}

/** The home isn't a Page, but its search and recent chips open cards the way Pages do: a stand-in for the pop-up. */
function homePage(game: AppGame): Page {
  return { id: '', title: game.shortTitle, short: game.shortTitle, icon: 'home', tint: 'sky', blurb: '', blocks: [] };
}

/**
 * The app's front page, built around looking something up (docs/app-design.md, slice 1): one big search,
 * what you opened lately, your route, the next thing to do, then every Page as a small tile.
 */
export function AppHome({ game, whole: sent, parties, filled, hint, next, builders = 0 }: {
  game: AppGame;
  /** Its Pages; their entries come a moment later (src/lib/whole-game.ts). What's said from them at once is worked out before: the rest here. */
  whole: GameOutline; parties: PartyPlace[]; filled: { done: number; total: number }; hint: string; next: ComesUp; builders?: number;
}) {
  const whole = useWholeGame(game.id, sent), { pages } = whole, full = whole.state === 'ready';
  const [prefs, setPrefs, ready] = usePlayerPrefs(game.id);
  const recent = useRecent(game.id);
  const noun = routeNoun(game.routeQuestion);
  const kept = useMemo(() => routeFilter(prefs.route, game.routes, noun, () => setPrefs({ route: 'all' })), [prefs.route, game.routes, noun, setPrefs]);
  const stand = useMemo(() => homePage(game), [game]);
  const askPages = useMemo(() => pages.map((p) => ({ id: p.id, title: p.title, short: p.short, tint: p.tint })), [pages]);
  const [ticks] = useTicks(game.id);
  const [newHereHidden, hideNewHere] = useStored(`village:${game.id}:new-here-hidden`, false);
  // A first visit (newcomer review, 2026-11-28): nothing much opened, no route, nothing ticked. "New to …?" shows
  // instead of "Coming up", whose first last chance is often chapters away for someone just starting.
  const newcomer = !newHereHidden && recent.length < BEEN_HERE && prefs.route === 'all' && ticks.size === 0;

  // A game still being built shows it on its front page, so early Builders see where to help.
  const building = game.building || filled.total < BUILT_COUNT || filled.done / filled.total < BUILT_SHARE;

  return (
    <RouteKeptProvider value={kept}><MyPlayProvider gameId={game.id} page={stand} places={parties} route={prefs.route} routes={game.routes} noun={noun}><PeekProvider gameId={game.id} page={stand} pages={full ? pages : undefined} route={prefs.route} routes={game.routes} spoilers={prefs.spoilers}>
    <div className="group/home mt-3 grid grid-cols-1 gap-4 lg:mt-0" suppressHydrationWarning>
      {/* Till its code runs it's a newcomer's home, with the marks of someone who isn't one (src/lib/first-draw.ts). */}
      {!ready && <script dangerouslySetInnerHTML={{ __html: homeScript(game.id) }} />}
      {/* The top bar already names the game; the title stays for screen readers and the tab. */}
      <h1 className="sr-only">{game.title}</h1>

      <div className="grid grid-cols-1 gap-2.5">
        {/* The same search as every Page's, on the whole game (Build 63). Every route is searched: one from another route says so. */}
        <PageSearch big gameId={game.id} gameName={game.shortTitle} whole={whole} hint={hint} askPages={askPages} route={ready ? prefs.route : 'all'} routes={game.routes} noun={noun} />
        {!ready && <span aria-hidden="true" className="hidden h-[2.3125rem] px-1 sm:h-7 group-data-recent/home:block"><span className="shimmer block h-7 rounded-full" /></span>}
        {recent.length > 0 && (
          // Scrolls like "Just built": a mouse wheel moves it sideways, and the arrows and the "how far along" bar show on
          // phones too (Matt, 2026-11-29: Recent couldn't be scrolled). The label stays put while the chips move.
          <div className="flex items-start gap-1.5 px-1">
            <span className="flex h-7 shrink-0 items-center gap-1 text-xs font-bold text-muted"><Clock size={13} aria-hidden="true" /> Recent</span>
            {/* ml-3: room for the left arrow, which sits just outside the row, so it doesn't cover the label. On a phone this many run over,
                so the bar under them has its place from the start. */}
            <div className={'ml-3 min-w-0 flex-1' + (recent.length >= BEEN_HERE ? ' min-h-[2.3125rem] sm:min-h-0' : '')}>
              <ScrollRow label="Recent" className="flex items-center gap-1.5 py-0.5 pr-1">
                {recent.slice(0, 6).map((r) => (
                  <EntryLink key={r.href} href={r.href} title={r.where}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-card py-0.5 pl-1 pr-2.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
                    <Piece size={22} color={colorFor(r.name)} />{r.name}
                  </EntryLink>
                ))}
              </ScrollRow>
            </div>
          </div>
        )}
        {/* Who built this app: how many builders, opening its Builders page (docs/rewards.md). The page lists the same people. */}
        {builders > 0 && (
          <Link href={`/g/${game.id}/credits`} data-built-by={builders} className="tap inline-flex w-fit items-center gap-1 px-1 text-xs font-bold text-muted hover:text-ink hover:underline">
            <Users size={13} aria-hidden="true" /> {builtByCount(builders)} <ChevronRight size={13} aria-hidden="true" />
          </Link>
        )}
      </div>

      {newcomer && <NewHere early={!ready} gameId={game.id} shortTitle={game.shortTitle} pages={pages} loading={whole.state === 'loading'} spoilers={prefs.spoilers} onHide={() => hideNewHere(true)} />}

      {game.routes.length > 0 && <>
        {!ready && <span className="shimmer hidden h-12 rounded-2xl group-data-picked/home:block" aria-hidden="true" />}
        <RouteLine early={!ready} noun={noun} question={game.routeQuestion} when={game.routeWhen} routes={game.routes} route={prefs.route} onPick={(r) => setPrefs({ route: r })} />
      </>}

      {/* Not launched yet: the votes that launch it (docs/games.md, slice 3). */}
      {game.building && <LaunchCard gameId={game.id} shortTitle={game.shortTitle} createdBy={game.createdBy} />}
      {/* Still being built: how much is filled in, and the way to the Workshop. A split outline is "not built yet". */}
      {building && (
        <SoonLink href={`/g/${game.id}/workshop?tab=app`} className="lift flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-line">
          <Piece size={56} outline />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold uppercase tracking-wide" style={{ color: wordColor(GLITCH.violet) }}>Still being built</span>
            <span className="block font-bold leading-tight">{filled.total ? `${filled.done} of ${filled.total} filled in` : 'Nothing added yet'}</span>
            <span className="block text-sm text-muted">{`Players are building ${game.shortTitle}. Help in the Workshop: it shows what each Page needs.`}</span>
          </span>
          <ArrowRight size={18} className="mt-1 text-muted" aria-hidden="true" />
        </SoonLink>
      )}

      {(!ready || (!full && !newcomer)) && <ComingUpPlace next={next} early={!ready} picked={prefs.route !== 'all'} />}
      {ready && full && !newcomer && <NextForYou gameId={game.id} pages={pages} route={prefs.route} spoilers={prefs.spoilers} hasRoutes={game.routes.length > 0} noun={noun} />}

      {/* What reached the app lately, as pieces; new since your last visit snaps solid (slice 1d). */}
      <JustBuilt gameId={game.id} pages={pages} built={builders > 0} loading={!full} spoilers={prefs.spoilers} />

      {/* No Page tiles (Matt, 2026-11-29): the bottom bar and the computer's sidebar already list every Page. */}

      {/* Where players hang out (docs/blocks/discord.md), once one is listed; until then "Help build" asks for one. */}
      <CommunitiesCard gameId={game.id} gameName={game.shortTitle} hideEmpty />

      {/* Every way to help, in one quiet box at the very end. */}
      <HelpBuild gameId={game.id} shortTitle={game.shortTitle} pages={pages} />

      <MadeBy game={game} />
    </div>
    </PeekProvider></MyPlayProvider></RouteKeptProvider>
  );
}
