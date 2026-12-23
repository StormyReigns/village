'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useVillager } from '@/components/useVillager';
import type { Place } from '@/lib/chat-data';
import { pictureFolder, crumbs, forumHref, splitPost } from '@/lib/forum';
import { useWorkshop } from '@/app/g/[game]/workshop/useWorkshop';
import { ChatLinks, ThreadPanel, useThreads, type Placed, type ThreadInfo } from '@/app/g/[game]/workshop/chat/Chat';
import { showInList } from '@/app/g/[game]/workshop/chat/bits';
import type { RouteOption } from '@/components/app/EntryPanel';
import { ChatPath } from './ChatPath';
import { useMessage } from './linked';
import { useChatStop } from './useChatStop';
import { chatId, wasReturnedTo } from '@/lib/chat-trail';

const NONE: never[] = [];

/** An open chat's room: as tall as the screen allows, so its box stays in view above a phone's tab bar. */
export function ChatRoom({ inGame, children }: { inGame: boolean; children: React.ReactNode }) {
  return <div data-phone-chat className={'flex min-h-80 flex-col ' + (inGame ? 'h-[calc(100dvh-10.5rem-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-8rem)]' : 'h-[calc(100dvh-7rem)]')}>{children}</div>;
}

/** Brings the message an address names (?msg=) into view once the chat has it: an older one arrives with the thread's
 *  whole history, a moment after the newest. Coming back to the chat, it opens where it was left instead. */
export function useShowMessage(id: number | null, ready: boolean) {
  useEffect(() => {
    if (!id || !ready || wasReturnedTo()) return;
    let tries = 0;
    const t = setInterval(() => {
      const el = document.getElementById(`msg-${id}`);
      // Its list has to be on screen and settled (the first tries let the newest messages land).
      tries += 1;
      if (el?.offsetParent && tries > 1) { clearInterval(t); showInList(el, true); } else if (tries > 80) clearInterval(t);
    }, 150);
    return () => clearInterval(t);
  }, [id, ready]);
}

/** Says so, over a chat, when the message its address names was removed. */
export function MessageGone({ id }: { id: number | null }) {
  const { state } = useMessage(id);
  return id !== null && state === 'gone' ? <GoneNote /> : null;
}
export const GoneNote = () => <p role="status" className="mb-2 shrink-0 rounded-2xl bg-card-2 px-4 py-2 text-sm ring-1 ring-line">That message is no longer available.</p>;

/** An address with only a message (?msg=): a message's own link, whatever chat it's in now. Goes on to that chat, opened
 *  at the message. True if the message is gone. */
export function useMessageHome(id: number | null): boolean {
  const router = useRouter();
  const { state, data } = useMessage(id);
  const href = data?.href;
  useEffect(() => { if (href) router.replace(href); }, [href, router]);
  return id !== null && (state === 'gone' || state === 'offline');
}

/** One forum post and its replies: the Workshop's own thread panel, read by the post's key (useWorkshop's scope). */
export function PostChat({ place, gameName, thread, topic, msg, blocks = NONE, routes = NONE }: {
  place: Place; gameName: string | null; thread: string;
  /** Its topic, once known. */
  topic: { key: string; name: string } | null; msg: number | null;
  /** In a game's forum: its Blocks, so "#" can point at entries. */
  blocks?: Placed[]; routes?: RouteOption[];
}) {
  const router = useRouter();
  const me = useVillager();
  const gameId = place.scope === 'game' ? place.game : '';
  const live = useWorkshop(gameId, me, null, { keys: [thread], draftIds: [], ...(place.scope === 'game' ? {} : { place: place.scope }) });
  const threads = useThreads(blocks, live.drafts, live.messages);
  const named = useMemo(() => {
    const root = live.messages.find((m) => `post:${m.id}` === thread);
    return root ? splitPost(root.body).title : null;
  }, [live.messages, thread]);
  const title = named ?? 'Chat';
  useChatStop(chatId(gameId, thread), named);
  const info: ThreadInfo = { key: thread, title, where: topic?.name ?? '', kind: 'post', drafts: NONE, storedKeys: useMemo(() => [thread], [thread]) };
  const link = useCallback((id: number) => forumHref(place, { chat: thread, msg: id }), [place, thread]);
  useShowMessage(msg, live.state === 'ready');
  return (
    <ChatLinks.Provider value={{
      gameId, place, threads, routes, me: me?.id ?? null, link, folder: pictureFolder(place),
      open: (key) => router.push(forumHref(place, { chat: key })), windows: true, here: thread,
    }}>
      <ChatRoom inGame={place.scope === 'game'}>
        <MessageGone id={msg} />
        <ThreadPanel info={info} messages={live.messages} me={me} live={live} gameId={gameId} onDraft={() => {}}
          onBack={() => router.push(forumHref(place, { topic: topic?.key }))} backTo="Forum"
          path={<ChatPath dark parts={crumbs(place, gameName, topic, { key: thread, title })} />} />
      </ChatRoom>
    </ChatLinks.Provider>
  );
}
