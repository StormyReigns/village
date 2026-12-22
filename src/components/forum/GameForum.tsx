'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { MessageCircle, Send } from 'lucide-react';
import type { Page } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { EntryIcon, type RouteOption } from '@/components/app/EntryPanel';
import { BuilderName } from '@/components/BuilderName';
import { useVillager, type Villager } from '@/components/useVillager';
import { gamePlace, isPostThread } from '@/lib/chat-data';
import { crumbs, emptyLine, forumHref, MAIN_CHAT, showsInAll, workshopChats, workshopInAll, WORKSHOP_TOPIC, type WorkshopChat } from '@/lib/forum';
import { plainRefs } from '@/lib/refs';
import { useWorkshop, type ChatMessage, type LiveDraft, type WorkshopData } from '@/app/g/[game]/workshop/useWorkshop';
import { ChatLinks, Stream, ThreadPanel, useThreads, type Placed, type Threads } from '@/app/g/[game]/workshop/chat/Chat';
import { DraftVotes } from '@/app/g/[game]/workshop/DraftVotes';
import { ago, showInList } from '@/app/g/[game]/workshop/chat/bits';
import { ChatPath } from './ChatPath';
import { ChatRoom, PostChat, useShowMessage } from './PostChat';
import { Busy, cardStyle, EmptyTopic, ListLoading, ListOffline, mainButton, NewPost, NewPostButton, PostCard, TopicChips } from './parts';
import { usePosts, useTopics } from './usePosts';

const STEP = 30;
type Chat = WorkshopChat<ChatMessage, LiveDraft>;

/**
 * A game's forum (docs/forums.md): the players' posts by topic, with the Workshop's chats among them. A Workshop chat
 * opens here as it is in the Workshop: the same messages, the same box.
 */
export function GameForum({ game, pages, routes }: { game: { id: string; shortTitle: string }; pages: Page[]; routes: RouteOption[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const me = useVillager();
  const place = useMemo(() => gamePlace(game.id), [game.id]);
  const blocks: Placed[] = useMemo(() => pages.flatMap((p) => p.blocks.map((b) => ({ ...b, page: p }))), [pages]);
  const live = useWorkshop(game.id, me);
  const threads = useThreads(blocks, live.drafts, live.messages);
  const { posts, state, reload } = usePosts(place);
  const topics = useTopics(place);
  const [writing, setWriting] = useState(false);
  const [max, setMax] = useState(STEP);

  const chips = [...topics, { key: WORKSHOP_TOPIC, name: 'Workshop' }];
  const topic = chips.find((t) => t.key === params.get('topic')) ?? null;
  const on = topic?.key ?? 'all';
  const chat = params.get('chat');
  const msg = Number(params.get('msg')) || null;
  useShowMessage(chat && !isPostThread(chat) ? msg : null, live.state === 'ready');

  const rule = workshopInAll(params.get('workshop_in_all'));
  const workshop = useMemo(() => workshopChats(live.messages, live.drafts), [live.messages, live.drafts]);
  const items = [
    ...(on === WORKSHOP_TOPIC ? [] : posts.filter((p) => on === 'all' || p.topic?.key === on).map((post) => ({ at: post.lastAt, key: post.thread, post, chat: null }))),
    ...(on === 'all' ? workshop.filter((c) => showsInAll(c, rule)) : on === WORKSHOP_TOPIC ? workshop : []).map((c) => ({ at: c.at, key: c.key ?? MAIN_CHAT, post: null, chat: c })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  if (chat && isPostThread(chat)) {
    return <PostChat key={chat} place={place} gameName={game.shortTitle} thread={chat} topic={posts.find((p) => p.thread === chat)?.topic ?? null} msg={msg} blocks={blocks} routes={routes} />;
  }

  const open = (key: string) => router.push(forumHref(place, { chat: key }));
  if (chat) {
    const info = chat === MAIN_CHAT ? null : threads.info(threads.resolve(chat));
    const path = <ChatPath dark parts={crumbs(place, game.shortTitle, null, { key: chat, title: info?.title ?? 'Workshop chat' })} />;
    return (
      <ChatLinks.Provider value={{ gameId: game.id, threads, routes, me: me?.id ?? null, open, jump: (id) => showInList(document.getElementById(`msg-${id}`)) }}>
        <ChatRoom inGame>
          {info ? (
            <ThreadPanel key={info.key} info={info} messages={threads.inThread(info.key)} me={me} live={live} gameId={game.id} path={path}
              onBack={() => router.push(forumHref(place))} backTo="Forum" onDraft={(id) => router.push(`/g/${game.id}/workshop?draft=${id}`)} />
          ) : (
            <Stream topic={null} onAll={() => {}} messages={live.messages} me={me} live={live} threads={threads} onOpen={open} path={path} />
          )}
        </ChatRoom>
      </ChatLinks.Provider>
    );
  }

  const inWorkshop = on === WORKSHOP_TOPIC;
  const waiting = (!inWorkshop && state === 'loading') || ((inWorkshop || on === 'all') && live.state === 'loading');
  const offline = inWorkshop ? live.state === 'offline' : state === 'offline';
  const sayHi = (words: string) => <Link href={forumHref(place, { chat: MAIN_CHAT })} className={mainButton}><Send size={15} aria-hidden="true" /> {words}</Link>;
  return (
    <ChatLinks.Provider value={{ gameId: game.id, threads, routes, me: me?.id ?? null, open }}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <ChatPath parts={crumbs(place, game.shortTitle, topic)} />
        <header className="flex items-center gap-3">
          <h1 className="min-w-0 flex-1 font-display text-2xl leading-tight">Forum</h1>
          {!writing && (inWorkshop ? sayHi('Message the Workshop') : <NewPostButton onClick={() => setWriting(true)} />)}
        </header>
        <TopicChips place={place} topics={chips} on={on} />
        {writing && !inWorkshop && (
          <NewPost key={on} place={place} topics={topics} start={on === 'all' ? 'help' : on} onClose={() => setWriting(false)}
            onPosted={(thread) => { setWriting(false); reload(); router.push(forumHref(place, { chat: thread })); }} />
        )}
        {items.length > 0 ? (
          <ul className="grid gap-2.5" aria-label="Chats">
            {items.slice(0, max).map((x) => (x.post ? <PostCard key={x.key} post={x.post} />
              : <WorkshopCard key={x.key} gameId={game.id} chat={x.chat!} threads={threads} live={live} me={me} href={forumHref(place, { chat: x.key })} />))}
          </ul>
        ) : waiting ? <ListLoading /> : offline ? <ListOffline /> : (
          !writing && <EmptyTopic line={emptyLine('game', on)}>{inWorkshop ? sayHi('Start one') : <NewPostButton onClick={() => setWriting(true)}>Start one</NewPostButton>}</EmptyTopic>
        )}
        {items.length > max && <button type="button" onClick={() => setMax(max + STEP)} className="btn-quiet justify-self-center rounded-full px-4 py-2 text-sm font-bold">Show more</button>}
      </div>
    </ChatLinks.Provider>
  );
}

const DOES: Record<LiveDraft['action'], string> = { edit: 'New entry', remove: 'Asks to remove it', add_page: 'New Page', add_block: 'New section', setup: 'New setup', game: 'Game settings' };

/** A Workshop chat in the list. With an update waiting for votes it wears the ghost look (docs/blocks/ghosts.md), with
 *  its vote buttons right there. */
function WorkshopCard({ gameId, chat, threads, live, me, href }: { gameId: string; chat: Chat; threads: Threads; live: WorkshopData; me: Villager | null | undefined; href: string }) {
  const [error, setError] = useState('');
  const info = chat.key ? threads.info(chat.key) : null;
  const draft = chat.waiting.at(-1);
  const last = chat.messages.at(-1);
  const content = info?.entry ?? draft?.content;
  const color = info?.block ? `var(--${info.block.page.tint})` : 'var(--ink)';
  const words = !last ? '' : last.spoiler ? 'Spoiler' : plainRefs(last.body, (r) => threads.info(threads.resolve(r.key)).title, threads.personName).trim() || 'A picture';
  return (
    <li className={draft ? 'ghost-part m-[5px]' : ''} data-ghost={draft ? 'waiting' : undefined}>
      {draft && <span className="ghost-tag">Waiting for votes</span>}
      <Link href={href} className={draft ? 'block rounded-xl p-3' : cardStyle + ' hover:ring-1 hover:ring-ink'}>
        <span className="flex items-start gap-3">
          {info?.block && content && info.kind !== 'setup' ? <EntryIcon entry={content} block={info.block} size="sm" color={color} /> : (
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-card-2" style={{ color }}>
              {info?.block ? <BlockIcon name={info.block.icon} size={20} /> : <MessageCircle size={20} aria-hidden="true" />}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-bold text-muted">Workshop{info?.where ? ` · ${info.where}` : ''}</span>
            <span className="block break-words font-display text-lg leading-tight">{info?.title ?? 'Workshop chat'}</span>
            {draft && <span className="mt-0.5 block text-sm text-muted">{draft.action === 'edit' && draft.cardId ? 'A fix' : DOES[draft.action]} by <BuilderName person={draft.author} link={false} />{chat.waiting.length > 1 ? `, and ${chat.waiting.length - 1} more waiting` : ''}</span>}
            {last && <span className="mt-0.5 line-clamp-2 break-words text-sm text-muted"><b>{last.author.name}</b>: {words}</span>}
            <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted"><Busy replies={draft ? chat.messages.length : chat.replies} /><span>{ago(chat.at)}</span></span>
          </span>
        </span>
      </Link>
      {draft && (
        <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
          <DraftVotes draft={draft} me={me} onVote={async (v) => setError((await live.vote(draft.id, v)) ?? '')} />
          <Link href={`/g/${gameId}/workshop?draft=${draft.id}`} className="ml-auto rounded-full px-2 py-1.5 text-sm font-bold text-muted hover:text-ink">See it</Link>
          {error && <p role="status" className="basis-full text-sm text-berry">{error}</p>}
        </div>
      )}
    </li>
  );
}
