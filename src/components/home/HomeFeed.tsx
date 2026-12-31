'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, EyeOff, MessageCircle, MessageCirclePlus, Send, SmilePlus } from 'lucide-react';
import { ago, carriesOn } from '@/app/g/[game]/workshop/chat/bits';
import { Picture } from '@/app/g/[game]/workshop/chat/Picture';
import { listed } from '@/data/games';
import { Avatar } from '@/components/Avatar';
import { useViewAsSetting } from '@/components/viewAs';
import { useMyId } from '@/components/chat/badge';
import { Bubble } from '@/components/chat/Bubble';
import { replyNow } from '@/components/chat/reply-now';
import { useGames } from '@/components/GamesProvider';
import { ScrollRow } from '@/components/ScrollRow';
import { useHereLine, useWatchHere } from '@/components/forum/here';
import { refLabel } from '@/components/forum/linked';
import { LiveDot } from '@/components/forum/LiveDot';
import { usePosts, type Person, type Post } from '@/components/forum/usePosts';
import { useYourGames } from '@/components/forum/useYourGames';
import { gamePlace } from '@/lib/chat-data';
import { chatId } from '@/lib/chat-trail';
import { forumHref, forumsHref, whereSaid } from '@/lib/forum';
import { ownHosts, withoutOwnLinks } from '@/lib/links';
import { plainRefs } from '@/lib/refs';
import type { PieceLook } from '@/lib/home';
import { FEED, homeBuilds, homeChat, messagesShown } from '@/lib/home-feed';
import { PeekPiece } from './Square';
import { PostState } from '@/components/forum/PostVotes';
import { useBuildChats, useFeedPosts, type Inside } from './useFeedPosts';

/** A fresh build, as the strip shows it. `card`: its entry, whose chat it opens once it has one. */
export interface Built { id: string; card: string | null; game: string; page: string; at: string; href: string; name: string; words: string; path: string; look: PieceLook }

/** "What's happening" on the new home (Builds 37, 37b and 45, docs/home.md): conversations, each showing its latest words and a box to
 *  answer in, the busiest leading; then, smaller, what was just built. Which and in what order: src/lib/home-feed.ts.
 *  When it's quiet there's a way in to ask something, so it's never blank. */
export function HomeFeed({ builds, pins = [] }: { builds: Built[]; pins?: number[] }) {
  const all = useGames(), me = useMyId();
  // Only staff are given the made-up villagers' words: a moderator seeing the site as someone else isn't shown them.
  const asPlayer = useViewAsSetting() !== 'self';
  const { yours, ready } = useYourGames();
  const { posts, state } = usePosts('games', 'feed', true, asPlayer);
  // Which games are yours, what's being said and the replies are settled first (in the browser), so rows don't change
  // places or grow under a finger.
  const known = ready && (state !== 'loading' || posts.length > 0);
  const mine = useMemo(() => yours.map((g) => g.id), [yours]), games = useMemo(() => listed(all), [all]);
  const { rows, quiet } = useMemo(() => (known ? homeChat(posts, pins, mine, games.map((g) => g.id)) : { rows: [], quiet: false }), [known, posts, pins, mine, games]);
  const strip = useMemo(() => (known ? homeBuilds(builds, mine, games.map((g) => g.id), rows.length) : []), [known, builds, mine, games, rows.length]);
  const { inside, ready: read } = useFeedPosts(rows, asPlayer);
  const chats = useBuildChats(strip, asPlayer);
  useWatchHere(rows.map((p) => p.place));
  const settled = known && read;
  const name = (id: string) => all.find((g) => g.id === id)?.shortTitle ?? id;
  const asks = quiet ? [...yours, ...games.filter((g) => !mine.includes(g.id))].slice(0, FEED.asks) : [];
  if (settled && !rows.length && !asks.length && !strip.length) return null;
  return (
    <section aria-labelledby="happening" className="mt-6" data-home-feed>
      <h2 id="happening" className="font-display text-xl leading-tight">What&apos;s happening</h2>
      {!settled ? (
        <div role="status" aria-label="Loading what's happening" className="mt-2 grid gap-2.5">
          {['h-80', 'h-52', 'h-52'].map((h, i) => <div key={i} className={'surface shimmer rounded-2xl ' + h} />)}
        </div>
      ) : (
        <>
          <ul aria-label="Conversations" className="mt-2 grid grid-cols-1 gap-2.5">
            {rows.map((p, i) => {
              const gameId = (p.place as { game: string }).game;
              return <ChatCard key={p.thread} post={p} game={name(gameId)} gameId={gameId} me={me} inside={inside.get(p.thread)} leads={i === 0} />;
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
          <Link href={forumsHref()} className="mt-1 inline-flex items-center gap-1 rounded-full px-1 py-2.5 text-sm font-bold hover:underline">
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

/** The title's link covers its whole card; a reply and the reply field sit above it. */
const cover = 'after:absolute after:inset-0 after:rounded-2xl';

const wordsOf = (p: Post) => withoutOwnLinks(plainRefs(p.rest, refLabel, () => 'someone'), ownHosts()).trim();

/**
 * A conversation, read as one (Build 45): where it lives and who's talking, its title, the latest things said in it as the
 * chat shows them, the newest at the bottom, and a box to answer in. The box is the way into the chat, at its newest
 * message with the keyboard up; the rest of the card opens it where docs/forums.md, "Reading", says. `leads`: the busiest,
 * a little larger, with more said and its picture or poll.
 */
function ChatCard({ post: p, game, gameId, me, inside, leads }: { post: Post; game: string; gameId: string; me: string | null | undefined; inside?: Inside; leads: boolean }) {
  const place = gamePlace(gameId), here = useHereLine(place);
  // Nothing inside a spoiler post shows here.
  const { picture = null, poll = [], said = [], people = [] } = (p.spoiler ? undefined : inside) ?? {};
  const words = p.spoiler ? 'Spoilers inside' : wordsOf(p) || (picture ? 'A picture' : poll.length ? 'A poll' : '');
  const talk = [...(words ? [{ id: p.id, author: p.author, createdAt: p.at, line: words }] : []), ...said].slice(-messagesShown(leads, people.length));
  const title = <h3 className={'break-words font-display leading-tight ' + (leads ? 'text-lg' : 'text-base')}><Link href={forumHref(p.place, { chat: p.thread })} className={cover}>{p.title}</Link></h3>;
  return (
    <li data-feed-row="thread" data-leads={leads ? '' : undefined} className={'surface relative rounded-2xl hover:ring-1 hover:ring-ink ' + (leads ? 'p-4' : 'p-3.5')}>
      <p className="mb-1 flex h-5 items-center gap-2 text-xs text-muted">
        <span className="min-w-0 truncate font-bold">{whereSaid(p.place, game, p.topic).join(' › ')}</span>
        {here && <span data-here-now className="shrink-0 font-bold text-leaf">{here}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          <LiveDot at={p.lastAt} />
          {people.length ? <Talking people={people} /> : <time dateTime={p.lastAt}>{ago(p.lastAt)}</time>}
        </span>
      </p>
      {talk.length > 0 && title}
      {leads && picture && (
        <span className="relative mt-2 block max-h-40 overflow-hidden rounded-xl bg-card-2" style={{ aspectRatio: picture.w && picture.h ? Math.max(1.2, picture.w / picture.h) : 1.6 }}>
          <Picture a={picture} px={720} alt={`Picture shared by ${p.author.name}`} className="size-full object-cover" />
        </span>
      )}
      {leads && poll.length > 0 && <span className="mt-2 flex flex-wrap gap-1.5">{poll.slice(0, 4).map((o, i) => <span key={i} className="max-w-full truncate rounded-full bg-card-2 px-3 py-1 text-sm font-bold">{o}</span>)}</span>}
      <ul aria-label="Latest messages" className="mt-2 grid grid-cols-1 gap-1">
        {talk.map((m, i) => (
          <Bubble key={m.id} who={m.author} own={m.author.id === me} place={place} grouped={carriesOn(talk[i - 1], m)} href={m.id === p.id ? undefined : forumHref(p.place, { chat: p.thread, msg: m.id })}>
            {/* The newest has room; the ones before it are a line each in the smaller cards. */}
            <span className={(leads || i === talk.length - 1 ? 'line-clamp-2' : 'line-clamp-1') + ' break-words' + (p.spoiler ? ' text-muted' : '')}>{p.spoiler && <EyeOff size={13} className="mr-1 inline -translate-y-px" aria-hidden="true" />}{m.line}</span>
          </Bubble>
        ))}
        {/* It said nothing but its title: that's its opening message. */}
        {!talk.length && <Bubble who={p.author} own={p.author.id === me} place={place}>{title}</Bubble>}
      </ul>
      <div className="mt-2.5 flex items-center gap-3 text-xs font-bold text-muted">
        {/* The chat's own small reply box to look at, and a link: typing happens in the chat. */}
        <Link href={forumHref(p.place, { chat: p.thread })} data-feed-write aria-label={`Reply in ${p.title}`}
          onClick={(e) => { if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) replyNow(chatId(gameId, p.thread), me === null); }}
          className="tap flex h-9 min-w-0 flex-1 cursor-text items-center rounded-[1.25rem] bg-card p-1 pl-3.5 text-sm font-normal ring-1 ring-line hover:ring-ink">
          <span className="min-w-0 flex-1 truncate">{p.replies ? 'Reply…' : 'Say something first…'}</span>
          <span className="btn-primary grid size-7 shrink-0 place-items-center rounded-full opacity-50" aria-hidden="true"><Send size={14} /></span>
        </Link>
        <PostState post={p} />
        {p.replies > 0 && <span className="inline-flex shrink-0 items-center gap-1"><MessageCircle size={13} aria-hidden="true" /> {p.replies}<span className="sr-only">{p.replies === 1 ? ' reply' : ' replies'}</span></span>}
        {leads && p.reactions > 0 && <span className="inline-flex shrink-0 items-center gap-1"><SmilePlus size={13} aria-hidden="true" /> {p.reactions}<span className="sr-only"> reactions</span></span>}
      </div>
    </li>
  );
}

/** The faces of those who spoke in the last day, the latest in front, and how many they are. */
function Talking({ people }: { people: Person[] }) {
  return (
    <span data-talking className="inline-flex items-center gap-1.5 font-bold text-ink">
      <span className="flex" aria-hidden="true">{people.slice(0, 3).map((who, i) => <span key={who.id} style={{ zIndex: 3 - i }} className={'relative rounded-full ring-2 ring-card' + (i ? ' -ml-1.5' : '')}><Avatar name={who.name} url={who.avatarUrl} size={20} /></span>)}</span>
      {people.length} talking
    </span>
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
