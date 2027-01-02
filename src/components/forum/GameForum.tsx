'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Send } from 'lucide-react';
import type { RouteOption } from '@/components/app/EntryPanel';
import { useVillager } from '@/components/useVillager';
import { useWholeGame } from '@/components/useWholeGame';
import type { GameOutline } from '@/lib/whole-game';
import { gamePlace, isPostThread } from '@/lib/chat-data';
import { crumbs, emptyLine, forumHref, forumPath, isPrompt, isQuiet, MAIN_CHAT, pinnedFirst, showsInAll, workshopChats, workshopInAll, STARTERS_SHOWN, WORKSHOP_TOPIC } from '@/lib/forum';
import { useWorkshop } from '@/app/g/[game]/workshop/useWorkshop';
import { ChatLinks, Stream, ThreadPanel, useThreads, type Placed } from '@/app/g/[game]/workshop/chat/Chat';
import { ChatName } from './ChatPath';
import { useChatStop } from './useChatStop';
import { chatId, listId } from '@/lib/chat-trail';
import { ChatWindow, Subject } from './ChatWindow';
import { BusyElsewhere } from './BusyElsewhere';
import { ForumLine, useLines } from './ForumLine';
import { isForumLine } from '@/lib/threads';
import { useOffer } from './linked';
import { useTellNews } from './news';
import { ChatRoom, ForumList } from './ForumShell';
import { GoneNote, MessageGone, PostChat, useMessageHome, useShowMessage } from './PostChat';
import { AddButton, EmptyTopic, ListLoading, ListOffline, mainButton, NewPost, PostCard, StartOne } from './parts';
import { usePosts } from './usePosts';

const STEP = 30;

/**
 * A game's forum (docs/forums.md): the players' posts by topic, with live windows into the Workshop's chats among them
 * (ChatWindow). It's also those chats' home: an entry's, a Block's or an update's opens here with the thing on top.
 */
export function GameForum({ game, whole: sent, routes }: { game: { id: string; shortTitle: string }; whole: GameOutline; routes: RouteOption[] }) {
  // The posts don't wait for the game's entries; a chat about one does, for its name.
  const whole = useWholeGame(game.id, sent), { pages } = whole, naming = whole.state === 'loading';
  const params = useSearchParams();
  const router = useRouter();
  const me = useVillager();
  const place = useMemo(() => gamePlace(game.id), [game.id]);
  const blocks: Placed[] = useMemo(() => pages.flatMap((p) => p.blocks.map((b) => ({ ...b, page: p }))), [pages]);
  const chat = params.get('chat');
  // A new entry's chat is named for its update, which may be older than the ones loaded.
  // Signed out, its line is for a Workshop chat that's open, or a message on its way to one: the list is only read, and a post's chat has its own.
  const live = useWorkshop(game.id, me, chat?.startsWith('draft:') ? chat.slice(6) : null, null, Boolean(chat), chat ? !isPostThread(chat) : params.has('msg'));
  const threads = useThreads(blocks, live.drafts, live.messages);
  // The cards and lines in the list ask this page first (Build 77).
  const talk = useMemo(() => (live.state === 'loading' ? null : { drafts: live.drafts, people: [...live.messages, ...live.drafts].map((x) => x.author) }), [live.state, live.drafts, live.messages]);
  useOffer(game.id, sent.pages, whole, talk);
  const { posts, topics, state, reload } = usePosts(place, '', false, false, Boolean(chat));
  // The live dot on the forum's tab (news.ts).
  useTellNews(game.id, useMemo(() => [...posts.map((p) => p.lastAt), ...live.messages.filter((m) => m.kind === 'chat' && !m.removed).map((m) => m.createdAt)].reduce<string | null>((a, b) => (a && a > b ? a : b), null), [posts, live.messages]));
  const [started, setStarted] = useState(false);
  const [max, setMax] = useState(STEP);

  const chips = [...topics, { key: WORKSHOP_TOPIC, name: 'Workshop' }];
  const topic = chips.find((t) => t.key === params.get('topic')) ?? null;
  const on = topic?.key ?? 'all';
  // "/help" in a chat comes here with a new post started (src/lib/chat-commands.ts), the same as pressing New post.
  const asked = params.get('new') === '1', writing = started || asked;
  const setWriting = (on: boolean) => { setStarted(on); if (!on && asked) router.replace(forumHref(place, { topic: topic?.key }), { scroll: false }); };
  const msg = Number(params.get('msg')) || null;
  const lost = useMessageHome(!chat ? msg : null);
  const inWorkshopChat = chat && !isPostThread(chat) ? msg : null;
  useShowMessage(inWorkshopChat, live.messages.length > 0);
  // The main chat shows its newest messages; one older than those is fetched for its link.
  const { loadMessage, state: liveState } = live;
  useEffect(() => { if (inWorkshopChat && liveState === 'ready') loadMessage(inWorkshopChat).catch(() => {}); }, [inWorkshopChat, liveState, loadMessage]);
  // A chat you just replied to stays where it is in the list, under your eyes, until you come back.
  const [stay, setStay] = useState<Record<string, string>>({});

  // This chat, or the list, is a stop on the way back. A post is its own (PostChat); an update's chat may have moved to
  // its entry, which isn't known until its update has loaded.
  const list = listId(forumPath(place)), settling = chat ? (naming && chat !== MAIN_CHAT) || (chat.startsWith('draft:') && live.state === 'loading') : Boolean(msg) && !lost;
  const about = chat && !isPostThread(chat) && chat !== MAIN_CHAT ? threads.info(threads.resolve(chat)) : null;
  useChatStop(settling || isPostThread(chat) ? null : chat ? chatId(game.id, about?.key ?? MAIN_CHAT) : list,
    !chat ? `${game.shortTitle} forum` : !about ? 'Workshop chat' : about.kind === 'unknown' ? null : about.kind === 'setup' && about.block ? about.block.title : about.title);

  const rule = workshopInAll(params.get('workshop_in_all'));
  const workshop = useMemo(() => workshopChats(live.messages, live.drafts), [live.messages, live.drafts]);
  // Only All has them, and only as many are looked up as the list could show.
  const inAll = on === 'all' && !chat;
  const lines = useLines(game.id, useMemo(() => (inAll ? live.messages.filter((m) => isForumLine(m) && !m.removed).slice(-max) : []), [inAll, live.messages, max]), inAll && live.state !== 'loading');
  const inTopic = pinnedFirst(on === WORKSHOP_TOPIC ? [] : posts.filter((p) => on === 'all' || p.topic?.key === on)).map((post) => ({ at: post.lastAt, key: post.thread, post, chat: null, line: null }));
  const prompts = inTopic.filter((x) => isPrompt(x.post)), said = inTopic.filter((x) => !isPrompt(x.post));
  const items = [...said.filter((x) => x.post.pinned), ...[
    ...said.filter((x) => !x.post.pinned),
    // The Village's own lines (busy comments, wins) are only in All.
    ...(on === 'all' ? lines.lines : []).map((line) => ({ at: line.createdAt, key: line.threadKey!, post: null, chat: null, line })),
    ...(on === 'all' ? workshop.filter((c) => showsInAll(c, rule)) : on === WORKSHOP_TOPIC ? workshop : []).map((c) => ({ at: stay[c.key ?? MAIN_CHAT] ?? c.at, key: c.key ?? MAIN_CHAT, post: null, chat: c, line: null })),
  ].sort((a, b) => b.at.localeCompare(a.at)), ...prompts.slice(0, on === 'all' ? STARTERS_SHOWN : undefined)];

  if (chat && isPostThread(chat)) {
    return <PostChat key={chat} place={place} gameName={game.shortTitle} thread={chat} topic={posts.find((p) => p.thread === chat)?.topic ?? null} msg={msg} blocks={blocks} routes={routes} />;
  }

  // On the way to a message's chat.
  if (msg && !chat && !lost) return <div className="p-3"><ListLoading /></div>;

  if (chat && chat !== MAIN_CHAT && whole.state !== 'ready') return <div className="p-3">{naming ? <ListLoading /> : <ListOffline />}</div>;

  const open = (key: string) => router.push(forumHref(place, { chat: key }));
  if (chat) {
    const info = about;
    const path = <ChatName parts={crumbs(place, game.shortTitle, null, { key: chat, title: info?.title ?? 'Workshop chat' })} />;
    return (
      <ChatLinks.Provider value={{ gameId: game.id, threads, routes, me: me?.id ?? null, open, cards: true, here: info?.key }}>
        <ChatRoom>
          {info ? (
            <ThreadPanel key={info.key} info={info} messages={threads.inThread(info.key)} me={me} live={live} gameId={game.id} path={path}
              top={<><MessageGone id={msg} mod={live.mod} /><Subject gameId={game.id} info={info} /></>}
              onBack={() => router.push(forumHref(place))} onDraft={(id) => router.push(`/g/${game.id}/workshop?draft=${id}`)} />
          ) : (
            <Stream topic={null} onAll={() => {}} messages={live.messages} me={me} live={live} threads={threads} onOpen={open} path={path} top={<MessageGone id={msg} mod={live.mod} />} />
          )}
        </ChatRoom>
      </ChatLinks.Provider>
    );
  }

  const inWorkshop = on === WORKSHOP_TOPIC;
  // All is drawn once, when its posts and the Workshop's chats are both here: whichever came second would push the other down (a newer chat, a
  // pinned post). If one can't be had, the other is shown without it. Neither waits for the game's entries: a chat's name has its place till they're in.
  // The Village's lines are looked up first, so none is drawn and then taken away.
  const waiting = (!inWorkshop && state === 'loading' && !posts.length) || ((inWorkshop || on === 'all') && live.state === 'loading') || (on === 'all' && !lines.ready);
  const offline = inWorkshop ? live.state === 'offline' : state === 'offline';
  const sayHi = <Link href={forumHref(place, { chat: MAIN_CHAT })} className={mainButton}><Send size={15} aria-hidden="true" /> Start one</Link>;
  return (
    <ChatLinks.Provider value={{ gameId: game.id, threads, routes, me: me?.id ?? null, open, cards: true }}>
      <ForumList title={`${game.shortTitle} forum`} path={crumbs(place, game.shortTitle, topic)} place={place} topics={chips} on={on}
        action={inWorkshop ? <AddButton label="Message the Workshop" href={forumHref(place, { chat: MAIN_CHAT })} /> : !writing && <AddButton label="New post" onClick={() => setWriting(true)} />}>
        {lost && <GoneNote />}
        {writing && !inWorkshop && (
          <NewPost key={on} place={place} topics={topics} start={on === 'all' ? 'help' : on} title={asked ? params.get('title') ?? '' : ''} onClose={() => setWriting(false)}
            onPosted={(thread) => { setStarted(false); reload(); router[asked ? 'replace' : 'push'](forumHref(place, { chat: thread })); }} />
        )}
        {items.length > 0 && !waiting ? (
          // One column no wider than the screen: a card's long words would stretch it (2026-12-25, "getting attention" lines).
          <ul className="grid grid-cols-1 gap-2.5" aria-label="Chats">
            {items.slice(0, max).map((x) => (x.post ? <PostCard key={x.key} post={x.post} />
              : x.line ? <ForumLine key={x.key} gameId={game.id} gameName={game.shortTitle} m={x.line} me={me} live={live} />
              : <li key={x.key} data-chat-row={x.key} className={x.chat!.waiting.length ? 'm-[5px]' : ''}><ChatWindow gameId={game.id} info={x.chat!.key ? threads.info(x.chat!.key) : null} names={whole.state} messages={x.chat!.messages} live={live} me={me} at={x.chat!.at}
                onSent={() => setStay((s) => ({ ...s, [x.key]: x.at }))} /></li>))}
          </ul>
        ) : waiting ? <ListLoading /> : offline ? <ListOffline /> : (
          !writing && <EmptyTopic line={emptyLine('game', on)}>{inWorkshop ? sayHi : <StartOne onClick={() => setWriting(true)} />}</EmptyTopic>
        )}
        {items.length > max && !waiting && <button type="button" onClick={() => setMax(max + STEP)} className="btn-quiet justify-self-center rounded-full px-4 py-2 text-sm font-bold">Show more</button>}
        {on === 'all' && state === 'ready' && !waiting && isQuiet(posts) && <BusyElsewhere here={game.id} />}
      </ForumList>
    </ChatLinks.Provider>
  );
}
