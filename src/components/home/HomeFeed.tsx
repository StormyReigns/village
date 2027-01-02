'use client';

import { useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, EyeOff, MessageCircle, MessageCirclePlus, Send, SmilePlus } from 'lucide-react';
import { ago, carriesOn } from '@/app/g/[game]/workshop/chat/bits';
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
import { FEED, homeBuilds, messagesShown } from '@/lib/home-feed';
import { MostWanted } from './Asks';
import { PeekPiece } from './Square';
import { PostHolds } from './PostHolds';
import { sayVideos, wordsBeside } from '@/lib/post-holds';
import { signedOut } from '@/components/asked';
import { PostState } from '@/components/forum/PostVotes';
import { EntryHead } from './EntryHead';
import { useEntryChats } from './useEntryChats';
import { useFeed, type Batch } from './useFeed';
import { useBuildChats, useFeedPosts, type Inside } from './useFeedPosts';

/** A fresh build, as the strip shows it. `card`: its entry, whose chat it opens once it has one. */
export interface Built { id: string; card: string | null; game: string; page: string; at: string; href: string; name: string; words: string; path: string; look: PieceLook }

/** Room for the games at the left and Just built at the right (Build 92; globals.css, "home-wide"). */
const WIDE = '(min-width: 75rem)';
const onWide = (fn: () => void) => { const m = window.matchMedia(WIDE); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); };
const useWide = () => useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => false);

/** "What's happening" on the new home (Builds 37, 37b, 45 and 92, docs/home.md): conversations, each showing its latest words and a box to
 *  answer in, the busiest leading, more of them as the reader nears the end; and, smaller, what was just built: beside them on a wide screen, among
 *  them elsewhere. Which and in what order: src/lib/home-feed.ts.
 *  When it's quiet there's a way in to ask something, so it's never blank. Most wanted goes under Just built on a wide screen, and elsewhere after the
 *  first lot, with `links`, what a footer would have (HomeLinks.tsx), under it. */
export function HomeFeed({ builds, pins = [], links }: { builds: Built[]; pins?: number[]; links?: ReactNode }) {
  const all = useGames(), me = useMyId();
  // Only staff are given the made-up villagers' words: a moderator seeing the site as someone else isn't shown them.
  const asPlayer = useViewAsSetting() !== 'self';
  const { yours, ready } = useYourGames();
  const { posts, state } = usePosts('games', 'feed', true, asPlayer);
  const { chats: entryChats, ready: chatsIn } = useEntryChats(asPlayer);
  // Which games are yours, what's being said and the replies are settled first (in the browser), so rows don't change
  // places or grow under a finger.
  // Signed out it all comes in one answer, so what this device kept isn't shown first.
  const known = ready && chatsIn && (state !== 'loading' || (posts.length > 0 && !signedOut()));
  const mine = useMemo(() => yours.map((g) => g.id), [yours]), games = useMemo(() => listed(all), [all]);
  const ids = useMemo(() => games.map((g) => g.id), [games]);
  const { settled: dealt, first: rows, batches, quiet, over, failed, more } = useFeed({ posts, chats: entryChats, known, whole: state !== 'loading', pins, mine, games: ids, asPlayer });
  const strip = useMemo(() => (known ? homeBuilds(builds, mine, ids, rows.length) : []), [known, builds, mine, ids, rows.length]);
  const wide = useWide();
  const { inside, ready: read } = useFeedPosts(rows, asPlayer);
  const chats = useBuildChats(strip, asPlayer);
  // Signed out the page is only read: no live line, so no "3 here now" either.
  useWatchHere(signedOut() ? [] : [...rows, ...batches.flatMap((b) => b.posts)].map((p) => p.place));
  const settled = dealt && read;
  const name = (id: string) => all.find((g) => g.id === id)?.shortTitle ?? id;
  const asks = quiet ? [...yours, ...games.filter((g) => !mine.includes(g.id))].slice(0, FEED.asks) : [];
  if (settled && !rows.length && !asks.length && !strip.length) return null;
  const card = (p: Post, held?: Inside, leads = false) => {
    const gameId = (p.place as { game: string }).game;
    return <ChatCard key={p.thread} post={p} game={name(gameId)} gameId={gameId} me={me} inside={held} leads={leads} />;
  };
  const built = strip.length > 0 && (
    <section aria-labelledby="built" className={wide ? undefined : 'my-1.5'} data-built={wide ? 'side' : 'among'}>
      <h3 id="built" className="mb-1.5 text-sm font-bold text-muted">Just built</h3>
      {wide ? <ul className="grid gap-2">{strip.map((b) => <BuiltCard key={b.id} built={b} chat={chats.get(b.id) ?? 0} />)}</ul> : (
        <ScrollRow label="Just built">
          <ul className="flex w-max gap-2 p-0.5">{strip.map((b) => <BuiltCard key={b.id} built={b} chat={chats.get(b.id) ?? 0} />)}</ul>
        </ScrollRow>
      )}
    </section>
  );
  return (
    <section aria-labelledby="happening" className="relative mt-6" data-home-feed>
      <h2 id="happening" className="font-display text-xl leading-tight">What&apos;s happening</h2>
      {!settled ? (
        <div role="status" aria-label="Loading what's happening" className="mt-2 grid gap-2.5">
          {['h-80', 'h-52', 'h-52'].map((h, i) => <div key={i} className={'surface shimmer rounded-2xl ' + h} />)}
        </div>
      ) : (
        <>
          <ul aria-label="Conversations" className="mt-2 grid grid-cols-1 gap-2.5">
            {rows.slice(0, FEED.builtAfter).map((p, i) => card(p, inside.get(p.thread), i === 0))}
            {!wide && built && <li className="min-w-0">{built}</li>}
            {rows.slice(FEED.builtAfter).map((p) => card(p, inside.get(p.thread)))}
            {!wide && <li className="empty:hidden"><MostWanted /></li>}
            {!wide && links && <li>{links}</li>}
            {batches.map((b) => <More key={b.posts[0]?.thread ?? 'gone'} batch={b} asPlayer={asPlayer} card={card} />)}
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
          <FeedEnd over={over} failed={failed} more={more} none={!rows.length} />
          {wide && <div className="home-right"><div className="home-side">{built}<MostWanted beside /></div></div>}
        </>
      )}
    </section>
  );
}

/** What came as the reader neared the end: drawn whole, then kept up with like the first ones. */
function More({ batch: b, asPlayer, card }: { batch: Batch; asPlayer: boolean; card: (p: Post, held?: Inside) => React.ReactNode }) {
  const { inside } = useFeedPosts(b.posts, asPlayer, b.inside);
  return b.posts.map((p) => card(p, inside.get(p.thread)));
}

/** How far ahead of the reader the next ones are asked for: about two phone screens. */
const AHEAD_PX = 1800;

/** The end of what's drawn. While there's more it's two cards on their way, and nearing it brings them; then it says that's all. */
function FeedEnd({ over, failed, more, none }: { over: boolean; failed: boolean; more: () => void; none: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  // Watched afresh after each lot, so one that's too short to reach past the screen brings the next.
  useEffect(() => {
    if (over || failed || !end.current) return;
    const io = new IntersectionObserver((seen) => { if (seen.at(-1)!.isIntersecting) more(); }, { rootMargin: `0px 0px ${AHEAD_PX}px` });
    io.observe(end.current);
    return () => io.disconnect();
  }, [over, failed, more]);
  if (failed) return <p data-feed-end="failed" className="mt-4 text-center text-sm text-muted">The next ones didn&apos;t come. <button type="button" onClick={more} className="tap font-bold text-ink underline">Try again</button></p>;
  if (!over) return <div ref={end} data-feed-end="more" role="status" aria-label="Loading more conversations" className="mt-2.5 grid gap-2.5">{[0, 1].map((i) => <div key={i} className="surface shimmer h-52 rounded-2xl" />)}</div>;
  return (
    <p data-feed-end="over" className="mt-3 text-center text-sm text-muted">
      {!none && <>That&apos;s every conversation for now. </>}
      <Link href={forumsHref()} className="inline-flex items-center gap-1 rounded-full py-2.5 font-bold text-ink hover:underline">Go to the forums <ArrowRight size={15} aria-hidden="true" /></Link>
    </p>
  );
}

/** The title's link covers its whole card; a reply and the reply field sit above it. */
const cover = 'after:absolute after:inset-0 after:rounded-2xl';

/** The post's own words, without what's drawn beside them. */
const wordsOf = (p: Post, hold: Inside['hold']) => sayVideos(withoutOwnLinks(plainRefs(wordsBeside(p.rest, hold), refLabel, () => 'someone'), ownHosts()).trim());

/**
 * A conversation, read as one (Build 45): where it lives and who's talking, its title, the latest things said in it as the
 * chat shows them, the newest at the bottom, and a box to answer in. The box is the way into the chat, at its newest
 * message with the keyboard up; the rest of the card opens it where docs/forums.md, "Reading", says. `leads`: the busiest,
 * a little larger, with more said. What the post holds is drawn under its title in every card (PostHolds.tsx). An entry's own
 * chat (Build 93) is the same card, named after the entry with its picture, and starts at the poll or picture it's here for.
 */
function ChatCard({ post: p, game, gameId, me, inside, leads }: { post: Post; game: string; gameId: string; me: string | null | undefined; inside?: Inside; leads: boolean }) {
  const place = gamePlace(gameId), here = useHereLine(place);
  // Nothing inside a spoiler post shows here.
  const held = p.spoiler ? undefined : inside, { hold, said = [], people = [] } = held ?? {};
  const words = p.spoiler ? 'Spoilers inside' : wordsOf(p, hold);
  const talk = [...(words && !p.entry ? [{ id: p.id, author: p.author, createdAt: p.at, line: words }] : []), ...said].slice(-messagesShown(leads, people.length, Boolean(hold)));
  const title = <h3 className={'break-words font-display leading-tight ' + (leads ? 'text-lg' : 'text-base')}><Link href={forumHref(p.place, { chat: p.thread })} className={cover}>{p.title}</Link></h3>;
  const say = p.entry && (words || (hold?.kind === 'poll' ? 'A poll in the chat' : 'A picture in the chat'));
  const holds = forumHref(p.place, { chat: p.thread, ...(p.entry && { msg: p.id }) });
  return (
    <li data-feed-row="thread" data-entry-chat={p.entry ? '' : undefined} data-leads={leads ? '' : undefined} className={'surface relative rounded-2xl hover:ring-1 hover:ring-ink ' + (leads ? 'p-4' : 'p-3.5')}>
      <p className="mb-1 flex h-5 items-center gap-2 text-xs text-muted">
        <span className="min-w-0 truncate font-bold">{(p.entry ? [game, p.entry.page] : whereSaid(p.place, game, p.topic)).join(' › ')}</span>
        {here && <span data-here-now className="shrink-0 font-bold text-leaf">{here}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          <LiveDot at={p.lastAt} />
          {people.length ? <Talking people={people} /> : <time dateTime={p.lastAt}>{ago(p.lastAt)}</time>}
        </span>
      </p>
      {say ? <EntryHead at={{ game: gameId, key: p.thread }} known={held?.entry} title={title} say={say} /> : (talk.length > 0 || hold) && title}
      {held && <PostHolds inside={held} title={say ?? p.title} href={holds} />}
      {(talk.length > 0 || (!hold && !say)) && <ul aria-label="Latest messages" className="mt-2 grid grid-cols-1 gap-1">
        {talk.map((m, i) => (
          <Bubble key={m.id} who={m.author} own={m.author.id === me} place={place} grouped={carriesOn(talk[i - 1], m)} href={m.id === p.id ? undefined : forumHref(p.place, { chat: p.thread, msg: m.id })}>
            {/* The newest has room; the ones before it are a line each in the smaller cards. */}
            <span className={(leads || i === talk.length - 1 ? 'line-clamp-2' : 'line-clamp-1') + ' break-words' + (p.spoiler ? ' text-muted' : '')}>{p.spoiler && <EyeOff size={13} className="mr-1 inline -translate-y-px" aria-hidden="true" />}{m.line}</span>
          </Bubble>
        ))}
        {/* It said nothing but its title: that's its opening message. */}
        {!talk.length && <Bubble who={p.author} own={p.author.id === me} place={place}>{title}</Bubble>}
      </ul>}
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
    <li data-feed-row="build" className="w-56 min-[75rem]:w-full">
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
