'use client';

import Link from 'next/link';
import { Fragment, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { Star } from 'lucide-react';
import { Tip } from '@/components/Tip';
import { keep, recall } from '@/lib/chat-kept';
import { FOUNDER_TIP, foundingTip, roleTitle, titleTip, type BuilderRank, type CreditPerson, type RankTable } from '@/lib/builder-credit';
import type { GameCredits } from '@/lib/credits-data';

// A builder's name wherever they're credited (docs/rewards.md, "Builder credit everywhere"): the name (opening their
// profile), their title as a small pill and their Founding Builder number (or the Founder's mark) as a small badge,
// each explained by the standard tooltip. Titles come from the role ladder (ranks.ts) and numbers from the rewards
// SQL, read once per visit from /api/builders, which the server keeps cached. A Villager shows just their name.

interface Table { byId: Map<string, BuilderRank>; byUsername: Map<string, BuilderRank> }

let ranks: Promise<Table> | null = null;
let known: Table | null = null;
const tell = (t: Table) => { known = t; heard.forEach((l) => l()); return t; };
const heard = new Set<() => void>();
const listen = (l: () => void) => { heard.add(l); return () => { heard.delete(l); }; };
function tableOf(t: RankTable): Table {
  const byId = new Map<string, BuilderRank>(), byUsername = new Map<string, BuilderRank>();
  for (const [id, { username, ...rank }] of Object.entries(t)) { byId.set(id, rank); if (username) byUsername.set(username, rank); }
  return { byId, byUsername };
}
/** As they last were on this device, like the lists the names are in (chat-kept.ts): a title that came after its list pushed it down a line. */
const KEPT_RANKS = 'builders';
const loadRanks = () => ranks ??= fetch('/api/builders')
  .then((r): Promise<RankTable> | RankTable => (r.ok ? r.json() : {}))
  .then((t) => {
    if (Object.keys(t).length) keep(KEPT_RANKS, t);
    return tell(tableOf(t));
  })
  // Out of reach: names go without, and the next one drawn asks again.
  .catch(() => { ranks = null; return tell(known ?? { byId: new Map(), byUsername: new Map() }); });

const recallRanks = () => { const had = known ? null : recall<RankTable>(KEPT_RANKS); if (had) tell(tableOf(had)); };
/** For a list, as it starts loading: done once the titles are here, so they're drawn with its names. At once when this device has them. */
export function ranksReady(): Promise<unknown> {
  recallRanks();
  const asked = loadRanks();
  return known ? Promise.resolve() : asked;
}

/** Every builder's rank, once it has arrived (null until then, so the server and browser draw the same first). */
export function useBuilderRanks(): Table | null {
  useLayoutEffect(recallRanks, []);
  useEffect(() => { void loadRanks(); }, []);
  // At once for a name drawn later: its titles never push what's beside it.
  return useSyncExternalStore(listen, () => known, () => null);
}

const NO_CREDITS: GameCredits = { top: [], total: 0, blocks: {}, entries: { people: {}, entries: {} } };
const gameCache = new Map<string, Promise<GameCredits>>();
/** Who built this game and each of its Blocks (null until it arrives). */
export function useGameCredits(gameId: string): GameCredits | null {
  const [got, setGot] = useState<{ id: string; credits: GameCredits } | null>(null);
  useEffect(() => {
    let live = true;
    const p = gameCache.get(gameId) ?? fetch(`/api/builders/${gameId}`)
      .then((r): Promise<GameCredits> | GameCredits => (r.ok ? r.json() : NO_CREDITS))
      .catch(() => { gameCache.delete(gameId); return NO_CREDITS; });
    gameCache.set(gameId, p);
    p.then((credits) => { if (live) setGot({ id: gameId, credits }); });
    return () => { live = false; };
  }, [gameId]);
  return got?.id === gameId ? got.credits : null;
}

/** A builder's rank: the one the server sent with them, else from the table by profile id or username. */
export function rankFor(p: CreditPerson, table: Table | null): BuilderRank | undefined {
  if (p.rank) return p.rank;
  if (!table) return undefined;
  return (p.id ? table.byId.get(p.id) : undefined) ?? (p.username ? table.byUsername.get(p.username) : undefined);
}

const PILL = 'inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 text-[0.625rem] font-bold leading-4 cursor-help';

/**
 * "Kai · Keeper · Founding Builder #12" ("FB #12" where space is tight): the name, then the title pill and the Founding badge. `link` off for a name inside
 * something that's already a link or a button (a tile, a card, a Draft's row): there the marks aren't focusable either,
 * but still show their tooltip on hover or a tap. The name keeps the text color around it (a skin may change it).
 */
export function BuilderName({ person, link = true, marks = true, stars = true, founding = 'short', className = '' }: {
  person: CreditPerson; link?: boolean; marks?: boolean; /** Off in the feed, the forums and chats: a tally beside a name there reads as a score. */ stars?: boolean;
  /** Where there's room the number is spelled out, "Founding Builder #1": always ('full'), or from a tablet up ('wide'). */
  founding?: 'short' | 'wide' | 'full'; className?: string;
}) {
  const table = useBuilderRanks();
  const rank = rankFor(person, table);
  const title = marks ? roleTitle(rank) : null;
  const number = marks ? rank?.founding : undefined;
  const founder = marks && !number && rank?.founder;
  return (
    <span className={`inline-flex max-w-full flex-wrap items-center gap-x-1 gap-y-0.5 align-bottom ${className}`}>
      {link && person.username
        ? <Link href={`/u/${person.username}`} className="min-w-0 truncate font-bold hover:underline">{person.name}</Link>
        : <span className="min-w-0 truncate font-bold">{person.name}</span>}
      {title && (
        <Tip bare text={titleTip(rank)}>
          <span tabIndex={link ? 0 : undefined} className={`${PILL} bg-card-2 text-muted ring-1 ring-line`}>
            {title.name}
            {stars && title.stars > 0 && <><Star size={9} className="fill-current" aria-hidden="true" />{title.stars}</>}
            {stars && title.stars > 0 && <span className="sr-only"> stars</span>}
          </span>
        </Tip>
      )}
      {(number || founder) && (
        <Tip bare text={number ? foundingTip(number) : FOUNDER_TIP}>
          <span tabIndex={link ? 0 : undefined} className={`${PILL} bg-sun-soft text-sun`}>
            {!number ? 'Founder' : founding === 'full' ? `Founding Builder #${number}` : (
              <>
                <span className={founding === 'wide' ? 'sm:hidden' : undefined}>FB #{number}<span className="sr-only"> (Founding Builder)</span></span>
                {founding === 'wide' && <span className="max-sm:hidden">Founding Builder #{number}</span>}
              </>
            )}
          </span>
        </Tip>
      )}
    </span>
  );
}

/**
 * "Built by Ana, Ben and Cai +4 more": up to `max` names, then how many more (a link to `moreHref` when given).
 * Nothing at all when nobody's credited (starter content has no Drafts: nothing made up). Left out of "Copy as image"
 * pictures, whose footer credits builders as plain words (builtByText), so pictures stay clean.
 */
export function BuiltByLine({ people, total = people.length, max = 3, label = 'Built by', moreHref, className = '' }: {
  people: CreditPerson[]; total?: number; max?: number; label?: string; moreHref?: string; className?: string;
}) {
  const names = people.slice(0, max);
  const more = Math.max(0, total - names.length);
  if (!names.length) return null;
  return (
    <p data-capture-hide className={`flex flex-wrap items-center gap-x-1 gap-y-1 text-xs ${className}`}>
      <span className="text-muted">{label}</span>
      {names.map((p, i) => (
        <Fragment key={p.id ?? `${p.username ?? p.name}-${i}`}>
          {/* A comma stays with its name; "and" stands on its own. */}
          <span className="inline-flex max-w-full items-center">
            <BuilderName person={p} founding={names.length === 1 ? 'full' : 'wide'} />
            {i < names.length - 1 && !(i === names.length - 2 && !more) && <span className="text-muted">,</span>}
          </span>
          {i === names.length - 2 && !more && <span className="text-muted">and</span>}
        </Fragment>
      ))}
      {more > 0 && (moreHref
        ? <Link href={moreHref} className="font-bold text-muted hover:underline">+{more} more</Link>
        : <span className="font-bold text-muted">+{more} more</span>)}
    </p>
  );
}
