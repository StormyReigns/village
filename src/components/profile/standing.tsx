'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Leaf, Sparkles, Star } from 'lucide-react';
import { useGames } from '@/components/GamesProvider';
import { listed } from '@/data/games';
import { Piece } from '@/components/Piece';
import { Tip } from '@/components/Tip';
import { browserClient } from '@/lib/supabase/browser';
import { ROLE, TENURE, activeWeeks, keeperStars, leaves, standing } from '@/lib/ranks';
import { notThere, twice } from '@/lib/twice';
import { useTries } from './LoadFailed';
import { answerHref, type AnswerPlace } from '@/lib/questions';

// A villager's standing, shared by your own profile (/me) and everyone's public one (/u/name):
// their Drafts, active weeks and votes, the title those make, and a badge per game.

export interface TheirDraft { id: string; game_id: string; title: string; status: string; created_at: string; card_id: string | null; action?: string | null }
/** Per game: Drafts that reached the app, and Drafts started (not removed). */
export interface GameCounts { harvests: number; started: number }
export interface Standing {
  /** The newest 500 Drafts, for the lists. Totals come from the counts below, never from this. */
  drafts: TheirDraft[];
  /** Counted in full by the database (profile_counts, 20261219100000): Drafts that reached the app, every
   *  Draft, active weeks, votes cast, and per game. */
  harvests: number; total: number; weeks: number; votes: number; games: Record<string, GameCounts>;
  live: Set<string>; hidePlanted: boolean;
  /** Where published Drafts' entries are in the app, by Draft (the newest ones). */
  entries: Map<string, string>;
}

/** Where a Draft on a profile opens: its entry in the app once published, else the Draft itself. */
const draftHref = (d: TheirDraft, data: Standing | null) =>
  data?.entries.get(d.id) ?? `/g/${d.game_id}/workshop?draft=${d.id}`;

/** One Draft on a profile. One in a game that's been taken down keeps its title, with no link and no game named: there's no page to open. */
export function DraftRow({ d, data, children }: { d: TheirDraft; data: Standing | null; children?: React.ReactNode }) {
  const game = useGames().find((g) => g.id === d.game_id);
  const look = 'flex items-center gap-3 rounded-2xl bg-card-2 px-3 py-2 ring-1 ring-line', title = <span className="min-w-0 flex-1 truncate font-bold">{d.title}</span>;
  if (!game) return <li><span className={look}>{title}{children}</span></li>;
  return (
    <li>
      <Link href={draftHref(d, data)} className={look + ' hover:ring-ink'}>
        {title}<span className="shrink-0 text-xs text-muted">{game.shortTitle}</span>{children}
      </Link>
    </li>
  );
}

/** Everything a profile shows, read from the village's records (all of it is public). The third part says when it couldn't be read. */
export function useStanding(profileId: string | null | undefined) {
  const { key, again } = useTries(profileId);
  const [data, setData] = useState<Standing | null>(null);
  const [lost, setLost] = useState<string | null>(null);
  useEffect(() => {
    const db = browserClient();
    if (!db || !profileId) return;
    let cancelled = false;
    (async () => {
      const [d, n, p] = await Promise.all([
        twice(() => db.from('drafts').select('id, game_id, title, status, created_at, card_id, action').eq('author_id', profileId).order('created_at', { ascending: false }).limit(500)),
        twice(() => db.rpc('profile_counts', { who: profileId })),
        twice(() => db.from('profiles').select('hide_planted').eq('id', profileId).maybeSingle()),
      ]);
      if (cancelled) return;
      // Any of the three missing would say something untrue: no drafts, a lower title, or a count they chose to hide.
      if (d.error || p.error || (n.error && !notThere(n.error))) { setLost(key); return; }
      const drafts = (d.data ?? []) as TheirDraft[];
      const counts = (n.error ? null : n.data) as Pick<Standing, 'harvests' | 'weeks' | 'votes' | 'games'> & { drafts: number } | null;
      // Which published Drafts are still the live version in the app ("in season").
      const shipped = drafts.filter((x) => x.status === 'stable' && x.card_id);
      const live = new Set<string>();
      if (shipped.length) {
        const ptr = await twice(() => db.from('card_pointers').select('revision:card_revisions(draft_id)').eq('channel', 'stable').in('card_id', shipped.map((x) => x.card_id!)));
        for (const r of (ptr.data ?? []) as unknown as { revision: { draft_id: string | null } | null }[]) if (r.revision?.draft_id) live.add(r.revision.draft_id);
      }
      // Each published entry's place in the app, for the newest 60 (what the lists show).
      const entries = new Map<string, string>();
      const placed = shipped.filter((x) => x.action !== 'remove').slice(0, 60);
      if (placed.length) {
        const [cards, blocks] = await Promise.all([
          db.from('cards').select('id, block_key, slug').in('id', placed.map((x) => x.card_id!)),
          db.from('game_blocks').select('game_id, block_key, page_key, type').not('page_key', 'is', null).in('game_id', [...new Set(placed.map((x) => x.game_id))]),
        ]);
        const card = new Map(((cards.data ?? []) as { id: string; block_key: string; slug: string }[]).map((c) => [c.id, c]));
        const block = new Map(((blocks.data ?? []) as { game_id: string; block_key: string; page_key: string; type: string }[]).map((b) => [`${b.game_id}:${b.block_key}`, b]));
        for (const x of placed) {
          const c = card.get(x.card_id!), b = c && block.get(`${x.game_id}:${c.block_key}`);
          const href = c && b ? answerHref(x.game_id, { page: b.page_key, block: c.block_key, slug: c.slug, blockType: b.type } as AnswerPlace) : null;
          if (href) entries.set(x.id, href);
        }
      }
      // Until 20261219100000_profile_counts.sql is run: counted from what's loaded, as before.
      let totals = counts && { harvests: counts.harvests, total: counts.drafts, weeks: counts.weeks, votes: counts.votes, games: counts.games ?? {} };
      if (!totals) {
        const [v, c] = await Promise.all([
          db.from('draft_votes').select('created_at').eq('voter_id', profileId).limit(2000),
          db.from('chat_messages').select('created_at').eq('author_id', profileId).limit(2000),
        ]);
        const times = [...drafts.map((x) => x.created_at), ...((v.data ?? []) as { created_at: string }[]).map((x) => x.created_at), ...((c.data ?? []) as { created_at: string }[]).map((x) => x.created_at)];
        const games: Record<string, GameCounts> = {};
        for (const x of drafts) {
          const g = (games[x.game_id] ??= { harvests: 0, started: 0 });
          if (x.status === 'stable') g.harvests++;
          if (x.status !== 'removed') g.started++;
        }
        totals = { harvests: drafts.filter((x) => x.status === 'stable').length, total: drafts.length, weeks: activeWeeks(times), votes: v.data?.length ?? 0, games };
      }
      if (!cancelled) setData({ drafts, ...totals, live, hidePlanted: Boolean(p.data?.hide_planted), entries });
    })();
    return () => { cancelled = true; };
  }, [profileId, key]);
  return [data, setData, { failed: lost === key, again }] as const;
}

/** The two-part title (tenure plus role), with Keeper stars. */
export function titleOf(data: Standing | null) {
  const harvests = data?.harvests ?? 0;
  const role = standing(ROLE, harvests).now.name;
  return { harvests, role, title: `${standing(TENURE, data?.weeks ?? 0).now.name} ${role}`, stars: keeperStars(harvests) };
}

/** The title as an ink chip. Up to 3 Keeper stars are drawn; more read as one star and a count ("★ ×8"),
 *  so the chip never widens a phone's screen. */
export function TitleChip({ data, tip }: { data: Standing | null; tip: string }) {
  const { title, stars } = titleOf(data);
  return (
    <Tip text={tip}>
      <span className="inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full bg-ink px-3 py-1 text-sm font-bold text-white">
        <Sparkles size={14} className="text-signal" aria-hidden="true" /> {data ? title : '…'}
        {stars > 0 && (
          <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
            <span className="sr-only">, {stars} Keeper {stars === 1 ? 'star' : 'stars'}</span>
            {stars <= 3
              ? Array.from({ length: stars }, (_, i) => <Star key={i} size={12} aria-hidden="true" />)
              : <><Star size={12} aria-hidden="true" /><span aria-hidden="true" className="text-xs">×{stars}</span></>}
          </span>
        )}
      </span>
    </Tip>
  );
}

/**
 * One badge per game: an empty split outline before they start, gray once something is planted,
 * the game's color once harvested, glowing while in season. `planted` shows the count of Drafts
 * still waiting (left out when the villager hides it). `only` keeps just the games they've started.
 */
export function GameBadges({ data, planted, only = false, you = true }: { data: Standing | null; planted: boolean; only?: boolean; you?: boolean }) {
  const all = listed(useGames());
  const games = all.map((g) => {
    const counts = data?.games[g.id] ?? { harvests: 0, started: 0 };
    const isLive = Boolean(data?.drafts.some((d) => d.game_id === g.id && d.status === 'stable' && data.live.has(d.id)));
    const state = isLive ? 'In season' : counts.harvests ? 'Harvested' : counts.started ? 'Planted' : 'Not started';
    return { g, counts, isLive, state };
  }).filter((x) => !only || x.state !== 'Not started');
  if (!games.length) return null;
  const whose = you ? 'yours' : 'theirs';
  return (
    <ul className="grid gap-4 pt-2 sm:grid-cols-2">
      {games.map(({ g, counts, isLive, state }) => {
        const why = {
          'In season': `Something of ${whose} is live in the app right now.`,
          Harvested: `Something of ${whose} reached the app.`,
          Planted: `Suggestions of ${whose} are in the Workshop, waiting to reach the app.`,
          'Not started': 'Nothing added to this game yet.',
        }[state];
        const n = leaves(counts.harvests);
        return (
          <li key={g.id}>
            <Tip text={why}>
              <span className="flex w-full items-center gap-3 rounded-2xl bg-card-2 p-3 ring-1 ring-line">
                <Piece size={60} outline={state === 'Not started'} color={counts.harvests ? `var(--${g.hue})` : '#9aa0ad'}
                  style={isLive ? { filter: `drop-shadow(0 0 8px var(--${g.hue}))` } : undefined}>
                  {g.shortTitle.slice(0, 1)}
                </Piece>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{g.shortTitle}</span>
                  <span className="block text-xs text-muted">
                    {state}
                    {state === 'Planted' && planted && ` · Planted ${counts.started}`}
                  </span>
                </span>
                {n > 0 && (
                  <span className="flex gap-0.5" aria-label={`${n} of 4 leaves`}>
                    {Array.from({ length: 4 }, (_, i) => <Leaf key={i} size={14} className={i < n ? '' : 'opacity-25'} aria-hidden="true" />)}
                  </span>
                )}
              </span>
            </Tip>
          </li>
        );
      })}
    </ul>
  );
}
