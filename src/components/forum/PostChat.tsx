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
import { ChatName } from './ChatPath';
import { ChatRoom } from './ForumShell';
import { useMessage } from './linked';
import { PostVotesContext, usePostVotes } from './usePostVotes';
import { PostPinContext, usePostPin } from './usePins';
import type { TopicKind } from '@/lib/forum-votes';
import { useChatStop } from './useChatStop';
import { reportSeen } from '@/components/chat/badge';
import { chatId, wasReturnedTo } from '@/lib/chat-trail';

const NONE: never[] = [];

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
      if (el?.offsetParent && tries > 1) { clearInterval(t); showInList(el, true); reportSeen({ message: id }); } else if (tries > 80) clearInterval(t);
    }, 150);
    return () => clearInterval(t);
  }, [id, ready]);
}

/** Says so, over a chat, when the message its address names was removed. */
export function MessageGone({ id, mod }: { id: number | null; /** Moderators still see it in the chat, marked removed. */ mod: boolean }) {
  const { state, data } = useMessage(id, true);
  return id !== null && (state === 'gone' || (data?.removed && !mod)) ? <GoneNote /> : null;
}
export const GoneNote = () => <p role="status" className="mb-2 shrink-0 rounded-2xl bg-card-2 px-4 py-2 text-sm ring-1 ring-line">That message is no longer available.</p>;

/** An address with only a message (?msg=): a message's own link, whatever chat it's in now. Goes on to that chat, opened
 *  at the message. True if the message is gone. */
export function useMessageHome(id: number | null): boolean {
  const router = useRouter();
  const { state, data } = useMessage(id, true);
  const href = data?.href;
  useEffect(() => { if (href) router.replace(href); }, [href, router]);
  return id !== null && (state === 'gone' || state === 'offline');
}

/** One forum post and its replies: the Workshop's own thread panel, read by the post's key (useWorkshop's scope). */
export function PostChat({ place, gameName, thread, topic, msg, blocks = NONE, routes = NONE }: {
  place: Place; gameName: string | null; thread: string;
  /** Its topic, once known. */
  topic: { key: string; name: string; kind?: TopicKind } | null; msg: number | null;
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
  const votes = usePostVotes({ thread, known: topic?.kind ?? undefined, messages: live.messages, me });
  const pin = usePostPin(place, thread, me, live.mod);
  const link = useCallback((id: number) => forumHref(place, { chat: thread, msg: id }), [place, thread]);
  useShowMessage(msg, live.messages.length > 0);
  return (
    <ChatLinks.Provider value={{
      gameId, place, threads, routes, me: me?.id ?? null, link, folder: pictureFolder(place),
      open: (key) => router.push(forumHref(place, { chat: key })), cards: true, here: thread,
    }}>
      <ChatRoom>
        <PostVotesContext.Provider value={votes}><PostPinContext.Provider value={pin}>
        <ThreadPanel info={info} messages={live.messages} me={me} live={live} gameId={gameId} onDraft={() => {}}
          onBack={() => router.push(forumHref(place, { topic: topic?.key }))} top={<MessageGone id={msg} mod={live.mod} />}
          path={<ChatName place={place} parts={crumbs(place, gameName, topic, { key: thread, title })} />} />
        </PostPinContext.Provider></PostVotesContext.Provider>
      </ChatRoom>
    </ChatLinks.Provider>
  );
}
