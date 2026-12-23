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

const NONE: never[] = [];

/** An open chat's room: as tall as the screen allows, so its box stays in view above a phone's tab bar. */
export function ChatRoom({ inGame, children }: { inGame: boolean; children: React.ReactNode }) {
  return <div data-phone-chat className={'flex min-h-80 flex-col ' + (inGame ? 'h-[calc(100dvh-10.5rem-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-8rem)]' : 'h-[calc(100dvh-7rem)]')}>{children}</div>;
}

/** Brings the message an address names (?msg=) into view once the chat has loaded. */
export function useShowMessage(id: number | null, ready: boolean) {
  useEffect(() => {
    if (!id || !ready) return;
    const t = setTimeout(() => showInList(document.getElementById(`msg-${id}`)), 300);
    return () => clearTimeout(t);
  }, [id, ready]);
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
  const title = useMemo(() => {
    const root = live.messages.find((m) => `post:${m.id}` === thread);
    return root ? splitPost(root.body).title : 'Chat';
  }, [live.messages, thread]);
  const info: ThreadInfo = { key: thread, title, where: topic?.name ?? '', kind: 'post', drafts: NONE, storedKeys: useMemo(() => [thread], [thread]) };
  const link = useCallback((id: number) => forumHref(place, { chat: thread, msg: id }), [place, thread]);
  useShowMessage(msg, live.state === 'ready');
  return (
    <ChatLinks.Provider value={{
      gameId, threads, routes, me: me?.id ?? null, link, folder: pictureFolder(place),
      open: (key) => router.push(forumHref(place, { chat: key })), jump: (id) => showInList(document.getElementById(`msg-${id}`)),
    }}>
      <ChatRoom inGame={place.scope === 'game'}>
        <ThreadPanel info={info} messages={live.messages} me={me} live={live} gameId={gameId} onDraft={() => {}}
          onBack={() => router.push(forumHref(place, { topic: topic?.key }))} backTo="Forum"
          path={<ChatPath dark parts={crumbs(place, gameName, topic, { key: thread, title })} />} />
      </ChatRoom>
    </ChatLinks.Provider>
  );
}
