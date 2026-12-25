'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, EyeOff, Flame, MessageCircle, MessageCirclePlus, SmilePlus } from 'lucide-react';
import { ago } from '@/app/g/[game]/workshop/chat/bits';
import { Picture } from '@/app/g/[game]/workshop/chat/Picture';
import { listed } from '@/data/games';
import { Avatar } from '@/components/Avatar';
import { BuilderName } from '@/components/BuilderName';
import { useGames } from '@/components/GamesProvider';
import { ScrollRow } from '@/components/ScrollRow';
import { useHereLine, useWatchHere } from '@/components/forum/here';
import { refLabel } from '@/components/forum/linked';
import { LiveDot } from '@/components/forum/LiveDot';
import { usePosts, type Post } from '@/components/forum/usePosts';
import { useYourGames } from '@/components/forum/useYourGames';
import { SITE } from '@/lib/chat-data';
import { crumbs, forumHref, forumPath } from '@/lib/forum';
import { ownHosts, withoutOwnLinks } from '@/lib/links';
import { plainRefs } from '@/lib/refs';
import type { PieceLook } from '@/lib/home';
import { FEED, homeBuilds, homeChat } from '@/lib/home-feed';
import { PeekPiece } from './Square';
import { PostState } from '@/components/forum/PostVotes';
import { useBuildChats, useFeedPosts, type Inside } from './useFeedPosts';

/** A fresh build, as the strip shows it. `card`: its entry, whose chat it opens once it has one. */
export interface Built { id: string; card: string | null; game: string; page: string; at: string; href: string; name: string; words: string; path: string; look: PieceLook }

/** "What's happening" on the new home (Builds 37 and 37b, docs/home.md): conversation, the first one readable without opening it,
 *  each opening its chat where Build 38 says; then, smaller, what was just built. Which and in what order: src/lib/home-feed.ts.
 *  When it's quiet there's a way in to ask something, so it's never blank. */
export function HomeFeed({ builds, pins = [] }: { builds: Built[]; pins?: number[] }) {
  const all = useGames();
  const { yours, ready } = useYourGames();
  const { posts, state } = usePosts('games', 'feed', true);
  // Which games are yours, what's being said and the replies are settled first (in the browser), so rows don't change
  // places or grow under a finger.
  const known = ready && (state !== 'loading' || posts.length > 0);
  const mine = useMemo(() => yours.map((g) => g.id), [yours]), games = useMemo(() => listed(all), [all]);
  const { rows, quiet } = useMemo(() => (known ? homeChat(posts, pins, mine, games.map((g) => g.id)) : { rows: [], quiet: false }), [known, posts, pins, mine, games]);
  const strip = useMemo(() => (known ? homeBuilds(builds, mine, games.map((g) => g.id), rows.length) : []), [known, builds, mine, games, rows.length]);
  const { inside, ready: read } = useFeedPosts(rows);
  const chats = useBuildChats(strip);
  useWatchHere(rows.flatMap((p) => (p.place.scope === 'game' ? [p.place.game] : [])));
  const settled = known && read;
  const name = (id: string) => all.find((g) => g.id === id)?.shortTitle ?? id;
  const asks = quiet ? [...yours, ...games.filter((g) => !mine.includes(g.id))].slice(0, FEED.asks) : [];
  if (settled && !rows.length && !asks.length && !strip.length) return null;
  return (
    <section aria-labelledby="happening" className="mt-6" data-home-feed>
      <h2 id="happening" className="font-display text-xl leading-tight">What&apos;s happening</h2>
      {!settled ? (
        <div role="status" aria-label="Loading what's happening" className="mt-2 grid gap-2.5">
          {['h-56', 'h-28', 'h-28'].map((h, i) => <div key={i} className={'surface animate-pulse rounded-2xl motion-reduce:animate-none ' + h} />)}
        </div>
      ) : (
        <>
          <ul aria-label="Conversations" className="mt-2 grid grid-cols-1 gap-2.5">
            {rows.map((p, i) => {
              const gameId = (p.place as { game: string }).game, more = { post: p, game: name(gameId), gameId, inside: inside.get(p.thread) };
              return i === 0 ? <PostCard key={p.thread} {...more} /> : <PostRow key={p.thread} {...more} />;
            })}
          </ul>
          {asks.length > 0 && (
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {asks.map((g) => (
                <Link key={g.id} href={forumHref({ scope: 'game', game: g.id }, { topic: 'help', write: true })} data-feed-ask={g.id}
                  className="surface flex min-h-12 items-center gap-2.5 rounded-2xl px-3.5 py-2 text-sm font-bold hover:ring-1 hover:ring-ink">
                  <MessageCirclePlus size={20} className="shrink-0" aria-hidden="true" /><span className="min-w-0">Ask something about {g.shortTitle}</span>
                </Link>
              ))}
            </div>
          )}
          <Link href={forumPath(SITE)} className="mt-1 inline-flex items-center gap-1 rounded-full px-1 py-2.5 text-sm font-bold hover:underline">
            More in the forums <ArrowRight size={15} aria-hidden="true" />
          </Link>
          {strip.length > 0 && (
            <section aria-labelledby="built" className="mt-4">
              <h3 id="built" className="mb-1.5 text-sm font-bold text-muted">Just built</h3>
              <ScrollRow label="Just built">
                <ul className="flex w-max gap-2 p-0.5">{strip.map((b) => <BuiltCard key={b.id} built={b} chat={chats.get(b.id) ?? 0} />)}</ul>
              </ScrollRow>
            </section>
          )}
        </>
      )}
    </section>
  );
}

const card = 'surface relative rounded-2xl p-3.5 hover:ring-1 hover:ring-ink sm:p-4';
/** The title's link covers its whole card; links inside (a reply, an entry) sit above it. */
const cover = 'after:absolute after:inset-0 after:rounded-2xl';

interface Shown { post: Post; game: string; gameId: string; inside?: Inside }
const wordsOf = (p: Post) => (p.spoiler ? '' : withoutOwnLinks(plainRefs(p.rest, refLabel, () => 'someone'), ownHosts()).trim());

/** Where it lives, who's there now, and when it was last spoken in. */
function Top({ post: p, game, gameId }: Shown) {
  const here = useHereLine({ scope: 'game', game: gameId });
  return (
    <p className="flex items-center gap-2 text-xs text-muted">
      <span className="min-w-0 truncate font-bold">{crumbs(p.place, game, p.topic).slice(1).map((c) => c.label).join(' › ')}</span>
      {here && <span data-here-now className="shrink-0 font-bold text-leaf">{here}</span>}
      <span className="ml-auto flex shrink-0 items-center gap-1.5"><LiveDot at={p.lastAt} /><time dateTime={p.lastAt}>{ago(p.lastAt)}</time></span>
    </p>
  );
}
const Title = ({ post: p }: { post: Post }) => (
  <h3 className="mt-1 break-words font-display text-lg leading-tight"><Link href={forumHref(p.place, { chat: p.thread })} className={cover}>{p.title}</Link></h3>
);

/** A conversation in a few lines: its title, and the latest thing said in it. */
function PostRow(shown: Shown) {
  const { post: p, inside } = shown;
  const last = inside?.replies.at(-1)?.reply, who = last?.author ?? p.author;
  const line = last?.line ?? (p.spoiler ? 'Spoilers inside' : wordsOf(p).split('\n')[0]);
  return (
    <li data-feed-row="thread" className={card}>
      <Top {...shown} />
      <Title post={p} />
      <p className="mt-1.5 flex items-center gap-1.5 text-sm">
        <Avatar name={who.name} url={who.avatarUrl} size={20} />
        <span data-feed-reply={last ? 'new' : undefined} className="min-w-0 flex-1 truncate"><b className="text-muted"><BuilderName person={who} link={false} marks={false} /></b> {line}</span>
        <PostState post={p} />
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-muted">
          {p.replies ? <><MessageCircle size={13} aria-hidden="true" /> {p.replies}<span className="sr-only">{p.replies === 1 ? ' reply' : ' replies'}</span></> : <span className="text-ink">Be the first to reply</span>}
        </span>
      </p>
    </li>
  );
}

/** The one on top, readable without opening it. */
function PostCard(shown: Shown) {
  const { post: p, inside } = shown;
  const words = wordsOf(p);
  const { picture, poll = [], replies = [] } = inside ?? {};
  return (
    <li data-feed-row="thread" className={card}>
      <Top {...shown} />
      <Title post={p} />
      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Avatar name={p.author.name} url={p.author.avatarUrl} size={18} /><BuilderName person={p.author} link={false} /></p>
      {p.spoiler ? <p className="mt-2 inline-flex items-center gap-1 text-sm text-muted"><EyeOff size={13} aria-hidden="true" /> Spoilers inside</p>
        : words && <p className="mt-2 line-clamp-3 whitespace-pre-line break-words text-[15px] leading-snug">{words}</p>}
      {picture && (
        <span className="relative mt-2.5 block max-h-72 overflow-hidden rounded-xl bg-card-2" style={{ aspectRatio: picture.w && picture.h ? Math.max(1.2, picture.w / picture.h) : 1.6 }}>
          <Picture a={picture} px={720} alt={`Picture shared by ${p.author.name}`} className="size-full object-cover" />
        </span>
      )}
      {poll.length > 0 && <span className="mt-2.5 flex flex-wrap gap-1.5">{poll.slice(0, 4).map((o, i) => <span key={i} className="max-w-full truncate rounded-full bg-card-2 px-3 py-1 text-sm font-bold">{o}</span>)}</span>}
      {replies.length > 0 && (
        <ul aria-label="Replies" className="relative mt-3 grid grid-cols-1 gap-1.5">
          {replies.map(({ reply: r, top }) => (
            <li key={r.id}>
              <Link href={forumHref(p.place, { chat: p.thread, msg: r.id })} data-feed-reply={top ? 'top' : 'new'} className="flex gap-2 rounded-xl bg-card-2 px-2.5 py-2 text-sm hover:ring-1 hover:ring-line">
                <Avatar name={r.author.name} url={r.author.avatarUrl} size={22} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-xs text-muted">
                    <BuilderName person={r.author} link={false} />
                    {top && <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-ink"><Flame size={12} aria-hidden="true" /> Top reply</span>}
                    <time dateTime={r.at} className="ml-auto shrink-0">{ago(r.at)}</time>
                  </span>
                  <span className="line-clamp-2 break-words leading-snug">{r.line}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2.5 flex items-center gap-3 text-xs font-bold text-muted">
        <PostState post={p} />
        {p.replies ? <span className="inline-flex items-center gap-1"><MessageCircle size={13} aria-hidden="true" /> {p.replies} {p.replies === 1 ? 'reply' : 'replies'}</span> : <span className="text-ink">Be the first to reply</span>}
        {p.reactions > 0 && <span className="inline-flex items-center gap-1"><SmilePlus size={13} aria-hidden="true" /> {p.reactions}<span className="sr-only"> reactions</span></span>}
      </p>
    </li>
  );
}

/** A fresh build: small, and once people are talking about it, a way into that talk. */
function BuiltCard({ built: b, chat }: { built: Built; chat: number }) {
  return (
    <li data-feed-row="build" className="w-56">
      <Link href={chat && b.card ? forumHref({ scope: 'game', game: b.game }, { chat: `card:${b.card}` }) : b.href}
        className="surface flex h-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs hover:ring-1 hover:ring-ink">
        <PeekPiece look={b.look} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold leading-snug">{b.name}</span>
          <span className="block truncate text-muted">{b.words}</span>
          <span className="flex items-center gap-1.5 text-muted">
            <span className="min-w-0 truncate">{b.path}</span>
            {chat > 0 && <b data-build-chat className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-ink"><MessageCircle size={12} aria-hidden="true" /> {chat}<span className="sr-only">{chat === 1 ? ' message' : ' messages'}</span></b>}
          </span>
        </span>
      </Link>
    </li>
  );
}
