'use client';

import Link from 'next/link';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import type { Page, Route } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { AskFromSearch, type QPage } from '@/components/questions/Questions';
import { hitHref, opensInPage, type Hit } from '@/lib/app-search';
import { blockScope, findGroups, hitsIn, matchOf, recipeLine, type FoundGroup, type Scope } from '@/lib/page-search';
import type { BlockLinks } from '@/lib/entry-links';
import type { WholeGame } from '@/components/useWholeGame';
import { EntryIcon } from './EntryIcon';
import type { RouteOption } from './EntryPanel';
import { setOpenEntry } from './entries';
import { showEntry } from './find-entry';
import { loadFinds, useFinds } from './find-data';
import { useChatFinds } from './page-chats';
import { EntryLink } from './Peek';

const PageChats = lazy(() => import('./PageChats'));

const noChange = () => () => {};
const NO_LINKS: BlockLinks = { targets: {}, incoming: {} };

/** One question a pause: this long after the last letter. */
export const SEARCH_PAUSE_MS = 150;
/** How many of a Block's finds show before "Show all": fewer when several Blocks share the list. */
const FIRST = { shared: 4, alone: 12 };
const ROW = 'flex w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left hover:bg-card-2 focus-visible:bg-card-2';

/**
 * The one search of the game app (Build 63, docs/app-design.md, "Page search"): a plain box with where it looks beside it. On a Page
 * it starts on This page and can narrow to one Block or widen to the whole game; on the game's home it's the whole game. What's found
 * is grouped by Block, each with its count; an entry shows its picture, its name and the field that matched.
 *
 * The whole game is its entries and what was said in its chats, never in one list: a switch on top of the results, each side with its
 * number (Build 87). The chats' side is the database's answer, by the reader's own rights.
 *
 * A tap on a find from this Page scrolls to it and rings it; one from elsewhere in the game opens where it lives. This Page is
 * searched in the browser, from what's already here. The whole game is too, from the light copy the Home button's search uses
 * (/api/find, asked for once), or from `whole` where the screen gets every Page itself (the home).
 */
export function PageSearch({ gameId, gameName, page, whole, hint: homeHint, askPages, route, routes, noun, spoilers = false, big = false, short = false, links = NO_LINKS, className = '' }: {
  gameId: string; gameName: string;
  /** The Page it's on; none on the game's home, where it searches the whole game. */
  page?: Page;
  /** Every Page, where the screen has them or is getting them (the home), and the box's words there. Else the whole game is fetched when it's first asked for. */
  whole?: WholeGame; hint?: string;
  /** For "Ask the village" when nothing is found. */
  askPages?: QPage[];
  route: Route | 'all'; routes: RouteOption[]; noun: string; spoilers?: boolean;
  /** This Page's links to other Blocks: a recipe's find says what it needs and gives. */
  links?: BlockLinks;
  /** The home's big box. */
  big?: boolean;
  /** The box shares its row (a phone, with the route and spoilers beside it): its hint is just "Search…" there, and "This page" only an arrow ('hint': the words stay). */
  short?: boolean | 'hint'; className?: string;
}) {
  const [scope, setScope] = useState<Scope>(page ? 'page' : 'game');
  const [query, setQuery] = useState('');
  // What's searched for: what was typed, once the typing pauses.
  const [asked, setAsked] = useState('');
  const [shut, setShut] = useState(false);
  const [all, setAll] = useState<string[]>([]);
  const [side, setSide] = useState<'app' | 'chats'>('app');
  const root = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const since = useRef(0);
  // Known in the browser only, so the server and the browser start with the same words.
  const phoneHint = useSyncExternalStore(noChange, () => window.matchMedia('(max-width: 639px)').matches, () => false);

  useEffect(() => {
    const t = setTimeout(() => { since.current = performance.now(); setAsked(query); setAll([]); }, query.trim() ? SEARCH_PAUSE_MS : 0);
    return () => clearTimeout(t);
  }, [query]);

  // The whole game, where it isn't all here: the light copy, asked for when that scope is first picked.
  const wide = scope === 'game' && !whole;
  const light = useFinds(gameId), fetched = !whole ? light : whole.state === 'ready' ? whole.pages : whole.state;
  const again = () => (whole ? whole.again() : loadFinds(gameId));
  useEffect(() => { if (wide) loadFinds(gameId); }, [wide, gameId]);
  const own = useMemo(() => (page ? [page] : []), [page]);
  const source = scope !== 'game' ? own : Array.isArray(fetched) ? fetched : null;
  const hits = useMemo(() => (source ? hitsIn(source, scope, page?.id) : null), [source, scope, page?.id]);
  // Spoilers are found only where the player has them showing, and only on this Page (the light copy keeps them covered).
  const open = spoilers && scope !== 'game';
  const found = useMemo(() => (hits ? findGroups(hits, asked, route, open) : null), [hits, asked, route, open]);

  const said = useChatFinds(gameId, asked, scope === 'game'), chats = said.state === 'ready' ? said.finds : null;
  const inChats = scope === 'game' && side === 'chats';

  // How long the list took from the pause, for the speed check (scripts/perf-page-search.mjs).
  useEffect(() => { if (found && root.current) root.current.dataset.searchMs = (performance.now() - since.current).toFixed(1); }, [found]);

  // A tap outside puts the list away; the words stay.
  useEffect(() => {
    if (shut || !asked.trim()) return;
    const out = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setShut(true); };
    document.addEventListener('pointerdown', out, true);
    return () => document.removeEventListener('pointerdown', out, true);
  }, [shut, asked]);

  const blocks = page ? page.blocks.filter((b) => b.entries.length) : [];
  const inBlock = scope.startsWith('block:') ? page?.blocks.find((b) => blockScope(b.id) === scope) : undefined;
  const where = scope === 'game' ? 'Whole game' : inBlock ? inBlock.title : 'This page';
  const hint = scope === 'game' ? (homeHint ?? `Search all of ${gameName}…`)
    : `Search ${(inBlock?.title ?? page!.title).toLowerCase()}…`;
  const pick = (s: Scope) => { setScope(s); setSide('app'); setShut(false); setAll([]); input.current?.focus({ preventScroll: true }); };
  const clear = () => { setQuery(''); setAsked(''); input.current?.focus({ preventScroll: true }); };

  /** A find on this Page: scroll to it. One from elsewhere: a link to where it lives. */
  const here = (h: Hit) => Boolean(page) && h.p.id === page!.id;
  const go = (h: Hit) => { setShut(true); input.current?.blur(); showEntry(h.b.id, h.e.id, (key) => setOpenEntry(key)); };
  const routeNote = (h: Hit) => {
    const r = h.e.routes;
    if (!r?.length || r.length >= routes.length || (route !== 'all' && r.includes(route))) return null;
    return `${noun}: ${r.map((k) => routes.find((o) => o.key === k)?.label ?? k).join(', ')} only`;
  };
  const row = (h: Hit) => {
    const recipe = recipeLine(h, links, route), note = routeNote(h);
    // A recipe says what it needs and gives, whatever matched.
    const m = recipe && (recipe.needs || recipe.gives) ? null : matchOf(h, asked, open);
    const inside: ReactNode = (
      <>
        <EntryIcon entry={h.e} block={h.b} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block font-bold leading-tight">{recipe?.number && <span data-find-number className="mr-1.5 text-muted">{recipe.number}</span>}{h.e.name}</span>
          {recipe?.needs && <span data-find-needs className="line-clamp-2 text-sm leading-snug text-muted">{recipe.needs}</span>}
          {recipe?.gives && <span data-find-gives className="line-clamp-1 text-sm font-bold text-muted"><span aria-hidden="true">→ </span><span className="sr-only">Gives </span>{recipe.gives}</span>}
          {m && (
            <span data-match className="line-clamp-1 text-sm text-muted">
              {m.label && <span className="font-bold">{m.label}: </span>}{m.before}{m.hit && <mark className="rounded-sm bg-signal/40 px-0.5 font-bold text-ink">{m.hit}</mark>}{m.after}
            </span>
          )}
          {note && <span className="block text-xs font-bold text-muted">{note}</span>}
        </span>
      </>
    );
    const href = hitHref(gameId, h);
    return (
      <li key={`${h.b.id}.${h.e.id}`}>
        {here(h) ? <button type="button" data-find={`${h.b.id}.${h.e.id}`} onClick={() => go(h)} className={ROW}>{inside}</button>
          // On the home a card opens over it, so Back comes back to the search; from a Page it goes to the entry's own.
          : !page && !opensInPage(h.b) ? <EntryLink href={href} className={ROW}>{inside}</EntryLink>
          : <Link href={href} data-find={`${h.b.id}.${h.e.id}`} className={ROW}>{inside}</Link>}
      </li>
    );
  };
  const group = (g: FoundGroup, shared: boolean) => {
    const key = `${g.p.id}/${g.b.id}`, first = shared ? FIRST.shared : FIRST.alone;
    const shown = all.includes(key) ? g.hits : g.hits.slice(0, first);
    return (
      <section key={key} data-found-group aria-label={`${g.b.title}: ${g.count} found`}>
        <h3 className="flex items-center gap-1.5 px-2 pb-0.5 pt-2 text-xs font-bold uppercase tracking-wide text-muted">
          <BlockIcon name={g.b.icon} size={13} />
          <span className="truncate">{scope === 'game' && g.p.title !== g.b.title ? `${g.p.title} · ${g.b.title}` : g.b.title}</span>
          <span data-found-count className="rounded-full bg-card-2 px-1.5 text-ink ring-1 ring-line">{g.count}</span>
        </h3>
        <ul className="grid gap-0.5">{shown.map(row)}</ul>
        {g.hits.length > shown.length && (
          <button type="button" onClick={() => setAll((a) => [...a, key])} className="tap ml-2 mt-0.5 rounded-full px-2 py-1 text-sm font-bold text-muted underline underline-offset-2 hover:text-ink">
            Show all {g.count} in {g.b.title}
          </button>
        )}
      </section>
    );
  };

  const turn = (to: 'app' | 'chats', label: string, n: ReactNode) => (
    <button type="button" aria-pressed={side === to} onClick={() => setSide(to)}
      className={'tap -mb-px flex h-9 items-center whitespace-nowrap gap-1.5 border-b-2 font-bold ' + (side === to ? 'border-signal text-ink' : 'border-transparent text-muted hover:text-ink')}>
      {label} <span data-side-count className="min-w-4 text-left font-normal tabular-nums">{n}</span>
    </button>
  );
  /** Ask the people who know, with what was typed already filled in. */
  const askVillage = askPages && (
    <AskFromSearch gameId={gameId} pages={askPages} query={asked}
      links={(hits ?? []).filter((h) => !h.e.spoiler).map((h) => ({ name: h.e.name, href: hitHref(gameId, h) }))} />
  );
  const conversations = () => {
    // The last answer stays while the next one is on its way.
    const list = said.q ? said.finds : null;
    if (!said.q) return <p className="px-3 py-2 text-sm text-muted">Type a little more to look in the conversations.</p>;
    if (said.state === 'failed') return <p className="px-3 py-2 text-sm text-muted">The chats couldn’t be reached. <button type="button" onClick={said.again} className="font-bold text-ink underline underline-offset-2">Try again</button></p>;
    if (!list || (!list.list.length && !chats)) return <p role="status" className="px-3 py-2 text-sm text-muted">Searching the conversations…</p>;
    return (
      <>
        {list.list.length ? <Suspense fallback={null}><PageChats finds={list} row={ROW} /></Suspense>
          : <p className="px-3 py-2 text-sm text-muted">Nobody has talked about “{asked.trim()}” yet.</p>}
        {chats && found?.total === 0 && askVillage && <div className="flex px-3 py-2">{askVillage}</div>}
      </>
    );
  };

  const showing = !shut && asked.trim().length > 0 && (found !== null || (scope === 'game' && !Array.isArray(fetched)));
  return (
    <div ref={root} data-page-search data-scope={scope} data-showing={showing || undefined} className={'relative min-w-0 ' + className}>
      <div className={'flex items-center rounded-full bg-card focus-within:ring-sky ' + (big ? 'gap-3 py-1.5 pl-4 ring-2 ring-ink' : 'h-10 gap-2 pl-3 ring-1 ring-line focus-within:ring-2')}>
        <Search size={big ? 20 : 16} className={big ? 'shrink-0' : 'shrink-0 text-muted max-[359px]:hidden'} aria-hidden="true" />
        <input ref={input} type="search" enterKeyHint="search" autoComplete="off" value={query} placeholder={short && phoneHint ? 'Search…' : hint}
          data-short={short || undefined} aria-label={page ? `Search ${page.title}` : 'Search the app'}
          onChange={(e) => { setQuery(e.target.value); setShut(false); }} onFocus={() => setShut(false)}
          onKeyDown={(e) => { if (e.key === 'Escape') { if (showing) setShut(true); else clear(); } }}
          className={'min-w-10 flex-1 bg-transparent outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden ' + (big ? 'py-2 text-lg' : 'text-base sm:text-sm')} />
        {query && (
          <button type="button" onClick={clear} aria-label="Clear search" className="tap grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink">
            <X size={15} aria-hidden="true" />
          </button>
        )}
        {/* Where it looks, part of the box (Matt, 2026-12-30): a short line, the words, a quiet arrow. The phone's own picker lies over them.
            In a narrow box its words are cut before the room to type is (2027-01-01: that had gone down to 1 px). */}
        <span className={'relative inline-flex h-10 min-w-11 items-center gap-1 text-sm before:absolute before:left-0 before:h-5 before:w-px before:bg-line has-[:focus-visible]:underline ' + (short === true && phoneHint && scope === 'page' ? 'w-11 shrink-0 justify-center pr-1' : 'pl-3 ' + (big ? 'pr-4' : 'pr-3'))}>
          {/* Sharing its row on a phone, at the default: just the arrow, so the box keeps room to type in. */}
          <span data-scope-name className={'min-w-0 max-w-28 truncate sm:max-w-44' + (short === true && phoneHint && scope === 'page' ? ' sr-only' : '')}>{where}</span>
          <ChevronDown size={14} className="shrink-0 text-muted" aria-hidden="true" />
          <select value={scope} onChange={(e) => pick(e.target.value as Scope)} aria-label="Search in" className="absolute inset-x-0 -inset-y-0.5 h-11 w-full cursor-pointer opacity-0">
            {page && <option value="page">This page</option>}
            {blocks.length > 1 && blocks.map((b) => <option key={b.id} value={blockScope(b.id)}>{b.title}</option>)}
            <option value="game">Whole game</option>
          </select>
        </span>
      </div>
      {showing && (
        <div data-results role="region" aria-label="Search results" className="surface pop absolute inset-x-0 z-[calc(var(--z-sticky)-1)] mt-2 flex max-h-[min(60vh,30rem)] flex-col overflow-hidden rounded-2xl">
          {scope === 'game' && (
            <div role="group" aria-label="Show" data-search-switch className="flex shrink-0 gap-5 border-b border-line px-4 pt-1 text-sm">
              {turn('app', 'In the app', found?.total)}
              {turn('chats', 'Conversations', chats && `${chats.list.length}${chats.more ? '+' : ''}`)}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {inChats ? conversations() : !found ? (
            fetched === 'failed'
              ? <p className="px-3 py-2 text-sm text-muted">The rest of the game couldn’t be reached. <button type="button" onClick={again} className="font-bold text-ink underline underline-offset-2">Try again</button></p>
              : <p role="status" className="px-3 py-2 text-sm text-muted">Searching the whole game…</p>
          ) : found.total === 0 ? (
            <div data-found-none className="grid gap-2 px-3 py-2 text-sm text-muted">
              <p>Nothing {scope === 'game' ? 'in the app' : inBlock ? `in ${inBlock.title}` : 'on this page'} for “{asked.trim()}”.</p>
              {scope !== 'game' ? (
                <p className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => pick('game')} className="btn-primary tap rounded-full px-3 py-1.5 font-bold">Search the whole game</button>
                  {inBlock && <button type="button" onClick={() => pick('page')} className="tap rounded-full px-3 py-1.5 font-bold text-ink ring-1 ring-line hover:ring-ink">Search this page</button>}
                </p>
              ) : chats?.list.length ? (
                // Someone may have asked already: read that first. Asking is at the foot of it.
                <button type="button" onClick={() => setSide('chats')} className="btn-primary tap justify-self-start rounded-full px-3 py-1.5 font-bold">See the conversations</button>
              ) : (chats || said.state === 'failed' || !said.q) && askVillage}
              {found.near.length > 0 && (
                <>
                  <p className="text-xs font-bold uppercase tracking-wide">Did you mean</p>
                  <ul className="-mx-2 grid gap-0.5 text-base text-ink">{found.near.map(row)}</ul>
                </>
              )}
            </div>
          ) : found.groups.map((g) => group(g, found.groups.length > 1))}
          {!inChats && found && found.spoilers > 0 && (
            <p className="px-3 py-2 text-xs text-muted">
              {found.spoilers === 1 ? 'A spoiler also matches.' : `${found.spoilers} spoilers also match.`} Turn on spoilers on its Page to see {found.spoilers === 1 ? 'it' : 'them'}.
            </p>
          )}
          </div>
        </div>
      )}
    </div>
  );
}
