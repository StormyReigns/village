'use client';

import { useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ago } from '@/app/g/[game]/workshop/chat/bits';
import { listed } from '@/data/games';
import { Avatar } from '@/components/Avatar';
import { useGames } from '@/components/GamesProvider';
import { useHereLine, useWatchHere } from '@/components/forum/here';
import { LiveDot } from '@/components/forum/LiveDot';
import { usePosts, type Post } from '@/components/forum/usePosts';
import { useYourGames } from '@/components/forum/useYourGames';
import { SITE } from '@/lib/chat-data';
import { crumbs, forumHref, forumPath } from '@/lib/forum';
import type { PieceLook } from '@/lib/home';
import { homeFeed } from '@/lib/home-feed';
import { PeekPiece } from './Square';

/** A fresh build, as the feed shows it: "Anna: HP growth 45 to 50", under it "Fortune's Weave › Units · by <builder>". */
export interface Build { id: string; game: string; at: string; href: string; look: PieceLook; words: string; path: string; by: string }

/** "What's happening" on the new home (Build 37, docs/home.md): busy threads and fresh builds, live, each opening where it
 *  lives. Which and in what order: src/lib/home-feed.ts. With neither, it isn't there. */
export function HomeFeed({ builds }: { builds: Build[] }) {
  const all = useGames();
  const { yours, ready } = useYourGames();
  const { posts, state } = usePosts('games', 'feed');
  // Which games are yours and what's being said are settled first (in the browser), so rows don't change places under a
  // finger.
  const settled = ready && (state !== 'loading' || posts.length > 0);
  const rows = useMemo(() => (settled ? homeFeed(posts, builds, yours.map((g) => g.id), listed(all).map((g) => g.id)) : []), [settled, posts, builds, yours, all]);
  useWatchHere(rows.filter((r) => r.kind === 'thread').map((r) => r.game));
  if (settled ? !rows.length : !builds.length) return null;
  const name = (id: string) => all.find((g) => g.id === id)?.shortTitle ?? id;
  return (
    <section aria-labelledby="happening" className="mt-6" data-home-feed>
      <h2 id="happening" className="font-display text-xl leading-tight">What&apos;s happening</h2>
      {!settled ? (
        <div role="status" aria-label="Loading what's happening" className="surface mt-2 divide-y divide-line overflow-hidden rounded-2xl">
          {builds.slice(0, 10).map((b) => <div key={b.id} className="flex h-[60px] items-center gap-3 px-3"><span className="size-9 animate-pulse rounded-full bg-card-2 motion-reduce:animate-none" /><span className="h-4 w-2/3 animate-pulse rounded bg-card-2 motion-reduce:animate-none" /></div>)}
        </div>
      ) : (
        <ul className="surface mt-2 divide-y divide-line overflow-hidden rounded-2xl">
          {rows.map((r) => (r.kind === 'thread' ? <Thread key={r.item.thread} post={r.item} game={name(r.game)} gameId={r.game} /> : (
            <Row key={r.item.id} kind="build" href={r.item.href} at={r.item.at} icon={<PeekPiece look={r.item.look} size={36} />}
              title={r.item.words} path={r.item.path} more={`by ${r.item.by}`} />
          )))}
        </ul>
      )}
      <Link href={forumPath(SITE)} className="mt-1 inline-flex items-center gap-1 rounded-full px-1 py-2.5 text-sm font-bold hover:underline">
        More in the forums <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </section>
  );
}

function Thread({ post: p, game, gameId }: { post: Post; game: string; gameId: string }) {
  const here = useHereLine({ scope: 'game', game: gameId });
  return (
    <Row kind="thread" href={forumHref(p.place, { chat: p.thread })} at={p.lastAt} icon={<Avatar name={p.author.name} url={p.author.avatarUrl} size={36} />}
      title={p.title} path={crumbs(p.place, game, p.topic).slice(1).map((c) => c.label).join(' › ')} dot={<LiveDot at={p.lastAt} />}
      more={p.replies > 0 && `${p.replies} ${p.replies === 1 ? 'reply' : 'replies'}`} here={here} />
  );
}

/** One line, and where it is under it. */
function Row({ kind, href, icon, title, path, more, here, dot, at }: {
  kind: 'thread' | 'build'; href: string; icon: ReactNode; title: string; path: string; more?: ReactNode; here?: string; dot?: ReactNode; at: string;
}) {
  return (
    <li>
      <Link href={href} data-feed-row={kind} className="flex h-[60px] items-center gap-3 px-3 hover:bg-card-2 focus-visible:-outline-offset-2">
        <span className="grid w-9 shrink-0 place-items-center">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold leading-snug">{title}</span>
          <span className="flex min-w-0 gap-1 text-xs text-muted">
            <span className="truncate">{path}</span>
            {/* On a phone, who's there now takes its place: where the row lives comes first. */}
            {more && <span className={'max-w-[45%] shrink-0 truncate' + (here ? ' max-sm:hidden' : '')}>· {more}</span>}
            {here && <span data-here-now className="shrink-0 font-bold text-leaf">· {here}</span>}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-xs text-muted">{dot}<time dateTime={at}>{ago(at)}</time></span>
      </Link>
    </li>
  );
}
