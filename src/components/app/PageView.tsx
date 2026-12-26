'use client';

import type { Roster } from '@/lib/planner';
import { builtByCount } from '@/lib/live-credit';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, Clock, Eye, EyeOff, Search, Signpost, Users } from 'lucide-react';
import type { Block, Entry, Page, Route } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { GLITCH, Piece } from '@/components/Piece';
import { wordColor } from '@/lib/skins';
import { Tip } from '@/components/Tip';
import { ScrollRow } from '@/components/ScrollRow';
import { usePlayerPrefs } from '@/components/usePlayerPrefs';
import { KeptChip, KeptMiss, RouteKeptProvider } from '@/components/Kept';
import { routeFilter } from '@/lib/kept';
import { BlockView, type BlockContext } from './Blocks';
import { TextLinksProvider, type TextLinkData } from './TextLinks';
import { KinProvider } from '@/components/classes/kin';
import type { Kin } from '@/lib/class-fit';
import type { BlockLinks } from '@/lib/entry-links';
import { LinksProvider } from './EntryLinks';
import { EntryLink, PeekProvider } from './Peek';
import { NewHere, NextForYou, RouteLine, routeNoun } from './HomeNext';
import { useStored } from '@/components/useStored';
import { HelpBuild, Welcome } from './HomeHooks';
import { JustBuilt } from './JustBuilt';
import { GLOSSARY, IN_GAME_DATES } from '@/data/glossary';
import type { Mention } from '@/data/pages/links';
import { EntryIcon, type RouteOption } from './EntryPanel';
import { colorFor, entryText, onRoute, useRecent, useTicks } from './entries';
import { closest, rank } from '@/lib/search';
import { entriesOf } from '@/lib/fields';
import { completeness } from '@/lib/completeness';
import { TINT } from './tint';
import { AllQuestions, AskFromSearch, QuestionBar, type QPage } from '@/components/questions/Questions';
import { CommunitiesCard } from '@/components/communities/Communities';
import { LaunchCard } from './LaunchCard';
import { FixSeed } from '@/components/fix/seed';
import { useWaitingPage } from './waiting';
import { ShowNotes } from './ShowNotes';
import { useShowsPage } from './shows';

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
  if (kept) return <KeptChip label={kept.label} onClear={kept.clear} picker={picker} />;
  return (
    <Tip text={`Pick your ${noun.replace(/^Route$/, 'route')} to see only what fits your playthrough`}>
      <span className="relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-card px-3 text-sm font-bold ring-1 ring-line focus-within:ring-2 focus-within:ring-sky hover:ring-ink">
        <Signpost size={14} aria-hidden="true" />
        <span className="hidden opacity-70 sm:inline">{noun}</span>
        All
        <ChevronDown size={14} aria-hidden="true" />
        {picker}
      </span>
    </Tip>
  );
}

export function PageView({ game, page, openOnLoad, scrollTo, links = [], mentions, pages = [], questionsPage, kin, blockLinks, rosters }: {
  game: AppGame; page: Page; openOnLoad?: string; scrollTo?: string; links?: TextLinkData['names'];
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
}) {
  const textLinks = useMemo(() => ({ names: links, terms: GLOSSARY[game.id] ?? {}, gameDates: IN_GAME_DATES.has(game.id) }), [links, game.id]);
  // Arriving from a share link: open that entry (or bring that Block into view), then show
  // the usual Page address so the panel's arrows, close and Back work as normal. "resume" is kept: back from signing
  // in, or Resume on unsent work, it reopens the fix sheet on that card (useFixSheet), and the proxy sends ?e= links
  // here with it (it used to be dropped, so the sheet never reopened).
  useEffect(() => {
    if (!openOnLoad && !scrollTo) return;
    const base = `/g/${game.id}/${page.id}`;
    // "resume" reopens a fix sheet; "ghost" reopens a waiting update after signing in to check it (Ghost.tsx).
    const here = new URLSearchParams(window.location.search);
    const rest = new URLSearchParams([...here].filter(([k]) => k === 'resume' || k === 'ghost'));
    if (openOnLoad) window.history.replaceState({}, '', `${base}?e=${openOnLoad}${rest.size ? `&${rest}` : ''}`);
    else {
      window.history.replaceState({}, '', `${base}${rest.size ? `?${rest}` : ''}#${scrollTo}`);
      document.getElementById(scrollTo!)?.scrollIntoView({ block: 'start' });
    }
  }, [openOnLoad, scrollTo, game.id, page.id]);
  const [prefs, setPrefs, ready] = usePlayerPrefs(game.id);
  // Waiting updates for every card on this Page, in one query once it shows (waiting.ts), with a Planner's roster.
  useWaitingPage(game.id, [...page.blocks.map((b) => b.id), ...Object.values(rosters ?? {}).map((r) => r.block.id)]);
  // And the updates you keep in your own view, read again so any that were decided leave it (shows.ts).
  useShowsPage(game.id);
  const byRoute = game.routes.length > 0 && page.blocks.some((b) => b.byRoute);
  const hasSpoilers = page.blocks.some((b) => b.entries.some((e) => e.spoiler));
  const t = TINT[page.tint];
  const kept = useMemo(() => routeFilter(prefs.route, game.routes, routeNoun(game.routeQuestion), () => setPrefs({ route: 'all' })), [prefs.route, game.routes, game.routeQuestion, setPrefs]);
  const ctx: BlockContext = {
    gameId: game.id,
    page,
    pageTitle: page.title,
    tint: page.tint,
    route: byRoute ? prefs.route : 'all',
    routes: game.routes,
    kept: byRoute ? kept : null,
    spoilers: prefs.spoilers,
    onShowSpoilers: () => setPrefs({ spoilers: true }),
    mentions,
    rosters,
    onPickRoute: byRoute ? (r) => setPrefs({ route: r }) : undefined,
    pages: pages.length ? pages : undefined,
  };

  return (
    // A Page is a field of its color; its Blocks sit on it as white panels (brand rules in CLAUDE.md).
    <div className={`page-field -mx-4 -mt-4 px-4 pb-6 pt-6 sm:mx-0 sm:mt-0 sm:rounded-3xl sm:p-5 ${t.soft}`} style={{ '--tint': `var(--${page.tint})` } as React.CSSProperties}>
      {(openOnLoad || scrollTo) && <Welcome game={game} />}
      {/* Kept small so a player reaches the entries fast: the title row (with the questions bar
          beside it on wider screens), then one row of Block tabs, route and spoilers. */}
      <header className="relative px-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 sm:flex-nowrap">
          <div className="flex min-w-0 items-center gap-2.5">
            <Piece size={44} color={`var(--${page.tint})`}><BlockIcon name={page.icon} size={15} strokeWidth={2.4} /></Piece>
            <h1 className="truncate font-display text-2xl leading-tight">{page.title}</h1>
            <p className="sr-only">{page.blurb}</p>
          </div>
          {/* What players have asked about this Page, one at a time, and Ask (docs/blocks/questions.md). */}
          <div className="w-full min-w-0 sm:flex-1">
            <QuestionBar gameId={game.id} page={page} pages={pages.length ? pages : [{ id: page.id, title: page.title, short: page.short, tint: page.tint }]} links={links} />
          </div>
        </div>
        {(page.blocks.length > 1 || byRoute || hasSpoilers) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {page.blocks.length > 1 && page.blocks.map((b) => (
              <a key={b.id} href={`#${b.id}`} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-card/80 px-2.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
                {/* Icons only on wider screens, so a phone fits tabs, route and spoilers on one row. */}
                {/* No count on a Tier list or Planner: it ranks or picks another Block's entries and holds none
                    itself, so it always said 0 (the 2026-12-10 review: "Unit tiers 0" beside "A, Tier so far"). */}
                <span className="hidden sm:inline-flex"><BlockIcon name={b.icon} size={14} /></span>{b.title} {(ready || !b.byRoute) && b.type !== 'tierlist' && b.type !== 'planner' && <span className="text-muted">{entriesOf(b).filter((e) => onRoute(e, ctx.route) && (prefs.spoilers || !e.spoiler)).length}</span>}
              </a>
            ))}
            <span className="ml-auto flex items-center gap-1.5">
              {/* Until this device's route is read, a quiet placeholder rather than a flash of "All". */}
              {byRoute && (ready ? <RouteMenu game={game} route={prefs.route} onPick={(r) => setPrefs({ route: r })} />
                : <span className="inline-block h-8 w-24 animate-pulse rounded-full bg-card ring-1 ring-line" aria-hidden="true" />)}
              {hasSpoilers && (
                <Tip text={prefs.spoilers ? 'Spoilers are showing. Tap to hide them again' : 'Spoilers are hidden. Tap to show story secrets'}>
                  <button onClick={() => setPrefs({ spoilers: !prefs.spoilers })} aria-pressed={prefs.spoilers}
                    aria-label={prefs.spoilers ? 'Spoilers shown' : 'Spoilers hidden'}
                    className={'grid size-8 shrink-0 place-items-center rounded-full ring-1 ' + (prefs.spoilers ? 'bg-signal text-ink ring-signal' : 'bg-card text-muted ring-line hover:text-ink hover:ring-ink')}>
                    {prefs.spoilers ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}
                  </button>
                </Tip>
              )}
            </span>
          </div>
        )}
      </header>

      <TextLinksProvider value={textLinks}><KinProvider kin={kin}><LinksProvider links={blockLinks}><FixSeed.Provider value={page}>
      <RouteKeptProvider value={kept}><PeekProvider gameId={game.id} page={page} route={ctx.route} routes={game.routes} spoilers={prefs.spoilers}>
        <ShowNotes gameId={game.id} />
        <div className="mt-3 grid gap-3 sm:gap-4">
          {/* A Block that differs by route waits for the saved route, so it never shows All's view first. */}
          {page.blocks.map((b) => byRoute && b.byRoute && !ready
            ? <div key={b.id} role="status" aria-label="Loading" className="h-72 animate-pulse rounded-2xl bg-card ring-1 ring-line" />
            : <BlockView key={b.id} block={b} ctx={ctx} />)}
          {questionsPage === page.id && <AllQuestions gameId={game.id} pages={pages} allPages={[page]} />}
        </div>
      </PeekProvider></RouteKeptProvider>
      </FixSeed.Provider></LinksProvider></KinProvider></TextLinksProvider>
    </div>
  );
}

/**
 * Search across every Page, on every route (docs/app-design.md: search always finds everything). An entry
 * from another route says so ("Flame Lord: Leda only") and comes after your route's. Tapping one opens its
 * card on top of the home, so Back comes back to the search.
 */
function AppSearch({ gameId, pages, route, routes, noun, onAll }: { gameId: string; pages: Page[]; route: Route | 'all'; routes: RouteOption[]; noun: string; onAll: () => void }) {
  const qpages = useMemo(() => pages.map((p) => ({ id: p.id, title: p.title, short: p.short, tint: p.tint })), [pages]);
  const [query, setQuery] = useState('');
  const all = useMemo(() => pages.flatMap((p) => p.blocks.flatMap((b) => b.entries.map((e) => ({ p, b, e })))), [pages]);
  const view = (h: { e: Entry }) => entryText(h.e);
  // This game's own Pages as the hint ("Search units, items, world…"), never another game's words.
  const shorts = pages.filter((p) => p.blocks.some((b) => b.entries.length)).map((p) => (p.short || p.title).toLowerCase());
  const placeholder = shorts.length ? `Search ${shorts.slice(0, 3).join(', ')}…` : 'Search the app…';
  const searching = query.trim().length >= 2;
  const open = all.filter(({ e }) => !e.spoiler);
  const ranked = searching ? rank(open, query, view) : [];
  // Your route's entries first, then the rest, each in search order.
  const inOrder = [...ranked.filter((h) => onRoute(h.e, route)), ...ranked.filter((h) => !onRoute(h.e, route))];
  const hits = inOrder.slice(0, 12);
  // A route's own matches can fill the list and push another route's off the end: the list says so.
  const kept = routeFilter(route, routes, noun, onAll);
  const cut = kept ? inOrder.slice(12).filter((h) => !onRoute(h.e, route)).map((h) => h.e) : [];
  const near = searching && !hits.length ? closest(open, query, view) : [];
  const spoilerHits = searching ? rank(all.filter(({ e }) => e.spoiler), query, view).length : 0;
  const example = open.find(({ b }) => b.type === 'collection')?.e.name;
  const href = ({ p, b, e }: { p: Page; b: Block; e: Entry }) =>
    b.type === 'guide' || b.type === 'timeline' ? `/g/${gameId}/${p.id}#${b.id}-${e.id}` : `/g/${gameId}/${p.id}?e=${b.id}.${e.id}`;
  /** "Flame Lord: Leda only" for an entry that isn't on every route and not on yours. */
  const routeNote = (e: Entry) => {
    if (!e.routes?.length || e.routes.length >= routes.length || (route !== 'all' && e.routes.includes(route))) return null;
    const names = e.routes.map((k) => routes.find((r) => r.key === k)?.label ?? k);
    return `${noun}: ${names.join(', ')} only`;
  };
  const row = (h: { p: Page; b: Block; e: Entry }) => {
    const key = `${h.b.id}.${h.e.id}`;
    const note = routeNote(h.e);
    const inner = (
      <>
        <EntryIcon entry={h.e} block={h.b} size="sm" />
        <span className="min-w-0">
          <span className="block font-bold leading-tight">{h.e.name}</span>
          <span className="block text-sm text-muted">{h.p.title === h.b.title ? h.p.title : `${h.p.title} · ${h.b.title}`}</span>
          {note && <span className="block text-xs font-bold text-muted">{note}</span>}
        </span>
      </>
    );
    const cls = 'flex items-center gap-3 rounded-2xl px-2 py-1.5 hover:bg-card-2';
    return (
      <li key={key}>
        {h.b.type === 'guide' || h.b.type === 'timeline'
          ? <Link href={href(h)} className={cls}>{inner}</Link>
          : <EntryLink href={href(h)} className={cls}>{inner}</EntryLink>}
      </li>
    );
  };
  return (
    <div className="relative">
      <label className="flex items-center gap-3 rounded-full bg-card px-4 py-3.5 ring-2 ring-ink focus-within:ring-sky">
        <Search size={20} aria-hidden="true" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={placeholder} aria-label="Search the app"
          type="search" enterKeyHint="search" autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted" />
      </label>
      {searching && (
        <ul className="surface pop absolute inset-x-0 z-20 mt-2 grid max-h-[60vh] gap-1 overflow-y-auto rounded-2xl p-2">
          {hits.length === 0 && (
            <li className="grid gap-1 px-3 py-2 text-sm text-muted">
              <span>Nothing found for “{query.trim()}”.{example && <> Try just a name, like <span className="font-bold text-ink">{example}</span>.</>}</span>
              {/* Not in the app: ask the people who know, with what they typed already filled in. */}
              <AskFromSearch gameId={gameId} pages={qpages} query={query} links={open.map((h) => ({ name: h.e.name, href: href(h) }))} />
              {near.length > 0 && <span className="text-xs font-bold uppercase tracking-wide">Did you mean</span>}
            </li>
          )}
          {kept && cut.length > 0 && <li><KeptMiss out={cut} filters={[kept]} className="" /></li>}
          {(hits.length ? hits : near).map(row)}
          {spoilerHits > 0 && (
            <li className="px-3 py-2 text-xs text-muted">
              {spoilerHits === 1 ? 'A spoiler also matches.' : `${spoilerHits} spoilers also match.`} Turn on spoilers on its Page to see {spoilerHits === 1 ? 'it' : 'them'}.
            </li>
          )}
        </ul>
      )}
    </div>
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
export function AppHome({ game, pages, builders = 0 }: { game: AppGame; pages: Page[]; builders?: number }) {
  const [prefs, setPrefs, ready] = usePlayerPrefs(game.id);
  const recent = useRecent(game.id);
  const noun = routeNoun(game.routeQuestion);
  const kept = useMemo(() => routeFilter(prefs.route, game.routes, noun, () => setPrefs({ route: 'all' })), [prefs.route, game.routes, noun, setPrefs]);
  const stand = useMemo(() => homePage(game), [game]);
  const [ticks] = useTicks(game.id);
  const [newHereHidden, hideNewHere] = useStored(`village:${game.id}:new-here-hidden`, false);
  // A first visit (newcomer review, 2026-11-28): nothing much opened, no route, nothing ticked. "New to …?" shows
  // instead of "Coming up", whose first last chance is often chapters away for someone just starting.
  const newcomer = ready && !newHereHidden && recent.length < 3 && prefs.route === 'all' && ticks.size === 0;

  // How filled in the game is: the Workshop's "78 of 148 filled in" (src/lib/completeness.ts).
  const filled = useMemo(() => pages.flatMap((p) => p.blocks).map(completeness)
    .reduce((a, c) => ({ done: a.done + c.done, total: a.total + c.total }), { done: 0, total: 0 }), [pages]);
  // A game still being built shows it on its front page, so early Builders see where to help.
  const building = game.building || filled.total < BUILT_COUNT || filled.done / filled.total < BUILT_SHARE;

  return (
    <RouteKeptProvider value={kept}><PeekProvider gameId={game.id} page={stand} pages={pages} route={prefs.route} routes={game.routes} spoilers={prefs.spoilers}>
    <div className="mt-3 grid grid-cols-1 gap-4 lg:mt-0">
      {/* The top bar already names the game; the title stays for screen readers and the tab. */}
      <h1 className="sr-only">{game.title}</h1>

      <div className="grid grid-cols-1 gap-2.5">
        <AppSearch gameId={game.id} pages={pages} route={ready ? prefs.route : 'all'} routes={game.routes} noun={noun} onAll={() => setPrefs({ route: 'all' })} />
        {recent.length > 0 && (
          // Scrolls like "Just built": a mouse wheel moves it sideways, and the arrows and the "how far along" bar show on
          // phones too (Matt, 2026-11-29: Recent couldn't be scrolled). The label stays put while the chips move.
          <div className="flex items-start gap-1.5 px-1">
            <span className="flex h-7 shrink-0 items-center gap-1 text-xs font-bold text-muted"><Clock size={13} aria-hidden="true" /> Recent</span>
            {/* ml-3: room for the left arrow, which sits just outside the row, so it doesn't cover the label. */}
            <div className="ml-3 min-w-0 flex-1">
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
          <Link href={`/g/${game.id}/credits`} data-built-by={builders} className="inline-flex w-fit items-center gap-1 px-1 text-xs font-bold text-muted hover:text-ink hover:underline">
            <Users size={13} aria-hidden="true" /> {builtByCount(builders)} <ChevronRight size={13} aria-hidden="true" />
          </Link>
        )}
      </div>

      {newcomer && <NewHere gameId={game.id} shortTitle={game.shortTitle} pages={pages} spoilers={prefs.spoilers} onHide={() => hideNewHere(true)} />}

      {game.routes.length > 0 && (ready
        ? <RouteLine noun={noun} question={game.routeQuestion} when={game.routeWhen} routes={game.routes} route={prefs.route} onPick={(r) => setPrefs({ route: r })} />
        : <span className="block h-12 animate-pulse rounded-2xl bg-card ring-1 ring-line" aria-hidden="true" />)}

      {/* Not launched yet: the votes that launch it (docs/games.md, slice 3). */}
      {game.building && <LaunchCard gameId={game.id} shortTitle={game.shortTitle} createdBy={game.createdBy} />}
      {/* Still being built: how much is filled in, and the way to the Workshop. A split outline is "not built yet". */}
      {building && (
        <Link href={`/g/${game.id}/workshop?tab=app`} className="lift flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-line">
          <Piece size={56} outline />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold uppercase tracking-wide" style={{ color: wordColor(GLITCH.violet) }}>Still being built</span>
            <span className="block font-bold leading-tight">{filled.total ? `${filled.done} of ${filled.total} filled in` : 'Nothing added yet'}</span>
            <span className="block text-sm text-muted">{`Players are building ${game.shortTitle}. Help in the Workshop: it shows what each Page needs.`}</span>
          </span>
          <ArrowRight size={18} className="mt-1 text-muted" aria-hidden="true" />
        </Link>
      )}

      {ready && !newcomer && <NextForYou gameId={game.id} pages={pages} route={prefs.route} spoilers={prefs.spoilers} hasRoutes={game.routes.length > 0} noun={noun} />}

      {/* What reached the app lately, as pieces; new since your last visit snaps solid (slice 1d). */}
      <JustBuilt gameId={game.id} pages={pages} spoilers={prefs.spoilers} />

      {/* No Page tiles (Matt, 2026-11-29): the bottom bar and the computer's sidebar already list every Page. */}

      {/* Where players hang out (docs/blocks/discord.md), once one is listed; until then "Help build" asks for one. */}
      <CommunitiesCard gameId={game.id} gameName={game.shortTitle} hideEmpty />

      {/* Every way to help, in one quiet box at the very end. */}
      <HelpBuild gameId={game.id} shortTitle={game.shortTitle} pages={pages} />

    </div>
    </PeekProvider></RouteKeptProvider>
  );
}
