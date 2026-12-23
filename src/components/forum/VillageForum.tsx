'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { listed, type Game } from '@/data/games';
import { initials } from '@/components/app/entries';
import { useGames } from '@/components/GamesProvider';
import { RECENT_GAMES } from '@/components/home/RememberGame';
import { Piece } from '@/components/Piece';
import { ScrollRow } from '@/components/ScrollRow';
import { useVillager } from '@/components/useVillager';
import { browserClient } from '@/lib/supabase/browser';
import { isPostThread, SITE, TALK } from '@/lib/chat-data';
import { pictureFolder, crumbs, emptyLine, forumHref, forumPath, rising } from '@/lib/forum';
import { ChatLinks, useThreads } from '@/app/g/[game]/workshop/chat/Chat';
import { ChatHeader } from './ChatHeader';
import { ChatPath } from './ChatPath';
import { useChatStop } from './useChatStop';
import { listId } from '@/lib/chat-trail';
import { GoneNote, PostChat, useMessageHome } from './PostChat';
import { EmptyTopic, ListLoading, ListOffline, NewPost, NewPostButton, PostCard, TopicChips } from './parts';
import { usePosts, useTopics } from './usePosts';

const STEP = 30;
const NONE: never[] = [];
const WORDS = {
  site: { title: 'Village forum', about: 'Every game in one square.', other: { place: TALK, label: 'Village talk', about: 'Ideas and bugs for Village itself' } },
  talk: { title: 'Village talk', about: 'Tell us what to fix, change or build next on Village itself.', other: { place: SITE, label: 'Village forum', about: 'Every game in one square' } },
};

/** The two forums outside any game (docs/forums.md), one layout: the site forum (your games and what's rising above its
 *  own topics) and Village talk. */
export function VillageForum({ scope }: { scope: 'site' | 'talk' }) {
  const place = scope === 'site' ? SITE : TALK;
  const words = WORDS[scope];
  const params = useSearchParams();
  const router = useRouter();
  const { posts, state, reload } = usePosts(place);
  const topics = useTopics(place);
  const [started, setStarted] = useState(false);
  const [max, setMax] = useState(STEP);
  const chat = params.get('chat');
  const msg = Number(params.get('msg')) || null;
  const lost = useMessageHome(!chat ? msg : null);
  // Feedback on a Block (?about=game/page/block, from its Share menu): the post is started, with its card in it.
  const said = scope === 'talk' ? /^([a-z0-9-]+)\/([a-z0-9-]+)\/([a-z0-9-]+)$/.exec(params.get('about') ?? '') : null;
  const about = useMemo(() => (said ? { game: said[1], page: said[2], item: said[3] } : null), [said?.[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  // What the message box needs, with no game to point into.
  const threads = useThreads(NONE, NONE, NONE);

  // The list is a stop on the way back; an open chat is its own (PostChat).
  const list = listId(forumPath(place));
  useChatStop(isPostThread(chat) || (msg && !chat && !lost) ? null : list, words.title);

  const topic = topics.find((t) => t.key === params.get('topic')) ?? null;
  const on = topic?.key ?? 'all';
  // "/idea" in a chat comes here with a new post started (src/lib/chat-commands.ts), the same as pressing New post.
  const asked = params.get('new') === '1', writing = started || asked;
  const setWriting = (open: boolean) => { setStarted(open); if (!open && asked) router.replace(forumHref(place, { topic: topic?.key }), { scroll: false }); };
  if (chat && isPostThread(chat)) {
    return <PostChat key={chat} place={place} gameName={null} thread={chat} topic={posts.find((p) => p.thread === chat)?.topic ?? null} msg={msg} />;
  }
  const shown = posts.filter((p) => on === 'all' || p.topic?.key === on);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <ChatHeader id={list} className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <ChatPath parts={crumbs(place, null, topic)} />
      <header className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl leading-tight">{words.title}</h1>
          <p className="text-sm text-muted">{words.about}</p>
        </div>
        {!writing && !about && <NewPostButton onClick={() => setWriting(true)} />}
      </header>
      </ChatHeader>
      {lost && <GoneNote />}
      {(writing || about) && (
        <ChatLinks.Provider value={{ gameId: '', threads, routes: NONE, open: () => {}, folder: pictureFolder(place) }}>
          <NewPost key={on} place={place} topics={topics} start={on === 'all' ? topics[0].key : on} about={about}
            onClose={() => { setWriting(false); if (about) router.replace(forumHref(place, { topic: 'blocks' })); }}
            onPosted={(thread) => { setStarted(false); reload(); router[about || asked ? 'replace' : 'push'](forumHref(place, { chat: thread })); }} />
        </ChatLinks.Provider>
      )}
      {scope === 'site' && <><YourGames /><Rising /></>}
      <section aria-label="Posts" className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
        {scope === 'site' && <h2 className="mt-2 font-display text-lg">Around the village</h2>}
        <TopicChips place={place} topics={topics} on={on} />
        {shown.length > 0 ? <ul className="grid gap-2.5" aria-label="Chats">{shown.slice(0, max).map((p) => <PostCard key={p.id} post={p} />)}</ul>
          : state === 'loading' ? <ListLoading /> : state === 'offline' ? <ListOffline />
          : !writing && !about && <EmptyTopic line={emptyLine(scope, on)}><NewPostButton onClick={() => setWriting(true)}>Start one</NewPostButton></EmptyTopic>}
        {shown.length > max && <button type="button" onClick={() => setMax(max + STEP)} className="btn-quiet justify-self-center rounded-full px-4 py-2 text-sm font-bold">Show more</button>}
      </section>
      <Link href={forumPath(words.other.place)} className="surface mt-2 flex items-center gap-3 rounded-2xl px-4 py-3 hover:ring-1 hover:ring-ink">
        <span className="min-w-0 flex-1"><b className="block">{words.other.label}</b><span className="text-sm text-muted">{words.other.about}</span></span>
        <ArrowRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
      </Link>
    </div>
  );
}

/** Where players' talk is busiest across every game, each card opening in its own game's forum. */
function Rising() {
  const games = useGames();
  const { posts, state } = usePosts('games');
  const top = useMemo(() => {
    const names = new Map(listed(games).map((g) => [g.id, g.shortTitle]));
    return rising(posts.flatMap((p) => (p.place.scope === 'game' && names.has(p.place.game) ? [{ ...p, path: `${names.get(p.place.game)} › ${p.topic?.name ?? 'Forum'}` }] : [])));
  }, [posts, games]);
  return (
    <section aria-label="Rising" className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
      <h2 className="mt-2 font-display text-lg">Rising</h2>
      {top.length > 0 ? <ul className="grid gap-2.5">{top.map((p) => <PostCard key={p.id} post={p} path={p.path} />)}</ul>
        : state === 'loading' ? <div role="status" aria-label="Loading" className="surface h-20 animate-pulse rounded-2xl motion-reduce:animate-none" />
        : <p className="text-sm text-muted">{state === 'offline' ? "Couldn't reach the village just now." : 'Nothing is rising yet. Start a chat in your game and it could be the first.'}</p>}
    </section>
  );
}

/** The forums of the games you've opened on this device or built for; someone new sees every game. */
function YourGames() {
  const games = listed(useGames());
  const me = useVillager();
  const [visited, setVisited] = useState<string[]>([]);
  const [built, setBuilt] = useState<string[]>([]);
  useEffect(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(RECENT_GAMES) ?? '[]');
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading device storage after hydration
      if (Array.isArray(v)) setVisited(v.filter((g): g is string => typeof g === 'string'));
    } catch { /* storage unavailable: every game shows */ }
  }, []);
  const id = me?.id;
  useEffect(() => {
    if (!id) return;
    let gone = false;
    browserClient()?.from('drafts').select('game_id').eq('author_id', id).order('created_at', { ascending: false }).limit(200)
      .then(({ data }) => { if (!gone) setBuilt([...new Set((data ?? []).map((r) => r.game_id as string))]); }, () => {});
    return () => { gone = true; };
  }, [id]);
  const yours = [...new Set([...visited, ...(id ? built : [])])].map((g) => games.find((x) => x.id === g)).filter((g): g is Game => Boolean(g));
  const row = yours.length ? yours : games;
  if (!row.length) return null;
  return (
    <section aria-label="Your games" className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <h2 className="mt-2 font-display text-lg">{yours.length ? 'Your games' : 'Pick your game'}</h2>
      <ScrollRow progress={false}>
        <ul className="flex w-max">
          {row.map((g) => (
            <li key={g.id} className="shrink-0 p-0.5 pr-2">
              <Link href={`/g/${g.id}/forum`} className="surface flex items-center gap-2.5 rounded-2xl py-2 pl-2.5 pr-4 font-bold hover:ring-1 hover:ring-ink">
                <Piece size={40} color="var(--ink)" image={g.cover}>{g.cover ? null : initials(g.shortTitle)}</Piece>{g.shortTitle}
              </Link>
            </li>
          ))}
        </ul>
      </ScrollRow>
    </section>
  );
}
