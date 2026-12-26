'use client';

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import type { RouteOption } from '@/components/app/EntryPanel';
import { BuilderName } from '@/components/BuilderName';
import { useGame } from '@/components/GamesProvider';
import { SignInPrompt } from '@/components/SignInPrompt';
import { useVillager, type Villager } from '@/components/useVillager';
import { gamePlace } from '@/lib/chat-data';
import { readChat } from '@/components/chat/useReading';
import { crumbs, forumHref, MAIN_CHAT } from '@/lib/forum';
import { chatId } from '@/lib/chat-trail';
import { blockHref, draftHref, entryHref, ghostHref } from '@/lib/chat-target';
import type { ThreadKey } from '@/lib/threads';
import { useWorkshop, type ChatMessage, type LiveDraft, type ThreadData, type WorkshopData } from '@/app/g/[game]/workshop/useWorkshop';
import { ChatLinks, Composer, keepNames, Message, sendToThread, useThreads, type Placed, type ThreadInfo } from '@/app/g/[game]/workshop/chat/Chat';
import { DraftVotes } from '@/app/g/[game]/workshop/DraftVotes';
import { ago } from '@/app/g/[game]/workshop/chat/bits';
import { ChatPath } from './ChatPath';
import { chatHref, Gone, ThingCard, ThingIcon } from './LinkCards';
import { LiveDot } from './LiveDot';
import { Busy } from './parts';
import { useThing, type Thing } from './linked';

// One home per chat (docs/forums.md): an entry's, a Block's or an update's chat lives at one address, with the thing on
// top (Subject). Anywhere else it shows as a window (ChatWindow): the same messages, read from the same place, with a
// box that writes to that one chat. Never a copy.

const DOES: Record<LiveDraft['action'], string> = { edit: 'New entry', remove: 'Asks to remove it', add_page: 'New Page', add_block: 'New section', setup: 'New setup', game: 'Game settings' };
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
      {draft.action === 'edit' && draft.cardId ? 'A fix' : DOES[draft.action]} by <BuilderName person={draft.author} link={false} />{more > 0 ? `, and ${more} more waiting` : ''}
    </span>
  );
}

function VoteRow({ draft, live, me, href }: { draft: LiveDraft; live: Pick<WorkshopData, 'vote'>; me: Villager | null | undefined; href: string }) {
  const [error, setError] = useState('');
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2">
      <DraftVotes draft={draft} me={me} onVote={async (v) => setError((await live.vote(draft.id, v)) ?? '')} />
      <Link href={href} className="ml-auto rounded-full px-2 py-1.5 text-sm font-bold text-muted hover:text-ink">See it</Link>
      {error && <p role="status" className="basis-full text-sm text-berry">{error}</p>}
    </div>
  );
}

/** What a chat is about, above it at its home: the entry, the Block, or the update waiting for votes (a ghost). */
export function Subject({ gameId, info, live, me }: { gameId: string; info: ThreadInfo; live: Pick<WorkshopData, 'vote'>; me: Villager | null | undefined }) {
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
 * A live window into a chat that lives elsewhere: its path, what it's about, its latest three messages and a box that
 * replies in the chat itself. The whole box opens its chat; a small link goes to the thing in the app (Matt, 2026-12-24:
 * the other way round, people landed on her card when they wanted the talk). With an update waiting for votes it wears the ghost look, with
 * its vote buttons.
 */
export function ChatWindow({ gameId, info, messages, live, me, at, onSent, linked = false }: {
  gameId: string;
  /** What it's about, or null for the Workshop's main chat. */
  info: ThreadInfo | null;
  /** The chat's messages, oldest first; the app's own notices are left out here. */
  messages: ChatMessage[]; live: ThreadData & Pick<WorkshopData, 'vote'>; me: Villager | null | undefined;
  /** When something last happened in it. */
  at?: string; onSent?: () => void;
  /** Under a message that links the chat: one size, whatever is said in it, so nothing below moves as it fills in. */
  linked?: boolean;
}) {
  const gameName = useGame(gameId)?.shortTitle ?? gameId, place = gamePlace(gameId);
  const title = (info?.kind === 'setup' && info.block ? info.block.title : info?.title) ?? 'Workshop chat', home = forumHref(place, { chat: info?.key ?? MAIN_CHAT });
  const waiting = (info?.drafts ?? []).filter(isWaiting), draft = waiting.at(-1);
  const leave = useContext(ChatLinks)?.leave;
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
      className={'whitespace-normal text-ink ' + (draft ? 'ghost-part p-3' : linked ? LINKED : 'surface rounded-2xl p-3.5 sm:p-4') + ' relative has-[>[data-to-chat]:hover]:ring-1 has-[>[data-to-chat]:hover]:ring-ink'}>
      {/* Under everything: what has a tap of its own (the path, the small link, the box, the votes) is lifted over it. */}
      <Link href={home} onClick={leave} data-to-chat aria-label={`Chat: ${title}`} className="absolute inset-0 rounded-2xl" />
      {draft && <span className="ghost-tag">Waiting for votes</span>}
      {/* The path's last part is the title under it. */}
      <div className="relative -mb-1 -mt-2.5 w-fit max-w-full"><ChatPath parts={crumbs(place, gameName)} label={`Where ${title} is`} here={false} /></div>
      <div className="@container mt-1"><div className={'flex items-center gap-3 ' + (linked ? 'h-11' : '')}>
        <ThingIcon block={info?.block} page={info?.block?.page} content={contentOf(info)} />
        <div className="min-w-0 flex-1">
          <h3 className={'break-words font-display text-lg leading-tight ' + (linked ? 'truncate' : '')}>{title}</h3>
          {draft && <WaitingLine draft={draft} more={waiting.length - 1} />}
        </div>
        {/* A waiting update has "See it" beside its votes. */}
        {thing && !draft && <Link href={thing} onClick={leave} aria-label={`See ${title} in the app`} className="tap relative inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full px-2 text-xs font-bold text-muted hover:bg-card-2 hover:text-ink">See in app <ArrowUpRight size={13} aria-hidden="true" /></Link>}
      </div></div>
      {talk.length > 0 ? <ul className={'mt-2.5 grid gap-2 [&_a]:relative ' + (linked ? 'linked-talk' : '')} aria-label="Latest messages">{talk.slice(-3).map((m) => <Message key={m.id} m={m} me={me} live={live} compact />)}</ul>
        : linked && <p className="linked-talk mt-2.5 grid place-items-center text-sm text-muted">Nobody has talked about it yet.</p>}
      <div className={'relative mt-2.5 ' + (me === null ? 'w-fit ' : '') + (linked ? 'flex min-h-9 flex-col justify-center' : '')}>
        {me === null ? <SignInPrompt next={home} forWhat="join the talk" className="text-sm font-bold underline underline-offset-2">Sign in to reply</SignInPrompt>
          : <Composer me={me} compact placeholder={talk.length ? 'Reply' : 'Say something'} label={`Reply in ${title}'s chat`} onSend={send} here={talk.map((m) => m.author)} about={info} keep={info ? keepNames(gameId, info) : [chatId(gameId, MAIN_CHAT)]} />}
      </div>
      {draft && <div className="relative"><VoteRow draft={draft} live={live} me={me} href={subjectHref(gameId, info!, draft)!} /></div>}
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <Busy replies={talk.length} noun="message" />{last && <span className="inline-flex items-center gap-1.5">{talk.length > 0 && <LiveDot at={talk.at(-1)!.createdAt} />}{ago(last)}</span>}
      </p>
    </section>
  );
}

const NONE: never[] = [];

/** A chat someone linked ("#Eshmel", or the chat's own address), as a window under their message, from any forum. It
 *  loads as it comes into view, that one chat only. */
export function LinkedWindow({ game, at }: { game: string; at: ThreadKey }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !box.current) return;
    const watch = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setSeen(true); }, { rootMargin: '200px' });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [seen]);
  return <div ref={box} className="mt-1.5 max-w-lg text-left @3xl/list:max-w-2xl">{seen ? <Found game={game} at={at} /> : <Shape />}</div>;
}
/** A linked chat's window: the link cards' corners and padding. */
const LINKED = 'surface rounded-xl p-2.5';
/** The window's own shape, part by part, while it loads: the same rows at the same heights. */
const Shape = () => (
  <div role="status" aria-label="Loading a chat" className={LINKED}>
    <div className="-mb-1 -mt-2.5 flex h-9 items-center pointer-coarse:h-11"><span className="shimmer h-2.5 w-2/5 rounded-full" /></div>
    <div className="mt-1 flex h-11 items-center gap-3"><span className="shimmer size-11 shrink-0 rounded-xl" /><span className="shimmer h-4 w-2/5 rounded-full" /></div>
    <div className="linked-talk mt-2.5 grid content-center gap-2"><span className="shimmer h-3 w-3/5 rounded-full" /><span className="shimmer h-3 w-4/5 rounded-full" /></div>
    <span className="shimmer mt-2.5 block h-9 rounded-[1.25rem]" />
    <div className="mt-2 flex h-4 items-center"><span className="shimmer h-2.5 w-1/4 rounded-full" /></div>
  </div>
);

function Found({ game, at }: { game: string; at: ThreadKey }) {
  const { state, data } = useThing(useMemo(() => ({ game, key: at }), [game, at]));
  if (state === 'loading') return <Shape />;
  if (state === 'offline') return null;
  // A spoiler's name, picture and talk stay covered here, as on any linked card.
  if (data?.entry?.spoiler) return <ThingCard at={{ game, key: at }} url={window.location.origin + chatHref(game, at)} />;
  return data ? <Live key={data.key} thing={data} /> : <Gone />;
}

function Live({ thing }: { thing: Thing }) {
  const { game, key } = thing;
  const me = useVillager();
  const router = useRouter();
  // A chat over the app closes as a link here leaves it.
  const leave = useContext(ChatLinks)?.leave;
  const [line] = useState(() => crypto.randomUUID());
  const live = useWorkshop(game, me, null, {
    keys: [key], draftIds: thing.draftId ? [thing.draftId] : [], cardId: thing.entry?.ref?.card ?? null,
    block: thing.kind === 'block' ? thing.block!.id : null, window: line,
  });
  const placed = useMemo((): Placed[] => (thing.block && thing.page ? [{ ...thing.block, page: thing.page }] : NONE), [thing]);
  const threads = useThreads(placed, live.drafts, live.messages);
  const info = threads.info(key);
  // Talk from before it moved here (a new entry's update, a setup's) is stored under older names.
  const { loadThread } = live;
  const keys = info.storedKeys.join('|'), drafts = info.drafts.map((d) => d.id).join(',');
  useEffect(() => { loadThread(keys.split('|'), drafts ? drafts.split(',') : []).catch(() => {}); }, [loadThread, keys, drafts]);
  const open = useCallback((k: ThreadKey) => router.push(forumHref(gamePlace(game), { chat: k })), [router, game]);
  const links = useMemo(() => ({ gameId: game, threads, routes: NONE as RouteOption[], me: me?.id ?? null, open, leave }), [game, threads, me, open, leave]);
  if (live.state === 'loading' && !live.messages.length) return <Shape />;
  return (
    <ChatLinks.Provider value={links}>
      <ChatWindow gameId={game} info={info.kind === 'unknown' ? { ...info, title: thing.title } : info} messages={threads.inThread(key)} me={me} live={live} linked />
    </ChatLinks.Provider>
  );
}
