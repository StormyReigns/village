'use client';

import { useMemo } from 'react';
import { X } from 'lucide-react';
import type { Block, Entry, Page } from '@/data/pages';
import { Overlay } from '@/components/Overlay';
import { useVillager } from '@/components/useVillager';
import { blockThread, draftThread, entryThread, threadOf } from '@/lib/threads';
import { useWorkshop } from '@/app/g/[game]/workshop/useWorkshop';
import { ChatLinks, ThreadPanel, useThreads, type Placed } from '@/app/g/[game]/workshop/chat/Chat';
import { ChatPath } from '@/components/forum/ChatPath';
import { OverPage } from '@/components/forum/ChatHeader';
import { useChatStop } from '@/components/forum/useChatStop';
import { useKeyboard } from '@/components/forum/useKeyboard';
import { chatId } from '@/lib/chat-trail';
import { useGame } from '@/components/GamesProvider';
import { gamePlace } from '@/lib/chat-data';
import { crumbs } from '@/lib/forum';
import { showsAfter, type Side } from '@/lib/checks';
import type { RouteOption } from './EntryPanel';
import { setShown } from './shows';
import { recheck } from './waiting';

/** One tap above the box (Build 16), sent as an ordinary message. Whether it's right is the pair's to say, under the change (Build 86). */
const QUICK = ['Where is this from?'];

/**
 * A Draft's talk over the app (Build 16, docs/blocks/ghosts.md): the entry's Workshop thread as a sheet from the
 * bottom, with its messages, reactions and the same box to write in. It loads that one thread only (useWorkshop's
 * scope), never the whole Workshop. A Block's chat opens the same way. Loaded when first wanted (Talk.tsx), like the fix sheet's form.
 */
export default function DiscussionSheet({ gameId, page, block, entry, draftIds, routes, signInNext, onDraft, onLeave, onClose }: {
  gameId: string; page: Pick<Page, 'id' | 'title' | 'tint'> | null; block: Block; draftIds: string[]; routes: RouteOption[];
  /** None: the Block's own chat. */
  entry?: Entry;
  signInNext: string;
  /** A Draft in the thread's timeline was tapped. */
  onDraft: (draftId: string) => void;
  /** A part of the path was followed: the sheet closes, and the address is the link's to change. */
  onLeave: () => void;
  onClose: () => void;
}) {
  const gameName = useGame(gameId)?.shortTitle ?? null;
  const me = useVillager();
  const key = entry ? entryThread(block.id, entry) : blockThread(block.id), name = entry?.name ?? block.title;
  useChatStop(chatId(gameId, key), name);
  useKeyboard(true);
  const shop = useWorkshop(gameId, me, null, { keys: [key], draftIds, cardId: entry?.ref?.card ?? null, block: entry ? null : block.id });
  // Checked here, it's checked on the card under this too.
  const live = { ...shop, vote: async (id: string, v: Side) => {
    const wrong = await shop.vote(id, v), keep = showsAfter(v);
    if (wrong || !me) return wrong;
    await recheck(gameId, id, v, shop.mod);
    return keep === null || shop.drafts.find((d) => d.id === id)?.action !== 'edit' ? null : setShown(gameId, id, keep);
  } };
  const drafts = useMemo(() => live.drafts.filter((d) => draftThread(d) === key).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [live.drafts, key]);
  const byId = useMemo(() => new Map(drafts.map((d) => [d.id, d])), [drafts]);
  // Live updates come for the whole game: only this thread's words show.
  const messages = useMemo(() => live.messages.filter((m) => threadOf(m, byId) === key), [live.messages, byId, key]);
  // The chat's own reading of its threads, with just this entry's Block: names, links and the box work as in the
  // Workshop.
  const placed = useMemo((): Placed[] => [{ ...block, page: { id: page?.id ?? '', title: page?.title ?? block.title, short: '', icon: block.icon, tint: page?.tint ?? 'sky', blurb: '', blocks: [] } as Page }], [block, page]);
  const threads = useThreads(placed, drafts, messages);
  const info = threads.info(key);
  const links = useMemo(() => ({ gameId, threads, routes, me: me?.id ?? null, open: () => {}, here: key, leave: onLeave }), [gameId, threads, routes, me, key, onLeave]);
  return (
    <Overlay plain onClose={onClose} className="above-keyboard flex items-end justify-center bg-ink/30 backdrop-blur-sm sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-label={`Discussion: ${name}`} onClick={(e) => e.stopPropagation()}
        className="rise flex h-[88%] w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] bg-(--forum-tint) text-ink shadow-soft in-data-keyboard:h-full sm:h-[85%] sm:rounded-[2rem]">
        <OverPage value><ChatLinks.Provider value={links}>
        <ThreadPanel info={info} messages={messages} me={me} live={live} gameId={gameId} inApp
          path={<ChatPath onGo={onLeave} parts={crumbs(gamePlace(gameId), gameName, null, { key, title: name })} />}
          onDraft={onDraft} quickReplies={entry ? QUICK : undefined} signInNext={signInNext} className="min-h-0 rounded-none bg-transparent shadow-none"
          bar={(
            <button type="button" onClick={onClose} aria-label="Close discussion" className="tap tap-room grid size-8 place-items-center rounded-full text-ink hover:bg-card-2">
              <X size={18} aria-hidden="true" />
            </button>
          )} />
        </ChatLinks.Provider></OverPage>
      </div>
    </Overlay>
  );
}
