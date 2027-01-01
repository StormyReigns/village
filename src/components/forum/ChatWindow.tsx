'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { BuilderName } from '@/components/BuilderName';
import { useGame } from '@/components/GamesProvider';
import { SignInPrompt } from '@/components/SignInPrompt';
import type { Villager } from '@/components/useVillager';
import { gamePlace } from '@/lib/chat-data';
import { readChat } from '@/components/chat/useReading';
import { crumbs, forumHref, MAIN_CHAT } from '@/lib/forum';
import { chatId } from '@/lib/chat-trail';
import { blockHref, draftHref, entryHref, ghostHref } from '@/lib/chat-target';
import type { ChatMessage, LiveDraft, ThreadData, WorkshopData } from '@/app/g/[game]/workshop/useWorkshop';
import { Composer, keepNames, Message, sendToThread, type ThreadInfo } from '@/app/g/[game]/workshop/chat/Chat';
import { DraftVotes } from '@/app/g/[game]/workshop/DraftVotes';
import { ago } from '@/app/g/[game]/workshop/chat/bits';
import { ChatPath } from './ChatPath';
import { ThingIcon } from './LinkCards';
import { LiveDot } from './LiveDot';
import { Busy } from './parts';

// One home per chat (docs/forums.md): an entry's, a Block's or an update's chat lives at one address, with the thing on
// top (Subject). In a game forum's lists it shows as a window (ChatWindow): the same messages, read from the same place, with
// a box that writes to that one chat. Never a copy. Under a message that links it, it's a small card (LinkCards.tsx).

const DOES: Record<LiveDraft['action'], string> = { edit: 'New entry', remove: 'Asks to remove it', add_page: 'New Page', add_block: 'New section', setup: 'New setup', game: 'Game settings', remove_block: 'Asks to delete it' };
const isWaiting = (d: LiveDraft) => d.status === 'open' || d.status === 'checking';

/** Where the thing itself is: a waiting update over its entry, else the entry or Block in the app, else its update. */
export function subjectHref(gameId: string, info: ThreadInfo, draft: LiveDraft | undefined = info.drafts.filter(isWaiting).at(-1)): string | null {
  const { block, entry } = info;
  const at = block && entry ? { page: block.page.id, block: block.id, slug: entry.id, type: block.type } : null;
  if (draft) return (at && draft.action !== 'remove' ? ghostHref(gameId, at, draft.id) : null) ?? draftHref(gameId, draft.id);
  if (at) return entryHref(gameId, at);
  if (info.kind === 'setup' && block) return blockHref(gameId, { page: block.page.id, block: block.id });
  const last = info.drafts.at(-1);
  return last ? draftHref(gameId, last.id) : null;
}

const contentOf = (info: ThreadInfo | null) => (info && info.kind !== 'setup' ? info.entry ?? info.drafts.at(-1)?.content : null);

/** Who sent the update that's waiting, and how many more there are. */
function WaitingLine({ draft, more }: { draft: LiveDraft; more: number }) {
  return (
    <span className="block text-sm text-muted">
      {draft.action === 'edit' && draft.cardId ? 'A fix' : DOES[draft.action]} by <BuilderName person={draft.author} link={false} stars={false} />{more > 0 ? `, and ${more} more waiting` : ''}
    </span>
  );
}

function VoteRow({ draft, live, me, href }: { draft: LiveDraft; live: Pick<WorkshopData, 'vote' | 'mod'>; me: Villager | null | undefined; href: string }) {
  const [error, setError] = useState('');
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2">
      <DraftVotes draft={draft} me={me} mod={live.mod} onVote={async (v) => setError((await live.vote(draft.id, v)) ?? '')} />
      <Link href={href} className="tap ml-auto rounded-full px-2 py-1.5 text-sm font-bold text-muted hover:text-ink">See it</Link>
      {error && <p role="status" className="basis-full text-sm text-berry">{error}</p>}
    </div>
  );
}

/** What a chat is about, above it at its home: the entry, the Block, or the update waiting for votes (a ghost). */
export function Subject({ gameId, info, live, me }: { gameId: string; info: ThreadInfo; live: Pick<WorkshopData, 'vote' | 'mod'>; me: Villager | null | undefined }) {
  const waiting = info.drafts.filter(isWaiting), draft = waiting.at(-1);
  const href = subjectHref(gameId, info, draft);
  if (info.kind === 'unknown' || !href) return null;
  const title = info.kind === 'setup' && info.block ? info.block.title : info.title;
  return (
    <section aria-label={`About: ${title}`} data-ghost={draft ? 'waiting' : undefined}
      className={'mb-2 shrink-0 ' + (draft ? 'ghost-part mx-[5px] mt-3 p-2' : 'surface rounded-2xl px-2 py-1')}>
      {draft && <span className="ghost-tag">Waiting for votes</span>}
      <Link href={href} className="group flex items-center gap-3">
        <ThingIcon block={info.block} page={info.block?.page} content={contentOf(info)} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display leading-tight group-hover:underline">{title}</span>
          {draft ? <WaitingLine draft={draft} more={waiting.length - 1} /> : <span className="block truncate text-xs text-muted">{info.where}</span>}
        </span>
        {!draft && <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-muted group-hover:text-ink">Open <ArrowRight size={15} aria-hidden="true" /></span>}
      </Link>
      {draft && <VoteRow draft={draft} live={live} me={me} href={href} />}
    </section>
  );
}

/**
 * A live window into a chat that lives elsewhere, in a game forum's lists: its path, what it's about, its latest three messages and a box that
 * replies in the chat itself. The whole box opens its chat; a small link goes to the thing in the app (Matt, 2026-12-24:
 * the other way round, people landed on her card when they wanted the talk). With an update waiting for votes it wears the ghost look, with
 * its vote buttons.
 */
export function ChatWindow({ gameId, info, names = 'ready', messages, live, me, at, onSent }: {
  gameId: string;
  /** What it's about, or null for the Workshop's main chat. */
  info: ThreadInfo | null;
  /** Whether the game's entries are in. Till then an entry's name, and the way to it, have their places. */
  names?: 'loading' | 'ready' | 'failed';
  /** The chat's messages, oldest first; the app's own notices are left out here. */
  messages: ChatMessage[]; live: ThreadData & Pick<WorkshopData, 'vote' | 'mod'>; me: Villager | null | undefined;
  /** When something last happened in it. */
  at?: string; onSent?: () => void;
}) {
  const gameName = useGame(gameId)?.shortTitle ?? gameId, place = gamePlace(gameId);
  const known = (info?.kind === 'setup' && info.block ? info.block.title : info?.title) ?? 'Workshop chat', unnamed = names !== 'ready' && info?.kind === 'unknown' && !info.key.startsWith('draft:'), home = forumHref(place, { chat: info?.key ?? MAIN_CHAT });
  const title = unnamed ? 'An entry' : known;
  const waiting = (info?.drafts ?? []).filter(isWaiting), draft = waiting.at(-1);
  // The Workshop's main chat is about nothing but itself.
  const thing = info && subjectHref(gameId, info, draft);
  const talk = messages.filter((m) => m.kind !== 'system' && !m.removed);
  const last = at ?? talk.at(-1)?.createdAt;
  const send = async (body: string, spoiler: boolean) => {
    // Replying says these were read; posting moves the read mark past them, so they're marked first (my-chats.ts, staleMentions).
    const seen = talk.at(-1)?.id;
    if (seen) await readChat({ place, thread: info?.key ?? null }, seen).catch(() => {});
    const error = await (info ? sendToThread(live, info)(body, spoiler) : live.send(body, { spoiler }));
    if (!error) onSent?.();
    return error;
  };
  return (
    <section aria-label={`Chat: ${title}`} data-chat-window={info?.key ?? MAIN_CHAT} data-ghost={draft ? 'waiting' : undefined}
      className={'whitespace-normal text-ink ' + (draft ? 'ghost-part p-3' : 'surface rounded-2xl p-3.5 sm:p-4') + ' relative has-[>[data-to-chat]:hover]:ring-1 has-[>[data-to-chat]:hover]:ring-ink'}>
      {/* Under everything: what has a tap of its own (the path, the small link, the box, the votes) is lifted over it. */}
      <Link href={home} data-to-chat aria-label={`Chat: ${title}`} className="absolute inset-0 rounded-2xl" />
      {draft && <span className="ghost-tag">Waiting for votes</span>}
      {/* The path's last part is the title under it. */}
      <div className="relative -mb-1 -mt-2.5 w-fit max-w-full"><ChatPath parts={crumbs(place, gameName)} label={`Where ${title} is`} here={false} /></div>
      <div className="@container mt-1"><div className="flex min-h-11 items-center gap-3">
        <ThingIcon block={info?.block} page={info?.block?.page} content={contentOf(info)} />
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-display text-lg leading-tight">{unnamed && names === 'loading' ? <span className="shimmer block w-40 max-w-full rounded-md" aria-label="Loading">&nbsp;</span> : title}</h3>
          {draft && <WaitingLine draft={draft} more={waiting.length - 1} />}
        </div>
        {/* A waiting update has "See it" beside its votes. */}
        {thing && !draft && <Link href={thing} aria-label={`See ${title} in the app`} className="tap relative inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full px-2 text-xs font-bold text-muted hover:bg-card-2 hover:text-ink">See in app <ArrowUpRight size={13} aria-hidden="true" /></Link>}
      </div></div>
      {talk.length > 0 && <ul className="mt-2.5 grid gap-2 [&_a]:relative" aria-label="Latest messages">{talk.slice(-3).map((m) => <Message key={m.id} m={m} me={me} live={live} compact />)}</ul>}
      <div className={'relative mt-2.5' + (me === null ? ' w-fit' : '')}>
        {me === null ? <SignInPrompt next={home} forWhat="join the talk" className="tap text-sm font-bold underline underline-offset-2">Sign in to reply</SignInPrompt>
          : <Composer me={me} compact placeholder={talk.length ? 'Reply' : 'Say something'} label={`Reply in ${title}'s chat`} onSend={send} here={talk.map((m) => m.author)} about={info} keep={info ? keepNames(gameId, info) : [chatId(gameId, MAIN_CHAT)]} />}
      </div>
      {draft && <div className="relative"><VoteRow draft={draft} live={live} me={me} href={subjectHref(gameId, info!, draft)!} /></div>}
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <Busy replies={talk.length} noun="message" />{last && <span className="inline-flex items-center gap-1.5">{talk.length > 0 && <LiveDot at={talk.at(-1)!.createdAt} />}{ago(last)}</span>}
      </p>
    </section>
  );
}
