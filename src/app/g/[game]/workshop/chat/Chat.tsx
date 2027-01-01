'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, Fragment, lazy, Suspense, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Bookmark, ChartBarBig, ChevronDown, CircleCheck, Copy, CornerUpLeft, History, Link2, EyeOff, FileText, Flag, ImagePlus, MessageCircle, MicOff, MoreHorizontal, PanelLeftClose, PanelRight, PenLine, Pin as PinIcon, PinOff, Play, ExternalLink, RotateCcw, Send, SmilePlus, Sparkles, Trash2, X } from 'lucide-react';
import type { Block, Entry, EntryContent, Page } from '@/data/pages';
import { ChangeCheck } from '@/components/ChangeCheck';
import { WaitingPictures } from '@/components/chat/PutAway';
import { BlockIcon } from '@/components/Icon';
import { EntryIcon } from '@/components/app/EntryIcon';
import type { RouteOption } from '@/components/app/EntryPanel';
import { SHOW_MARKET_DAY } from '@/components/HowItWorks';
import { SignInPrompt, SignInSheet } from '@/components/SignInPrompt';
import { Avatar } from '@/components/Avatar';
import { BuilderName } from '@/components/BuilderName';
import { Tip } from '@/components/Tip';
import { canModerate, type Villager } from '@/components/useVillager';
import { MuteControl } from '@/components/staff/MuteControl';
import { sharePath } from '@/data/pages/links';
import { blockThread, buildStream, draftThread, marketDayOf, resolveThread, streamAt, threadOf, type ThreadKey } from '@/lib/threads';
import { decodeRefs, dropPick, encodeRefs, insertPick, mentionsIn, mentionToken, modsIn, plainRefs, refsIn as refs, refToken, splitRefs, stillIn, typedMark, type Ref } from '@/lib/refs';
import { ARCHMODS, encodeModTags, findModTags, modLabel, modTags, tagsFirst } from '@/lib/mod-tags';
import { chatLink, findLinks, linksIn, mapLink, messageLink, messagePath, ownHosts, sheetLink, villagePath, withoutOwnLinks, youTube } from '@/lib/links';
import { chatHref, MessageCard, MessageWord, OutLink, ThingCard, ThingWord } from '@/components/forum/LinkCards';
import { knownThing } from '@/components/forum/linked';
import { cardAt, useCardSheet } from '@/components/forum/card-sheet';
import { subjectHref } from '@/components/forum/ChatWindow';
import { rank } from '@/lib/search';
import { entryThing, PICK_ROWS, pickLabel, thingsOn, type GameThing, type PickThing } from '@/lib/thing-search';
import { commandsFor, typedCommand, type ChatCommand, type CommandChat } from '@/lib/chat-commands';
import { buttonsNear, CommandRow, ModTagRow, PickChip, press, ThingRow } from '@/components/chat/Picker';
import { usePickThings } from '@/components/chat/things';
import { useMyMapThings } from '@/components/world/my-map-things';
import { useSheetThings } from '@/components/planner/sheet-things';
import { useGames } from '@/components/GamesProvider';
import { browserClient } from '@/lib/supabase/browser';
import { draftTarget, lineTarget, type Place } from '@/lib/chat-target';
import { undoneWords } from '@/lib/undone';
import { Picture } from './Picture';
import { PostFlow } from './PostFlow';
import { BoxMediaRow, useMediaDrag, type BoxItem } from './BoxMedia';
import { lookUpVideo } from './video-details';
import { buildBody, dropMedia, hasMedia, moveMedia, placeMedia, plainMedia, splitMedia, stepMedia, takeMedia, type Draft, type MediaBlock, type Placed as InBox, type PostVideo } from '@/lib/post-media';
import { parseVideoLink, watchUrl } from '@/lib/videos';
import { ConcernItems } from '@/components/concern/ConcernItems';
import { PictureNote } from '@/components/concern/PictureNote';
import { useConcerns } from '@/components/concern/store';
import { formHref, type ConcernThing } from '@/lib/concerns';
import { imageUrl, targetKey, uploadChatImage, type Attachment, type ChatMessage, type LiveDraft, type Reaction, type ThreadData } from '../useWorkshop';
import { ago, carriesOn, clock, dayLabel, fullTime, timeOf, ReportForm, sameDay, showInList, useAction } from './bits';
import { MenuItem, Popover } from './Popover';
import { FIX_LOOK, FixPencil } from '@/components/app/FixButton';
import { Lightbox } from './Lightbox';
import { PollCard, PollForm, type DraftChoice } from './Poll';
import { ChatHeader } from '@/components/forum/ChatHeader';
import { typingIn } from '@/components/forum/useKeyboard';
import { chatId } from '@/lib/chat-trail';
import { forget, recall, recallWords, remember } from '@/lib/unsent-chat';
import { useHistorySheet } from '@/components/useHistorySheet';
import { joinPost, MAIN_CHAT, splitPost, tidyTitle, TITLE_MAX } from '@/lib/forum';
import { gamePlace, postThread, type Place as ChatPlace } from '@/lib/chat-data';
import { peopleFor } from '@/lib/my-chats';
import { FollowButton } from '@/components/chat/FollowButton';
import { knownName, usePeople, useTagName } from '@/components/chat/people';
import { useReplyNow } from '@/components/chat/reply-now';
import { useReading } from '@/components/chat/useReading';
import { JumpButton } from '@/components/chat/JumpButton';
import { HOLD_HINT, HOLD_VARS, MessageMenu, usePeek, type MenuWay } from '@/components/chat/MessageMenu';
import { Emoji, ReactionRow, useWarmPicks } from '@/components/chat/reactions';
import { useHold } from '@/components/chat/useHold';
import { Agree, BestTag, Helped } from '@/components/forum/PostVotes';
import { Cheer } from '@/components/cheer/Cheer';
import { pausedBetween, timeWords } from '@/lib/chat-times';
import { PostVotesContext } from '@/components/forum/usePostVotes';
import { PostPinContext, type Pin } from '@/components/forum/usePins';
import { saveMessage, useSaves } from '@/components/chat/saves';
import { AvatarButton, NameButton } from '@/components/chat/AvatarCard';
import { useNameRole } from '@/components/chat/live-table';
import { useTyping } from '@/components/chat/typing';
import { TypingLine } from '@/components/chat/TypingLine';
import { SkinPortal } from '@/components/SkinPortal';
import { hintDone } from '@/lib/hints';
import { DEFAULT_HOURS, pollProblem, pollToSend, type PollOption } from '@/lib/polls';
import { wordColor } from '@/lib/skins';

// The Workshop's chat (docs/chat.md): one stream for the whole game, and a thread for each
// thing being built. A thread shows in the stream as a card at its newest message, with a
// reply box, and opens as its own panel beside the stream (or over it, where there's no room).

/** A Block together with the Page it sits on. */
export type Placed = Block & { page: Page };

const DraftChanges = lazy(() => import('./DraftChanges')), WaitingWords = lazy(() => import('./WaitingWords'));

/** What a thread is about, for its card and its panel. */
export interface ThreadInfo {
  key: ThreadKey;
  title: string;
  /** "Units and classes · Characters" */
  where: string;
  /** 'post': a forum post (docs/forums.md), which has no entry, Block or Drafts. */
  kind: 'entry' | 'new' | 'setup' | 'post' | 'unknown';
  block?: Placed;
  entry?: Entry;
  /** The Drafts that belong to it, oldest first. */
  drafts: LiveDraft[];
  /** Keys its messages may be stored under (a new entry's Draft keeps its own until published). */
  storedKeys: ThreadKey[];
}

/** The message list: plain white, like a work tool, with a thin scrollbar at the edge. The same for every chat, in every
 *  skin (docs/forums.md, "One chat look"). */
const PLAIN: React.CSSProperties = {
  backgroundColor: 'var(--card)',
  scrollbarWidth: 'thin',
  scrollbarColor: 'color-mix(in srgb, var(--ink) 25%, transparent) transparent',
};
const LIST = '@container/list grid bg-card text-ink min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start overflow-y-auto overflow-x-hidden overscroll-contain border-y border-line py-1';
/** A chat's frame: the line on top, the messages, the box (globals.css, "The forum shell"). */
const FRAME = 'chat-frame ';

/** Every chat's messages, and the button to the newest over their end. On a phone, tapping one or pulling the chat down to read back puts the keyboard away. */
function ChatList({ id, listRef, onScroll, children }: { id: string; listRef: (node: HTMLUListElement | null) => void; onScroll: () => void; children: React.ReactNode }) {
  const touch = useRef({ y: 0, at: -Infinity });
  const [node, setNode] = useState<HTMLUListElement | null>(null);
  const both = useCallback((el: HTMLUListElement | null) => { listRef(el); setNode(el); }, [listRef]);
  const away = (list: HTMLElement) => {
    const el = typingIn();
    // A message being changed is typed in here, in the list itself.
    if (el && !list.contains(el)) el.blur();
  };
  return (
    <>
    <ul ref={both} onScroll={onScroll} data-chat-list={id} aria-live="polite" className={LIST} style={{ ...PLAIN, ...HOLD_VARS }}
      onTouchStart={(e) => { touch.current = { y: e.touches[0].clientY, at: performance.now() }; }}
      onTouchMove={(e) => { if (e.touches[0].clientY - touch.current.y > 12) away(e.currentTarget); }}
      onClickCapture={(e) => { if (performance.now() - touch.current.at < 1000) away(e.currentTarget); }}>
      {children}
    </ul>
    <JumpButton list={node} />
    </>
  );
}

/**
 * A short, faint line in the middle between one person's turn and the next (agreed 2026-11-12),
 * so a busy chat reads as separate posts without boxes round them. In a wide chat it runs the width of the words instead,
 * or it would hang in the empty middle.
 */
function TurnLine() {
  return <li aria-hidden="true" className="turn-line mx-auto my-1 h-px w-24 bg-ink/20 @3xl/list:ml-[54px] @3xl/list:mr-3 @3xl/list:my-2 @3xl/list:w-auto @3xl/list:bg-line" />;
}

/** "Today ———": where a new day starts in a list. */
function DayDivider({ iso }: { iso: string }) {
  return (
    <li role="separator" aria-label={dayLabel(iso)}
      className="flex items-center gap-2 px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wide text-muted after:h-px after:flex-1 after:bg-line">
      {dayLabel(iso)}
    </li>
  );
}

/** "Tonight 8:42 PM", small and in the middle: the talk paused here (src/lib/chat-times.ts). It takes the turn line's place, and
 *  it's the time of the message under it, which shows none of its own (`timed`). */
function PauseLine({ iso }: { iso: string }) {
  const { day, time } = timeWords(iso);
  return (
    <li role="separator" aria-label={`${day} ${time}`} data-pause className="px-3 pb-1 pt-2.5 text-center text-[11px] leading-4 text-muted">
      <Tip bare text={fullTime(iso)}><time dateTime={iso}><b>{day}</b> {time}</time></Tip>
    </li>
  );
}

/** "New ———": above the first message that was new as the chat opened, until you leave it (useReading.ts). */
function NewDivider() {
  return (
    <li role="separator" aria-label="New messages" data-new-line
      className="flex items-center gap-2 px-3 py-1.5 text-[11px] font-bold uppercase leading-4 tracking-wide after:h-0.5 after:flex-1 after:rounded-full after:bg-(--forum-accent,var(--signal))">
      <span className="rounded-full bg-(--forum-accent,var(--signal)) px-2 text-[#15171c]">New</span>
    </li>
  );
}

const whereOf = (b?: Placed) => (!b ? '' : b.page.title === b.title ? b.title : `${b.page.title} · ${b.title}`);

/** Works out what each thread is about from the game's Blocks and Drafts. */
export function useThreads(blocks: Placed[], drafts: LiveDraft[], messages: ChatMessage[]) {
  return useMemo(() => {
    const byId = new Map(drafts.map((d) => [d.id, d]));
    const placeOf = (id: string) => blocks.find((b) => b.id === id);
    // A suggested Page or Block (20261122000000): its key is only a suggestion until it's published and
    // may match a real Block's, so it's never placed on one.
    const suggested = (d: LiveDraft) => (d.action === 'add_page' ? 'New Page' : d.action === 'add_block' ? 'New Block' : d.action === 'game' ? 'Game settings' : d.action === 'remove_block' ? 'Deleting a Block' : undefined);
    const byCard = new Map<string, { block: Placed; entry: Entry }>();
    for (const b of blocks) for (const e of b.entries) if (e.ref) byCard.set(e.ref.card, { block: b, entry: e });

    const info = (key: ThreadKey): ThreadInfo => {
      const own = drafts.filter((d) => draftThread(d) === key).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const storedKeys = key.startsWith('draft:') ? [key] : [key, ...own.map((d) => `draft:${d.id}`)];
      const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
      if (kind === 'card' && byCard.has(id)) {
        const { block, entry } = byCard.get(id)!;
        return { key, title: entry.name, where: whereOf(block), kind: 'entry', block, entry, drafts: own, storedKeys };
      }
      if (kind === 'entry') {
        const [b, e] = id.split('.');
        const block = placeOf(b), entry = block?.entries.find((x) => x.id === e);
        if (block && entry) return { key, title: entry.name, where: whereOf(block), kind: 'entry', block, entry, drafts: own, storedKeys };
      }
      if (kind === 'block' && placeOf(id)) {
        const block = placeOf(id)!;
        return { key, title: `Setting up ${block.title}`, where: block.page.title, kind: 'setup', block, drafts: own, storedKeys };
      }
      const d = kind === 'draft' ? byId.get(id) : own.at(-1);
      if (d) return { key, title: d.title, where: suggested(d) ?? whereOf(placeOf(d.blockKey)), kind: 'new', block: suggested(d) ? undefined : placeOf(d.blockKey), drafts: own.length ? own : [d], storedKeys };
      return { key, title: 'A suggestion', where: 'No longer in the Workshop', kind: 'unknown', drafts: own, storedKeys };
    };

    // How many messages each thread has, for "Chat · 4" on Drafts and entries.
    const counts = new Map<ThreadKey, number>();
    for (const m of messages) {
      const k = threadOf(m, byId);
      if (k && !m.removed && m.kind !== 'system') counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const inThread = (key: ThreadKey) => messages.filter((m) => threadOf(m, byId) === key);

    // What "#" can point at here: every Block and entry, and new entries still waiting as Drafts (a Block's setup talks
    // in the Block's own chat). Other games' are looked up as you type (src/components/chat/things.ts).
    const blockKeys = new Set(blocks.map((b) => blockThread(b.id)));
    const options: PickThing[] = [
      ...blocks.flatMap((b) => thingsOn(b.page.tint, [b])),
      ...drafts.filter((d) => !d.cardId && (d.status === 'open' || d.status === 'checking') && !blockKeys.has(draftThread(d))).map((d): PickThing => {
        const b = suggested(d) ? undefined : placeOf(d.blockKey), key = draftThread(d);
        return b ? { ...entryThing(b, b.page.tint, { ...d.content, name: d.title }, key), tag: 'New entry' } : { key, name: d.title, tag: suggested(d) ?? 'New entry', symbol: 'Sparkles' };
      }),
    ];
    // Everyone who has talked or posted a Draft here, for "@" and for showing mentions.
    const peopleById = new Map<string, { id: string; name: string; username: string }>();
    for (const x of [...messages.filter((m) => m.kind !== 'system').map((m) => m.author), ...drafts.map((d) => d.author)]) {
      if (!peopleById.has(x.id)) peopleById.set(x.id, { id: x.id, name: x.name, username: x.username });
    }
    const people = [...peopleById.values()].sort((a, b) => a.name.localeCompare(b.name));
    const personName = (id: string) => peopleById.get(id)?.name ?? knownName(id) ?? 'someone';
    const byMessage = new Map(messages.map((m) => [m.id, m]));
    return { info, counts, inThread, options, people, personName, byId, byMessage, resolve: (k: ThreadKey) => resolveThread(k, byId) };
  }, [blocks, drafts, messages]);
}


/**
 * What the chat needs to turn "#Eshmel" into a link: the game, its threads, and how to open
 * one. Provided once by the Workshop, so every message box and message can use it.
 */
export interface ChatLinksValue {
  gameId: string; threads: Threads; open: (key: ThreadKey) => void; routes: RouteOption[]; me?: string | null;
  /** Where the chat is, when it isn't the game's (a post in the site forum or Village talk). */
  place?: ChatPlace;
  /** Shows any message of the game without leaving the page (the Workshop); elsewhere a message link is a page change. */
  jump?: (id: number) => void;
  /** Chats a message points at show as small cards (the forums), not the Workshop's one-line ones. */
  cards?: boolean;
  /** The chat this is, so a link to it isn't a card for itself. */
  here?: ThreadKey;
  /** The Workshop, whose builders see its game's spoilers everywhere. Elsewhere a spoiler's name stays covered. */
  spoilers?: boolean;
  /** Runs as a link leaves for another page, for a chat opened over the app. */
  leave?: () => void;
  /** The address of one message, where it isn't the Workshop's (a forum post's). */
  link?: (id: number) => string;
  /** The chat-images folder pictures go in, where it isn't the game's (pictureFolder in src/lib/forum.ts). */
  folder?: string;
}
export const ChatLinks = createContext<ChatLinksValue | null>(null);
/** A message's whole address, to copy. */
export const linkTo = (links: ChatLinksValue, id: number) => location.origin + (links.link?.(id) ?? messagePath(links.gameId, id));

/** What a "#" calls something: a Block by its own name, and a spoiler as one. */
const nameOf = (info: ThreadInfo, links: { spoilers?: boolean } | null) =>
  (info.kind === 'setup' && info.block ? info.block.title : info.entry?.spoiler && !links?.spoilers ? 'a spoiler' : info.title);
/** The same for a reference, in any game, or null while it isn't known here. */
function refName(r: Ref, links: Pick<ChatLinksValue, 'gameId' | 'threads' | 'spoilers'> | null): string | null {
  const here = links && r.game === links.gameId ? links.threads.info(links.threads.resolve(r.key)) : null;
  if (here && here.kind !== 'unknown') return nameOf(here, links);
  const t = knownThing(r);
  return t ? (t.entry?.spoiler ? 'a spoiler' : t.title) : null;
}

/** A message's words, with each "#" reference as a tag in its Page's color that opens the thing in the app. `inline`: links to
 *  Village as words, not cards (it's in a line of text). */
export function MessageText({ body, inline = false }: { body: string; inline?: boolean }) {
  const links = useContext(ChatLinks);
  return (
    <>
      {splitRefs(body).map((p, i) => {
        if ('text' in p) return <LinkedText key={i} text={p.text} inline={inline} />;
        if ('mention' in p) {
          const you = links?.me === p.mention;
          return (
            <span key={i} className={'rounded-md px-1 font-bold ' + (you ? 'text-ink' : 'text-(--forum-link,var(--sky))')}
              style={you ? { background: 'color-mix(in srgb, var(--signal) 45%, transparent)' } : undefined}>
              @<TagName id={p.mention} />
            </span>
          );
        }
        if ('mods' in p) return <ModsWord key={i} game={p.mods} />;
        if (!links) return <span key={i} className="font-bold">#a thread</span>;
        const here = p.ref.game === links.gameId ? links.threads.info(links.threads.resolve(p.ref.key)) : null;
        // In another game, or not loaded here: looked up. Something removed or hidden since reads as plain words.
        if (!here || here.kind === 'unknown') return <ThingWord key={i} at={p.ref} tag onLeave={links.leave} />;
        const tint = here.block?.page.tint;
        const href = subjectHref(links.gameId, here);
        const look = { className: 'rounded-md px-1 font-bold hover:underline', style: tint ? { background: `var(--${tint}-soft)`, color: wordColor(`var(--${tint})`) } : undefined };
        return href ? <ThingTag key={i} info={here} href={href} gameId={links.gameId} onLeave={links.leave} look={look}>#{nameOf(here, links)}</ThingTag>
          : <button key={i} type="button" onClick={() => links.open(here.key)} {...look}>#{nameOf(here, links)}</button>;
      })}
    </>
  );
}
/** "#Eshmel" for something of this game: an entry's opens its full card over the chat (card-sheet.tsx), anything else goes to it. */
function ThingTag({ info, href, gameId, onLeave, look, children }: { info: ThreadInfo; href: string; gameId: string; onLeave?: () => void; look: { className: string; style?: React.CSSProperties }; children: React.ReactNode }) {
  const card = useCardSheet(info.kind === 'entry' && info.block && info.entry ? cardAt({ game: gameId, page: info.block.page, block: info.block, entry: info.entry, href }) : null);
  return (
    <>
      <Link href={href} onClick={(e) => { card.tap(e); if (!e.defaultPrevented) onLeave?.(); }} onPointerEnter={card.warm} onTouchStart={card.warm} {...look}>{children}</Link>
      {card.sheet}
    </>
  );
}
/** Who's tagged, even someone who has never spoken here. */
function TagName({ id }: { id: string }) {
  const here = useContext(ChatLinks)?.threads.people.find((p) => p.id === id)?.name;
  return <>{useTagName(id, here)}</>;
}
/** A tag for a group of mods: "@oot-mods". */
function ModsWord({ game }: { game: string | null }) {
  const games = useGames();
  return <span data-mod-tag={game ?? ARCHMODS} className="rounded-md px-1 font-bold text-(--forum-link,var(--sky))">@{game ? modLabel(game, games) : ARCHMODS}</span>;
}
export type Threads = ReturnType<typeof useThreads>;

/**
 * Plain words with their web addresses as links. One to Village itself shows as what it points at, in its place
 * (LinkCards.tsx): a message, an entry or a Block as a live card, a chat by its name (its window is under the message).
 * `inline`: as a word or two, where there's no room for cards.
 */
function LinkedText({ text, inline }: { text: string; inline: boolean }) {
  const links = useContext(ChatLinks);
  return (
    <>
      {findLinks(text).map((p, i, all) => {
        const hosts = ownHosts(), before = all[i - 1];
        // A card is a line of its own, so the space or line break after it isn't needed.
        const carded = !inline && before && 'url' in before && (messageLink(before.url, hosts) || mapLink(before.url, hosts) || sheetLink(before.url, hosts) || villagePath(before.url, hosts));
        if ('text' in p) return <span key={i}>{carded ? p.text.replace(/^[ \t]*\n?[ \t]*/, '') : p.text}</span>;
        // A message with a wall of links gets a handful of cards; the rest read as words.
        const words = inline || i > 11;
        const msg = messageLink(p.url, hosts);
        if (msg) {
          return words ? <MessageWord key={i} id={msg.id} />
            : <MessageCard key={i} id={msg.id} url={p.url} jump={links && links.gameId === msg.game ? links.jump : undefined} onLeave={links?.leave} />;
        }
        const chat = chatLink(p.url, hosts);
        if (chat) return <ThingWord key={i} at={chat} chat onLeave={links?.leave} />;
        const at = mapLink(p.url, hosts) ?? sheetLink(p.url, hosts) ?? villagePath(p.url, hosts);
        if (at) return words ? <ThingWord key={i} at={at} onLeave={links?.leave} /> : <ThingCard key={i} at={at} url={p.url} onLeave={links?.leave} />;
        return <OutLink key={i} url={p.url} />;
      })}
    </>
  );
}

/** A thread's face: the entry's piece, or the Block's symbol (Blocks are never pieces). */
function ThreadIcon({ info, small = false, tiny = false }: { info: ThreadInfo; small?: boolean; tiny?: boolean }) {
  const color = info.block ? `var(--${info.block.page.tint})` : 'var(--muted)';
  const content = info.entry ?? info.drafts.at(-1)?.content;
  if (info.block && content && info.kind !== 'setup') {
    return <span className={'shrink-0 ' + (tiny ? '-m-[11px] scale-[0.5]' : small ? 'scale-[0.7] -m-1.5' : '')}><EntryIcon entry={content} block={info.block} size="sm" color={color} /></span>;
  }
  return (
    <span className={'grid shrink-0 place-items-center bg-card-2 ' + (tiny ? 'size-6 rounded-md' : 'size-9 rounded-xl')} style={{ color }}>
      {info.block ? <BlockIcon name={info.block.icon} size={tiny ? 14 : 18} /> : <MessageCircle size={tiny ? 14 : 18} aria-hidden="true" />}
    </span>
  );
}

/** "Ana", "Ana and Ben", "Ana, Ben and 3 others", with you as "You". */
function whoReacted(people: Reaction[], me: Villager | null | undefined) {
  const names = people.map((p) => (me && p.by === me.id ? 'You' : p.name));
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} other${names.length === 3 ? '' : 's'}`;
}

/** The forum this chat is in: a game's, the site's, or Village talk. */
function useChatPlace(): ChatPlace {
  const links = useContext(ChatLinks);
  return links?.place ?? gamePlace(links?.gameId ?? '');
}
/** The reactions you've given a message. */
const mineOn = (m: ChatMessage, me: Villager | null | undefined, live: ThreadData) => (live.reactions.get(m.id) ?? []).filter((r) => r.by === me?.id).map((r) => r.emoji);

/**
 * The smiley that adds a reaction: the picker floats beside it, over the chat, and closes once
 * you pick, or click anywhere else.
 */
export function ReactButton({ m, me, live, className = '' }: { m: ChatMessage; me: Villager; live: ThreadData; className?: string }) {
  const place = useChatPlace();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => { setOpen(false); setError(''); }, []);
  const pick = async (emoji: string) => {
    const err = await live.react(m.id, emoji);
    if (err) setError(err); else close();
  };
  return (
    <>
      <Tip text="React">
        <button ref={button} type="button" onClick={() => (open ? close() : setOpen(true))} aria-expanded={open} aria-label="Add a reaction"
          className={'tap grid size-7 place-items-center rounded-full text-muted hover:bg-card hover:text-ink ' + className}>
          <SmilePlus size={16} aria-hidden="true" />
        </button>
      </Tip>
      <Popover anchor={button} open={open} onClose={close} label="React">
        <ReactionRow place={place} mine={mineOn(m, me, live)} onPick={pick} />
        {error && <p role="status" className="px-2 pb-1 text-xs text-berry">{error}</p>}
      </Popover>
    </>
  );
}

/** Reactions under a message, Slack-style: one pill per emoji with how many, yours highlighted. */
export function Reactions({ m, me, live, centered = false }: {
  m: ChatMessage; me: Villager | null | undefined; live: ThreadData;
  /** Under a line in the forum, which sits in the middle (ForumLine.tsx). */
  centered?: boolean;
}) {
  const [error, setError] = useState('');
  const groups: { emoji: string; people: Reaction[] }[] = [];
  for (const r of live.reactions.get(m.id) ?? []) {
    const g = groups.find((x) => x.emoji === r.emoji);
    if (g) g.people.push(r); else groups.push({ emoji: r.emoji, people: [r] });
  }
  if (!groups.length && !error) return null;
  const toggle = async (emoji: string) => setError((await live.react(m.id, emoji)) ?? '');
  return (
    <div data-reactions className={'mt-1 grid gap-1 ' + (centered ? 'justify-items-center' : 'justify-items-start')}>
      {groups.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {groups.map((g) => {
            const yours = Boolean(me && g.people.some((p) => p.by === me.id));
            return (
              <Tip key={g.emoji} text={<>{whoReacted(g.people, me)} reacted with <Emoji emoji={g.emoji} />{me ? '' : '. Sign in to react'}</>}>
                <button type="button" onClick={() => { if (me) toggle(g.emoji); }} aria-pressed={yours} aria-label={`${g.emoji} ${g.people.length}`}
                  className={'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ring-1 ' + (yours ? 'ring-ink/50' : 'bg-card ring-line hover:ring-ink')}
                  style={yours ? { background: 'color-mix(in srgb, var(--signal) 30%, var(--card))' } : undefined}>
                  <Emoji emoji={g.emoji} className="size-3.5" />{g.people.length}
                </button>
              </Tip>
            );
          })}
        </div>
      )}
      {error && <p role="status" className="text-xs text-berry">{error}</p>}
    </div>
  );
}

/** What a concern about a message could be about: each of its pictures, a poll's too. Behind a spoiler they're only named. */
function messagePictures(m: ChatMessage): ConcernThing[] {
  const paths = [...m.attachments.map((a) => a.path), ...(m.poll?.options.flatMap((o) => o.image?.path ?? []) ?? [])];
  return paths.map((p, i) => ({ ref: `chat-images/${p}`, message: m.id, label: `Picture ${i + 1}`, covered: m.spoiler, where: `A message by ${m.author.name}` }));
}

/** One that waits for staff: its words as they are, and its pictures behind a tap (docs/staff.md, "Serious reports"). */
function HeldWords({ m, body }: { m: ChatMessage; body: string }) {
  const said = [dropMedia(body).trim(), ...(m.poll?.options.map((o) => `• ${o.label}`) ?? [])].filter(Boolean).join('\n');
  return (
    <>
      {said && <div className="max-w-[56rem] whitespace-pre-wrap break-words text-[15px] leading-snug"><MessageText body={said} /></div>}
      <WaitingPictures message={m.id} count={m.attachments.length + (m.poll?.options.filter((o) => o.image).length ?? 0)} />
    </>
  );
}

/** Pictures on a message (`.chat-picture`, `.chat-pictures` in globals.css): one at its own shape, exactly as wide as it
 *  is, never in a box; several as one tidy tile. Tap one to see it full size. */
function Pictures({ list, m }: { list: Attachment[]; m: ChatMessage }) {
  // A picture deleted with its removed message (and the message restored since) says so.
  const [gone, setGone] = useState<string[]>([]);
  // One under review, or taken down, doesn't open (docs/staff.md, "Concerns").
  const { out, mine } = useConcerns();
  // Tapping one opens the viewer over the page, at that picture.
  const [viewing, setViewing] = useState<number | null>(null);
  const links = useContext(ChatLinks);
  // Back closes the picture before it leaves the chat.
  const step = useHistorySheet(viewing !== null, useCallback(() => setViewing(null), []));
  if (!list.length) return null;
  const by = m.author.name;
  const shown = list.filter((a) => !gone.includes(a.path) && !out.has(`chat-images/${a.path}`) && !mine.some((c) => c.ref === `chat-images/${a.path}`));
  const one = list.length === 1, a0 = list[0];
  // Its own shape, short of a sliver: a very long screenshot is cut to fit and opens in full.
  const shape = one && a0.w && a0.h ? { '--pic-w': `${a0.w}px`, '--pic-ratio': Math.min(5, Math.max(0.42, a0.w / a0.h)) } as React.CSSProperties : undefined;
  return (
    <div className={one ? 'chat-picture' : 'chat-pictures'} data-shaped={shape ? '' : undefined} data-count={one ? undefined : list.length} style={shape}>
      {list.map((a) => gone.includes(a.path) || out.get(`chat-images/${a.path}`) === 'removed' ? (
        <p key={a.path} className="self-stretch rounded-xl bg-card-2 px-3 py-2 text-xs text-muted">Picture removed</p>
      ) : !shown.includes(a) ? (
        <div key={a.path} className="chat-picture-open cursor-default!">
          <Picture a={a} px={one ? 576 : 384} alt={`A picture shared by ${by}, not shown`} />
          <PictureNote src={imageUrl(a.path)} />
        </div>
      ) : (
        <button key={a.path} type="button" onClick={() => { setViewing(shown.indexOf(a)); step.push(); }} aria-label={`Open the picture shared by ${by}`}
          className="chat-picture-open">
          <Picture a={a} px={one ? 576 : 384} alt={`Picture shared by ${by}`} onGone={() => setGone((g) => [...g, a.path])} />
        </button>
      ))}
      {viewing !== null && shown.length > 0 && (
        <Lightbox start={Math.max(0, viewing)} by={by} when={clock(m.createdAt)} onClose={step.close}
          messageLink={links ? linkTo(links, m.id) : location.href} messageId={m.id} onLeave={step.leave}
          pictures={shown.map((a, i) => ({ url: imageUrl(a.path), name: `village-${links?.gameId || 'chat'}-${m.id}-${i + 1}.${a.path.split('.').pop()}` }))} />
      )}
    </div>
  );
}

/** The message a reply answers, quoted at the top of the reply. Tap it to see the original. */
function Quote({ id }: { id: number }) {
  const links = useContext(ChatLinks);
  const q = links?.threads.byMessage.get(id);
  const show = () => {
    showInList(document.getElementById(`msg-${id}`));
  };
  return (
    <button type="button" onClick={show} disabled={!q}
      className="mb-1 flex w-full min-w-0 items-start gap-1.5 rounded-lg border-l-2 border-ink/40 bg-ink/5 px-2 py-1 text-left text-xs hover:bg-ink/10">
      <CornerUpLeft size={12} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
      <span className="min-w-0 truncate">{!q ? 'A message no longer here' : q.removed ? 'A removed message' : <><b>{q.author.name}</b> {q.spoiler ? 'Spoiler' : gist(q, links)}</>}</span>
    </button>
  );
}

/** The Village's own mark for system notes: never a person's picture. */
function SystemMark({ size = 22 }: { size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full bg-ink text-signal" style={{ width: size, height: size }}>
      <Sparkles size={Math.round(size * 0.55)} aria-hidden="true" />
    </span>
  );
}

const focusOn = (el: HTMLElement | null) => { el?.focus({ preventScroll: true }); };

export function Message({ m, me, live, compact = false, grouped = false, timed = false, peek = false, onReply, onRemoved }: {
  m: ChatMessage; me: Villager | null | undefined; live: ThreadData; compact?: boolean;
  /** Carries on from the same person's message just before: no name or picture again. */
  grouped?: boolean;
  /** Its time is in the line above it (PauseLine). */
  timed?: boolean;
  /** The hint: it gives a little, as under a finger, and says that it can be held (usePeek). */
  peek?: boolean;
  /** Answer this message: the box quotes it until you send. */
  onReply?: (m: ChatMessage) => void;
  /** Its author took it away. */
  onRemoved?: () => void;
}) {
  const [shown, setShown] = useState(false);
  const [menu, setMenu] = useState<MenuWay | null>(null);
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  /** Every place is taken: the pins to choose from, in the menu's place. */
  const [swap, setSwap] = useState<Pin[] | null>(null);
  const [earlier, setEarlier] = useState<{ body: string; at: string }[] | null>(null);
  const [toast, setToast] = useState('');
  const row = useRef<HTMLLIElement>(null);
  const card = useId();
  const [reporting, setReporting] = useState(false);
  const router = useRouter();
  const [banning, setBanning] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  // Back closes the menu before it leaves the chat.
  const step = useHistorySheet(menu !== null, useCallback(() => { setMenu(null); setSure(false); setSwap(null); }, []));
  const openMenu = (way: MenuWay) => {
    if (menu !== null || compact) return;
    setMenu(way);
    step.push();
    // They've found it: the hint has done its job.
    if (way === 'hold') hintDone(HOLD_HINT.name);
  };
  const { touched } = useHold(row, () => openMenu('hold'));
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toast]);
  const { run, busy, error } = useAction();
  const own = me?.id === m.author.id && !me.practice;
  const reported = live.myReports.has(targetKey({ messageId: m.id }));
  // Signed out too: the form on /concern takes it, without an account.
  const canReport = me !== undefined && !own && (Boolean(me) || (m.kind === 'chat' && !m.removed));
  const report = () => {
    if (me) { step.close(); setReporting(true); return; }
    step.leave();
    router.replace(formHref({ message: m.id }));
  };
  /** Reported and not handled yet: only staff who can act on it see that. */
  const flagged = live.mod && live.flagged.has(m.id);
  const links = useContext(ChatLinks);
  const place = useChatPlace();
  // A moderator's or builder's name has its color (globals.css, "Alive").
  const role = useNameRole(m.author.id, place) ?? undefined;
  const copy = async (words: string, said: string) => {
    step.close();
    try { await navigator.clipboard.writeText(words); setToast(said); } catch { setToast("Couldn't copy it"); }
  };
  // What it says in plain words, names instead of codes.
  const plain = links ? plainRefs(m.body, (r) => refName(r, links) ?? 'a thread', links.threads.personName).trim() : m.body;
  const react = async (emoji: string) => { step.close(); await run(() => live.react(m.id, emoji)); };
  const showEarlier = async () => {
    step.close();
    await run(async () => { const was = await live.moderate.earlierWords(m.id); if (typeof was === 'string') return was; setEarlier(was); return null; });
  };
  const system = m.kind === 'system';
  const postVotes = useContext(PostVotesContext), postPin = useContext(PostPinContext);
  // Only a message with a menu says so.
  const saved = useSaves(compact ? null : me?.id)?.has(m.id) ?? false;

  // A small preview inside a thread's card: a line or two, no bubble.
  if (compact) {
    return (
      <li className={'flex gap-2 ' + (m.removed ? 'opacity-50' : '')}>
        {system ? <SystemMark /> : <Avatar name={m.author.name} url={m.author.avatarUrl} size={22} />}
        <div className="min-w-0 flex-1 text-sm">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span data-role={system || own ? undefined : role} className="chat-name font-bold">{system ? 'Village' : own ? 'You' : m.author.name}</span>
            <Tip bare text={fullTime(m.createdAt)}><time dateTime={m.createdAt} className="text-xs text-muted">{clock(m.createdAt)}</time></Tip>
          </p>
          {m.spoiler ? <p className="text-muted">Spoiler · open the chat to read it</p>
            : <p className={'line-clamp-2 break-words ' + (system ? 'text-muted' : '')}>{m.poll && <b>Poll: </b>}{plainMedia(m.body).trim() ? <MessageText body={m.body} inline /> : m.attachments.length ? 'A picture' : ''}</p>}
        </div>
      </li>
    );
  }

  // In full: a compact row, the way work chats look (agreed 2026-11-12): picture, name and time
  // on one line, the words under them. A message that carries on from the same person a moment
  // later shows without the name and picture again. Your own messages sit with everyone else's,
  // marked by a yellow edge and "You"; one that mentions you has a light yellow wash. Everything to
  // do with it is in its menu (MessageMenu.tsx): press and hold, right-click, or the "…" that floats at
  // the row's top right with react and reply, on hover or keyboard focus.
  // A forum post's first message opens with its title (src/lib/forum.ts); hidden words keep it in view.
  const post = m.threadKey && m.threadKey === postThread(m.id) ? splitPost(m.body) : null;
  const words = post ? { ...m, body: post.rest } : m;
  const flow = !m.poll && hasMedia(words.body) ? splitMedia(words.body) : null;
  // A post's votes (docs/forums.md, "Votes"): its replies can help, or the post itself is agreed with. A poll asks its own question.
  const votes = postVotes?.thread === m.threadKey && !m.removed ? postVotes : null;
  const answer = votes?.kind === 'help' && !post ? votes : null, opinion = votes?.kind === 'opinion' && post && !m.poll ? votes : null;
  const isBest = answer?.best === m.id;
  const pinning = post && postPin?.thread === m.threadKey && !m.removed ? postPin : null;
  const pin = (instead?: number) => run(async () => {
    const r = await pinning!.pin(instead);
    if (r.full) { setSwap(r.full); return null; }
    step.close();
    if (!r.error) setToast('Pinned to the top');
    return r.error ?? null;
  });
  const mentionsYou = Boolean(me && !own && (mentionsIn(m.body).includes(me.id) || modsIn(m.body).some((g) => canModerate(me, g ?? ''))));
  return (
    <li ref={row} id={`msg-${m.id}`} data-message={m.id} data-grouped={grouped ? '' : undefined} data-flagged={flagged ? '' : undefined} data-peek={peek ? '' : undefined}
      onContextMenu={(e) => {
        // The menu is drawn elsewhere on the page, but React passes its clicks up here.
        if (!row.current?.contains(e.target as Node)) return;
        const on = e.target as Element;
        if (touched()) { e.preventDefault(); return; }
        // The browser's own menu stays for what it's needed for: a link, a picture, chosen words, a text box.
        if (e.shiftKey || on.closest('a[href], img, input, textarea') || window.getSelection()?.toString()) return;
        e.preventDefault();
        openMenu({ x: e.clientX, y: e.clientY });
      }}
      className={'msg group relative flex scroll-my-6 gap-2.5 px-3 outline-none [@media(hover:hover)]:hover:bg-ink/[0.03] '
        + (grouped ? 'py-0.5 ' : 'pt-1 pb-0.5 ') + (m.removed ? 'opacity-50 ' : '')
        + (own ? 'shadow-[inset_3px_0_0_var(--forum-accent,var(--signal))] ' : '')}
      style={mentionsYou ? { background: 'color-mix(in srgb, var(--signal) 14%, transparent)', boxShadow: 'inset 3px 0 0 var(--signal)' } : undefined}>
      {flagged && <span aria-hidden="true" className="pointer-events-none absolute inset-x-1 inset-y-0 rounded-xl border-2 border-report/55" />}
      <div className="w-8 shrink-0">
        {grouped
          ? <Tip bare text={fullTime(m.createdAt)}><time dateTime={m.createdAt} className="hidden pt-0.5 text-[10px] leading-5 text-muted group-hover:block">{timeOf(m.createdAt)}</time></Tip>
          : <AvatarButton card={card} person={m.author} place={place} size={32} own={own} />}
      </div>
      <div className="min-w-0 flex-1">
        {!grouped && (
          <p className="flex flex-wrap items-baseline gap-x-2">
            {/* The name opens the same card as the avatar; the card, their public page (/u/name). */}
            {own ? <NameButton card={card} className="text-sm font-extrabold">You</NameButton>
              : <NameButton card={card} role={role} className="chat-name text-sm font-extrabold">{m.author.name}</NameButton>}
            {!timed && <Tip bare text={fullTime(m.createdAt)}><time dateTime={m.createdAt} className="text-xs text-muted">{timeOf(m.createdAt)}</time></Tip>}
            {isBest && <span className="self-center"><Cheer win={own || votes?.marked === m.id ? `best:${m.id}` : null} me={me}><BestTag /></Cheer></span>}
            {m.removed && <span className="rounded-full bg-berry-soft px-2 py-0.5 text-xs font-bold text-berry">{m.held ? 'Hidden until its report is decided' : 'Removed · only moderators see it'}</span>}
          </p>
        )}
        {flagged && <p className="mt-0.5 flex items-center gap-1 text-xs font-bold text-report"><Flag size={12} aria-hidden="true" /> Reported · only moderators see this</p>}
        {m.replyTo && <Quote id={m.replyTo} />}
        {editing ? <EditMessage m={m} me={me} live={live} onDone={() => setEditing(false)} /> : <>
        {post && <h3 className="mb-1 break-words font-display text-xl leading-tight">{post.title}</h3>}
        {m.spoiler && !shown ? (
          <button onClick={() => setShown(true)} className="mt-0.5 inline-flex items-center gap-1.5 rounded-lg bg-ink/80 px-3 py-1 text-sm font-bold text-paper">
            <EyeOff size={14} aria-hidden="true" /> Spoiler · tap to show
          </button>
        ) : (
          <>
            {m.held ? <HeldWords m={m} body={words.body} /> : m.poll ? <PollCard m={words} me={me} live={live} titled={post?.title} />
              // Pictures and videos placed among the words show where they were put (Build 65); a message without any is as it always was.
              : flow ? <PostFlow m={m} blocks={flow} words={(said) => <MessageText body={said} />} />
              : words.body && <div className="max-w-[56rem] whitespace-pre-wrap break-words text-[15px] leading-snug"><MessageText body={words.body} /></div>}
            {m.editedAt && <Tip bare text={`Edited ${fullTime(m.editedAt)}`}><span className="text-xs text-muted">edited</span></Tip>}
            {!m.held && <Pictures list={flow ? m.attachments.filter((_, i) => !flow.some((b) => 'picture' in b && b.picture === i)) : m.attachments} m={m} />}
            <LinkedCard body={flow ? dropMedia(m.body) : m.body} />
          </>
        )}
        </>}
        {earlier && <EarlierWords list={earlier} onClose={() => setEarlier(null)} />}
        <Reactions m={m} me={me} live={live} />
        {answer && <Helped votes={answer} id={m.id} own={own} me={me} />}
        {opinion && <Agree votes={opinion} id={m.id} me={me} />}
        {error && <p role="status" className="mt-1 text-sm text-berry">{error}</p>}
        {banning && <div className="mt-2"><MuteControl id={m.author.id} name={m.author.name} gameId={place.scope === 'game' ? place.game : null} onClose={() => setBanning(false)} /></div>}
        {reporting && <ReportForm target={{ messageId: m.id }} by={m.author.id} live={live} onDone={() => setReporting(false)} />}
      </div>
      {peek && <span aria-hidden="true" className="msg-peek">Hold a message for more</span>}
      <div data-message-tools className={'absolute right-2 top-1 flex items-center gap-0.5 rounded-lg bg-card p-0.5 shadow-soft ring-1 ring-line '
        + (menu !== null && menu !== 'hold' ? '' : 'pointer-events-none opacity-0 focus-within:pointer-events-auto focus-within:opacity-100 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100')}>
        {me && !m.removed && <ReactButton m={m} me={me} live={live} />}
        {me && onReply && !m.removed && (
          <Tip text="Reply">
            <button type="button" onClick={() => onReply(m)} aria-label="Reply" data-command="reply"
              className="grid size-7 place-items-center rounded-md text-muted hover:bg-card-2 hover:text-ink">
              <CornerUpLeft size={16} aria-hidden="true" />
            </button>
          </Tip>
        )}
        <button ref={menuButton} type="button" onClick={() => (menu !== null ? step.close() : openMenu('more'))} aria-haspopup="dialog" aria-expanded={menu !== null} aria-label="Message options"
          className="grid size-7 place-items-center rounded-md text-muted hover:bg-card-2 hover:text-ink">
          <MoreHorizontal size={16} aria-hidden="true" />
        </button>
      </div>
      <MessageMenu way={menu} row={row} more={menuButton} onClose={step.close}>
        {swap ? (
          <div className="grid max-w-72 gap-0.5 text-sm" role="group" aria-label="Replace a pin">
            {/* The menu's own buttons have gone, so the keyboard lands here. */}
            <p ref={focusOn} tabIndex={-1} className="px-3 py-1.5 text-muted outline-none">{swap.length} posts are pinned already. Replace which one?</p>
            {swap.map((p) => <MenuItem key={p.id} disabled={busy} onClick={() => pin(p.id)} icon={<PinIcon size={15} aria-hidden="true" />}><span className="line-clamp-2 break-words">{p.title}</span></MenuItem>)}
            <hr className="my-0.5 border-line" />
            <MenuItem onClick={step.close} icon={<X size={15} aria-hidden="true" />}>Cancel</MenuItem>
          </div>
        ) : <div className="grid gap-0.5 text-sm">
          {me && !m.removed && <><ReactionRow place={place} mine={mineOn(m, me, live)} onPick={react} /><hr className="my-0.5 border-line" /></>}
          {me && onReply && !m.removed && <MenuItem onClick={() => { step.close(); onReply(m); }} icon={<CornerUpLeft size={15} aria-hidden="true" />}>Reply</MenuItem>}
          {answer && me && (answer.asker || live.mod) && (
            <MenuItem disabled={busy} onClick={() => { step.close(); run(() => answer.mark(m.id, !isBest)); }} icon={<CircleCheck size={15} aria-hidden="true" />}>
              {isBest ? 'Not the best answer' : 'Best answer'}
            </MenuItem>
          )}
          {me && !m.removed && (
            <MenuItem disabled={busy} note={saved ? 'Tap to take it off' : undefined} icon={<Bookmark size={15} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />}
              onClick={async () => { step.close(); if (await run(() => saveMessage(me.id, m.id, !saved)) && !saved) setToast('Saved. Find it in Forums, under Saved'); }}>
              {saved ? 'Saved' : 'Save'}
            </MenuItem>
          )}
          {pinning && (pinning.pinned
            ? <MenuItem disabled={busy} onClick={async () => { step.close(); if (await run(pinning.unpin)) setToast('Unpinned'); }} icon={<PinOff size={15} aria-hidden="true" />}>Unpin</MenuItem>
            : <MenuItem disabled={busy} onClick={() => pin()} icon={<PinIcon size={15} aria-hidden="true" />}>Pin to the top</MenuItem>)}
          {links && <MenuItem onClick={() => copy(linkTo(links, m.id), 'Link copied')} icon={<Link2 size={15} aria-hidden="true" />}>Copy link</MenuItem>}
          {/* A spoiler's words are copied once they're showing. */}
          {plain && (!m.spoiler || shown) && <MenuItem onClick={() => copy(plain, 'Text copied')} icon={<Copy size={15} aria-hidden="true" />}>Copy text</MenuItem>}
          {own && !m.removed && !(m.poll && live.pollVotes.get(m.id)?.length) && (
            <MenuItem onClick={() => { step.close(); setEditing(true); }} icon={<PenLine size={15} aria-hidden="true" />}>Edit</MenuItem>
          )}
          {own && !live.mod && (
            <MenuItem tone="bad" disabled={busy} note={sure ? (m.attachments.length ? "Its pictures go too, and you can't undo it" : "You can't undo it") : undefined} icon={<Trash2 size={15} aria-hidden="true" />}
              onClick={async () => { if (!sure) { setSure(true); return; } step.close(); if (await run(() => live.removeOwnMessage(m.id))) onRemoved?.(); }}>
              {sure ? 'Tap again to remove it' : 'Remove'}
            </MenuItem>
          )}
          {canReport && (reported
            ? <p className="px-3 py-1.5 text-xs font-bold text-muted">You reported this</p>
            : <MenuItem onClick={report} icon={<Flag size={15} aria-hidden="true" />}>Report</MenuItem>)}
          {!m.removed && <ConcernItems things={messagePictures(m)} gameId={place.scope === 'game' ? place.game : null} own={own} onPick={step.close} onLeave={step.leave} />}
          {live.mod && (
            <>
              <hr className="my-0.5 border-line" />
              {m.editedAt && <MenuItem onClick={showEarlier} icon={<History size={15} aria-hidden="true" />}>Earlier wording</MenuItem>}
              <MenuItem disabled={busy} onClick={() => { step.close(); run(() => live.moderate.markSpoiler(m.id, !m.spoiler)); }} icon={<EyeOff size={15} aria-hidden="true" />}>
                {m.spoiler ? 'Unmark spoiler' : 'Mark as spoiler'}
              </MenuItem>
              {/* One that waits for its report comes back, or doesn't, from the report. */}
              {!m.held && <MenuItem tone={m.removed ? 'plain' : 'bad'} disabled={busy} onClick={() => { step.close(); run(() => live.moderate.removeMessage(m.id, !m.removed)); }}
                icon={m.removed ? <RotateCcw size={15} aria-hidden="true" /> : <Trash2 size={15} aria-hidden="true" />}
                note={m.removed ? "The words come back; deleted pictures don't" : m.attachments.length ? 'Its pictures are deleted for good' : undefined}>
                {m.removed ? 'Restore' : 'Remove'}
              </MenuItem>}
              {!own && <MenuItem tone="bad" onClick={() => { step.close(); setBanning(true); }} icon={<MicOff size={15} aria-hidden="true" />}>Ban for 1 hour</MenuItem>}
            </>
          )}
        </div>}
      </MessageMenu>
      {toast && (
        <SkinPortal>
          <p role="status" className="fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-(--z-toast) mx-auto w-max rounded-full bg-ink px-4 py-2 text-sm font-bold text-white shadow-soft">{toast}</p>
        </SkinPortal>
      )}
    </li>
  );
}

/** The best answer, right under the question. The reply itself stays where it was said; a tap goes to it. */
function PinnedAnswer({ m, me }: { m: ChatMessage; me: Villager | null | undefined }) {
  const links = useContext(ChatLinks);
  return (
    <li data-best-answer={m.id} className="mx-3 my-1.5 rounded-xl bg-card px-3 py-2 ring-1 ring-line">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
        <Cheer win={me?.id === m.author.id ? `best:${m.id}` : null} me={me}><BestTag /></Cheer>
        <Avatar name={m.author.name} url={m.author.avatarUrl} size={20} /><BuilderName person={m.author} stars={false} />
        <button type="button" onClick={() => showInList(document.getElementById(`msg-${m.id}`))} className="tap -my-1 ml-auto rounded-full px-2 py-1.5 text-xs font-bold text-muted hover:bg-card-2 hover:text-ink">See it in the chat</button>
      </p>
      {m.spoiler ? <p className="mt-1 text-sm text-muted">Spoiler · see it in the chat</p>
        : <div className="mt-1 line-clamp-6 whitespace-pre-wrap break-words text-[15px] leading-snug">{m.body.trim() ? <MessageText body={m.body} /> : gist(m, links)}</div>}
    </li>
  );
}

/** Changing the words of your own message, where it is. A forum post's title is its own line. */
function EditMessage({ m, me, live, onDone }: { m: ChatMessage; me: Villager | null | undefined; live: ThreadData; onDone: () => void }) {
  const links = useContext(ChatLinks);
  const post = m.threadKey === postThread(m.id) ? splitPost(m.body) : null;
  const [title, setTitle] = useState(post?.title ?? '');
  const games = useGames();
  // Its pictures and videos come back as rows where they are, to move (Build 65).
  const [start] = useState(() => placedOf(post ? post.rest : m.body, m.attachments, (said) => decodeRefs(said, (r) => refName(r, links), (id) => links?.threads.people.find((p) => p.id === id)?.name ?? knownName(id) ?? null, (g) => (g ? modLabel(g, games) : ARCHMODS))));
  return (
    <div className="my-1 grid gap-1.5">
      {post && <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} aria-label="Title"
        className="h-10 w-full rounded-lg bg-card px-3 font-bold ring-1 ring-line outline-none focus:ring-2 focus:ring-sky" />}
      <Composer me={me} compact placeholder="Your message" label="Edit your message"
        edit={{ ...start, ready: post ? Boolean(tidyTitle(title)) : undefined, bare: Boolean(post) || m.attachments.length > 0, onCancel: onDone }}
        onSend={async (body) => {
          const error = await live.editMessage(m.id, post ? joinPost(title, body) : body);
          if (!error) onDone();
          return error;
        }} />
      <button type="button" onClick={onDone} className="justify-self-start rounded-full px-3 py-1 text-xs font-bold text-muted hover:bg-card-2 hover:text-ink">Cancel</button>
    </div>
  );
}

/** For moderators: what an edited message said before, oldest first. */
function EarlierWords({ list, onClose }: { list: { body: string; at: string }[]; onClose: () => void }) {
  return (
    <section aria-label="Earlier wording" className="mt-2 grid gap-2 rounded-2xl bg-card-2 p-3 text-sm ring-1 ring-line">
      <p className="flex items-center font-bold">Earlier wording<button type="button" onClick={onClose} className="ml-auto rounded-full px-2 py-0.5 text-xs text-muted hover:text-ink">Close</button></p>
      {list.map((w, i) => <p key={i} className="whitespace-pre-wrap break-words"><span className="block text-xs text-muted">Until {fullTime(w.at)}</span>{w.body ? <MessageText body={w.body} inline /> : 'No words'}</p>)}
      {!list.length && <p className="text-muted">Nothing kept.</p>}
    </section>
  );
}

/** Something published, as one line in the game's chat: the detail is in its thread. */
function SystemLine({ m, me, live }: { m: ChatMessage; me: Villager | null | undefined; live: ThreadData }) {
  const links = useContext(ChatLinks);
  const router = useRouter();
  const key = links && m.threadKey ? links.threads.resolve(m.threadKey) : null;
  const info = key && links ? links.threads.info(key) : null;
  const title = info && info.kind !== 'unknown' ? info.title : null;
  // Tapping opens what the line is about: the entry or Block in the app once published, else its Draft
  // (src/lib/chat-target.ts). Never disabled: a Draft older than the ones loaded is looked up by its id.
  const go = async () => {
    if (!links) return;
    const findCard = (card: string) => {
      const i = links.threads.info(`card:${card}`);
      return i.kind === 'entry' && i.block && i.entry ? { page: i.block.page.id, block: i.block.id, slug: i.entry.id, type: i.block.type } : null;
    };
    const findBlock = (block: string): Place | null => {
      const i = links.threads.info(`block:${block}`);
      return i.kind === 'setup' && i.block ? { page: i.block.page.id, block: i.block.id } : null;
    };
    let to = lineTarget(links.gameId, m.event, key, findCard, findBlock);
    if (to === 'lookup') {
      const id = m.event!.draft;
      const { data } = await browserClient()?.from('drafts').select('card_id, action, block_key, status').eq('id', id).maybeSingle() ?? { data: null };
      const row = data as { card_id: string | null; action: string | null; block_key: string; status: string } | null;
      to = draftTarget(links.gameId, id, row && { cardId: row.card_id, action: row.action, blockKey: row.block_key, status: row.status }, findCard, findBlock);
    }
    router.push(to.href);
  };
  // A quiet row: the Village's mark where a picture would be, one line saying what happened.
  return (
    <li className="group relative flex items-start gap-2.5 px-3 py-1 [@media(hover:hover)]:hover:bg-ink/[0.03]">
      <span className="grid w-8 shrink-0 justify-items-center pt-0.5"><SystemMark size={20} /></span>
      <div className="min-w-0 flex-1 text-[13px] text-muted [@media(hover:none)]:pr-10">
        <button type="button" onClick={go} className="text-left hover:underline">
          {m.event?.type === 'batch_published' ? <>{title && <b className="text-ink">{title}</b>}{title ? ': ' : ''}{m.body}</>
            // A removed entry's thread is titled by its removal Draft ("Remove Archer"), so these name the entry from the note itself.
            : m.event?.removed || m.event?.restored ? <><b className="text-ink">{m.body.replace(/ (was removed from|is back in) the app\.$/, '')}</b> {m.event.restored ? 'is back in the app' : 'was removed from the app'}</>
            : title ? <><b className="text-ink">{title}</b> {m.event?.isNew ? 'is new in the app' : 'was updated in the app'}</> : m.body}
        </button>
        <Tip bare text={fullTime(m.createdAt)}><time dateTime={m.createdAt} className="ml-1.5 text-xs">{timeOf(m.createdAt)}</time></Tip>
        <Reactions m={m} me={me} live={live} />
      </div>
      {me && (
        <span className="absolute right-2 top-0.5 rounded-lg bg-card p-0.5 shadow-soft ring-1 ring-line [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
          <ReactButton m={m} me={me} live={live} />
        </span>
      )}
    </li>
  );
}

/** What a notice names: "Eshmel" from "Eshmel is now in the app." (a batch's names a batch, not an entry). */
const noticeName = (m: ChatMessage) => (m.event?.type === 'batch_published' ? null : m.body.replace(/ (is now in|was updated in|is new in|was removed from|is back in) the app\.?$/, '').trim() || null);

/**
 * A week's notices from the app as one line (the 2026-12-10 review: a hundred "was updated" lines
 * made the chat read like a log). "Market Day, Dec 7: 12 updated, 3 new · Eshmel, Iron Sword and
 * 13 more"; the current week says "so far". Tapping it opens the week's lines, each as before.
 */
function WeekLine({ marketDay, notes, me, live }: { marketDay: string; notes: ChatMessage[]; me: Villager | null | undefined; live: ThreadData }) {
  const [open, setOpen] = useState(false);
  const day = new Date(`${marketDay}T12:00:00`);
  const current = marketDay >= marketDayOf(new Date().toISOString());
  const batches = notes.filter((m) => m.event?.type === 'batch_published').length;
  const added = notes.filter((m) => m.event?.type !== 'batch_published' && m.event?.isNew).length;
  const gone = notes.filter((m) => m.event?.removed).length;
  const updated = notes.length - batches - added - gone;
  const counts = [updated && `${updated} updated`, added && `${added} new`, gone && `${gone} removed`, batches && `${batches} ${batches === 1 ? 'batch' : 'batches'} added`].filter(Boolean).join(', ');
  const names = [...new Set(notes.slice().reverse().map(noticeName).filter((n): n is string => Boolean(n)))];
  const named = names.slice(0, 3);
  const last = notes.at(-1)!;
  return (
    <li className="px-3 py-1">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex w-full items-start gap-2.5 rounded-lg text-left [@media(hover:hover)]:hover:bg-ink/[0.03]">
        <span className="grid w-8 shrink-0 justify-items-center pt-0.5"><SystemMark size={20} /></span>
        <span className="min-w-0 flex-1 text-[13px] text-muted">
          <b className="text-ink">{current ? 'This week' : `Market Day, ${day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}</b>
          {': '}{counts} in the app{current ? ' so far' : ''}
          {named.length > 0 && <> · {named.join(', ')}{names.length > named.length ? ` and ${names.length - named.length} more` : ''}</>}
          <Tip bare text={fullTime(last.createdAt)}><time dateTime={last.createdAt} className="ml-1.5 text-xs">{timeOf(last.createdAt)}</time></Tip>
        </span>
        <ChevronDown size={16} className={'mt-0.5 shrink-0 text-muted transition-transform ' + (open ? 'rotate-180' : '')} aria-hidden="true" />
      </button>
      {open && <ul className="mt-1 border-l-2 border-line pl-1">{notes.map((m) => <SystemLine key={m.id} m={m} me={me} live={live} />)}</ul>}
    </li>
  );
}

/**
 * A system note in a thread, in detail: what happened, who wrote it and who approved it, and
 * for something published, what changed. Marked as the Village's, never a person's.
 */
function SystemNote({ m, info, me, live }: { m: ChatMessage; info: ThreadInfo; me: Villager | null | undefined; live: ThreadData }) {
  if (m.event?.type === 'put_back') return <PutBackNote m={m} info={info} me={me} live={live} />;
  if (m.event?.type === 'batch_published' || m.event?.type === 'batch_declined' || m.event?.type === 'batch_undone') return <BatchNote m={m} me={me} live={live} />;
  return <DraftNote m={m} info={info} me={me} live={live} />;
}

/** An entry put back to an earlier version by a moderator: who, why, and what changed (docs/workshop.md, "Earlier versions"). */
function PutBackNote({ m, info, me, live }: { m: ChatMessage; info: ThreadInfo; me: Villager | null | undefined; live: ThreadData }) {
  const links = useContext(ChatLinks);
  const { before, after, reason } = m.event!;
  const [was, setWas] = useState<{ before?: EntryContent; after: EntryContent } | null>(null);
  useEffect(() => {
    // Out of the app before: everything in it would be a change.
    if (!before || !after) return;
    let gone = false;
    browserClient()?.from('card_revisions').select('id, content').in('id', [before, after]).then(({ data }) => {
      const of = (id: number) => (data as { id: number; content: EntryContent }[] | null)?.find((r) => r.id === id)?.content;
      const now = of(after);
      if (!gone && now) setWas({ before: of(before), after: now });
    });
    return () => { gone = true; };
  }, [before, after]);
  return (
    <li className="mx-3 my-0.5 overflow-hidden rounded-xl bg-card ring-1 ring-ink/70">
      <div className="flex items-center gap-2 bg-ink py-1 pl-1 pr-3 text-xs font-bold text-paper">
        <SystemMark />
        <span>{before ? 'Put back' : 'Back in the app'}</span>
        <Tip bare text={fullTime(m.createdAt)}><time dateTime={m.createdAt} className="ml-auto font-normal opacity-70">{clock(m.createdAt)}</time></Tip>
      </div>
      <div className="px-3 py-2 text-sm">
        <p>{m.body}</p>
        <p className="mt-0.5 text-muted">By <BuilderName person={m.author} stars={false} className="text-ink" />{reason ? <>: “{reason}”</> : '.'}</p>
        {was && info.block && links && <Suspense fallback={null}><DraftChanges before={was.before} after={was.after} block={info.block} routes={links.routes} /></Suspense>}
        <div className="mt-1 flex items-start gap-1">
          <div className="min-w-0 flex-1"><Reactions m={m} me={me} live={live} /></div>
          {me && <span className="shrink-0"><ReactButton m={m} me={me} live={live} /></span>}
        </div>
      </div>
    </li>
  );
}

/** A batch of rows from a sheet, published, declined or undone (docs/blocks/spreadsheets.md). */
function BatchNote({ m, me, live }: { m: ChatMessage; me: Villager | null | undefined; live: ThreadData }) {
  const ev = m.event!;
  const published = ev.type === 'batch_published', undone = ev.type === 'batch_undone';
  return (
    <li className="mx-3 my-0.5 overflow-hidden rounded-xl bg-card ring-1 ring-ink/70">
      <div className="flex items-center gap-2 bg-ink py-1 pl-1 pr-3 text-xs font-bold text-paper">
        <SystemMark />
        <span>{undone ? 'A batch from a sheet was undone' : published ? 'A batch from a sheet is in the app' : 'A batch was declined'}</span>
        <Tip bare text={fullTime(m.createdAt)}><time dateTime={m.createdAt} className="ml-auto font-normal opacity-70">{clock(m.createdAt)}</time></Tip>
      </div>
      <div className="px-3 py-2 text-sm">
        <p>{m.body}</p>
        <p className="mt-0.5 text-muted">
          {undone ? <>Undone by <BuilderName person={m.author} stars={false} className="text-ink" />{ev.reason ? <>: “{ev.reason}”</> : ''} {undoneWords({ back: ev.back ?? 0, out: ev.out ?? 0, left: ev.left ?? 0 })}</> : published ? <>Approved by <BuilderName person={m.author} stars={false} className="text-ink" />: {ev.shipped ?? 0} published{ev.aside ? `, ${ev.aside} set aside as Drafts of their own` : ''}.</> : <>Declined by <BuilderName person={m.author} stars={false} className="text-ink" />.</>}
        </p>
        <div className="mt-1 flex items-start gap-1">
          <div className="min-w-0 flex-1"><Reactions m={m} me={me} live={live} /></div>
          {me && <span className="shrink-0"><ReactButton m={m} me={me} live={live} /></span>}
        </div>
      </div>
    </li>
  );
}

/** A single Draft published or declined, with what changed. */
function DraftNote({ m, info, me, live }: { m: ChatMessage; info: ThreadInfo; me: Villager | null | undefined; live: ThreadData }) {
  const links = useContext(ChatLinks);
  const ev = m.event;
  const draft = ev ? links?.threads.byId.get(ev.draft) : undefined;
  // What the entry was before, from the revision the Draft started from (none for a new entry).
  const [before, setBefore] = useState<EntryContent | null | undefined>(ev?.before ? undefined : null);
  useEffect(() => {
    if (!ev?.before) return;
    let gone = false;
    browserClient()?.from('card_revisions').select('content').eq('id', ev.before).maybeSingle()
      .then(({ data }) => { if (!gone) setBefore((data?.content as EntryContent | undefined) ?? null); });
    return () => { gone = true; };
  }, [ev?.before]);
  const published = ev?.type === 'published';
  // Its author took it back, or sent a new version of it (own_draft, 20261220200000_own_drafts.sql).
  const withdrawn = ev?.type === 'withdrawn';
  const replaced = ev?.type === 'replaced';
  // A removal request was approved: the entry left the app (20261120000000_remove_requests.sql).
  // A moderator brought it back (20261120120000_bring_back_entries.sql); the note links the removal.
  const restored = published && Boolean(ev?.restored);
  const removed = published && !restored && (ev?.removed || draft?.action === 'remove' || draft?.action === 'remove_block');
  // Who wrote it, credited with their title (BuilderName). Worded "by X" so no possessive follows the marks.
  const writer = draft ? <BuilderName person={draft.author} stars={false} /> : null;
  const mod = <BuilderName person={m.author} stars={false} />;
  return (
    <li className="mx-3 my-0.5 overflow-hidden rounded-xl bg-card ring-1 ring-ink/70">
      <div className="flex items-center gap-2 bg-ink py-1 pl-1 pr-3 text-xs font-bold text-paper">
        <SystemMark />
        <span>{withdrawn ? 'Withdrawn' : replaced ? 'New version' : restored ? 'Back in the app' : removed ? 'Removed from the app' : published ? (ev?.isNew ? 'New in the app' : 'Updated in the app') : 'Declined'}</span>
        <Tip bare text={fullTime(m.createdAt)}><time dateTime={m.createdAt} className="ml-auto font-normal opacity-70">{clock(m.createdAt)}</time></Tip>
      </div>
      <div className="px-3 py-2 text-sm">
        {withdrawn ? (
          <p>{mod} took this update back. It won&apos;t go in the app.</p>
        ) : replaced ? (
          <p>{mod} sent a new version of this update. Checks so far were cleared.</p>
        ) : restored ? (
          <p>{mod} brought {draft?.content.name ?? 'this entry'} back to the app.</p>
        ) : removed ? (
          <p>
            {writer ? <>A request by {writer}</> : 'A request'} to remove {draft?.content.name ?? 'this entry'} was approved by {mod}.
          </p>
        ) : published ? (
          <p>
            {writer ? <>{ev?.isNew ? 'A new entry' : 'A fix'} by {writer}</> : 'A suggestion'} was approved by {mod} and is now in the app.
          </p>
        ) : (
          <p>{mod} declined {writer ? <>a suggestion by {writer}</> : 'a suggestion'}{ev?.reason ? <>: “{ev.reason}”</> : '.'}</p>
        )}
        {published && !removed && !restored && draft && info.block && before !== undefined && links && (
          <Suspense fallback={null}><DraftChanges before={before ?? undefined} after={draft.content} block={info.block} routes={links.routes} /></Suspense>
        )}
        <div className="mt-1 flex items-start gap-1">
          <div className="min-w-0 flex-1"><Reactions m={m} me={me} live={live} /></div>
          {me && <span className="shrink-0"><ReactButton m={m} me={me} live={live} /></span>}
        </div>
      </div>
    </li>
  );
}

/** A YouTube video under a message: its picture, a play mark, and where it starts. */
function VideoCard({ url, id, start }: { url: string; id: string; start?: number }) {
  const at = start ? `${Math.floor(start / 60)}:${String(start % 60).padStart(2, '0')}` : null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow ugc"
      className="mt-2 block w-full max-w-72 overflow-hidden rounded-xl bg-card text-left ring-1 ring-line hover:ring-ink">
      <span className="relative block aspect-video bg-ink">
        {/* eslint-disable-next-line @next/next/no-img-element -- a thumbnail from YouTube's own servers */}
        <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" className="size-full object-cover" />
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-11 place-items-center rounded-full bg-ink/80 text-paper"><Play size={20} className="ml-0.5" aria-hidden="true" /></span>
        </span>
      </span>
      <span className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold">
        YouTube{at && <span className="font-normal text-muted">· starts at {at}</span>}
        <ExternalLink size={12} className="ml-auto text-muted" aria-hidden="true" />
      </span>
    </a>
  );
}

/**
 * What a message points at ("#Eshmel", or a chat's own address), under it: a small card each, all alike (Run B,
 * docs/forums.md, "Links are live cards"). A "#" opens the thing, a chat's address its chat. In the Workshop, where the
 * first one's chat opens beside this one, that's the thread's one-line card. Failing any, a YouTube link gets a picture of
 * the video.
 */
function LinkedCard({ body }: { body: string }) {
  const links = useContext(ChatLinks);
  if (!links) return null;
  const urls = splitRefs(body).flatMap((p) => ('text' in p ? linksIn(p.text) : []));
  const home = (r: Ref) => (r.game === links.gameId ? links.threads.resolve(r.key) : r.key);
  // Not the chat it's in.
  const elsewhere = (r: Ref) => !(r.game === links.gameId && home(r) === links.here);
  const picked = refs(body), pasted = urls.map((u) => chatLink(u, ownHosts())).filter((r) => r !== null);
  const to = new Map<string, Ref & { chat: boolean }>();
  for (const [list, chat] of [[picked, false], [pasted, true]] as const) for (const r of list) {
    const key = home(r), id = `${r.game}|${key}`;
    if (elsewhere(r) && !to.has(id)) to.set(id, { game: r.game, key, chat });
  }
  if (!to.size) {
    if (picked.length || pasted.length) return null;
    const video = urls.map((u) => ({ u, v: youTube(u) })).find((x) => x.v);
    return video ? <VideoCard url={video.u} id={video.v!.id} start={video.v!.start} /> : null;
  }
  return (
    <>
      {[...to.values()].slice(0, MAX_CARDS).map((r, i) => {
        const info = i > 0 || links.cards || r.game !== links.gameId ? null : links.threads.info(r.key);
        return info && info.kind !== 'unknown' ? (
          <div key={r.game + r.key} className="text-left">
            <ThreadCard as="div" info={info} messages={links.threads.inThread(r.key)} onOpen={() => links.open(r.key)} />
          </div>
        ) : <ThingCard key={r.game + r.key} at={r} chat={r.chat} url={window.location.origin + chatHref(r.game, r.key)} onLeave={links.leave} />;
      })}
    </>
  );
}
/** Cards under a message at most; the rest read as names. */
const MAX_CARDS = 6;

/** What a message box keeps beside its words while the page lives (src/lib/unsent-chat.ts): its words as the runs they're in,
 *  with what's placed between them. */
interface KeptBox extends InBox<BoxItem> { poll: DraftChoice[] | null; hours: number }

/** What a message carries besides its words. */
export interface Extra { attachments: Attachment[]; replyTo: number | null; poll?: { options: PollOption[]; ends_at: string } | null }

/** The first words of a message, for a quote or a "Replying to" line. */
const gist = (m: ChatMessage, links: ChatLinksValue | null) => {
  const said = plainRefs(m.body, (r) => refName(r, links) ?? 'a thread', (id) => links?.threads.personName(id) ?? 'someone').trim();
  const words = withoutOwnLinks(said, ownHosts()) || (said && 'A link');
  if (m.poll) return `Poll: ${words}`;
  return words || (m.attachments.length ? (m.attachments.length > 1 ? `${m.attachments.length} pictures` : 'A picture') : '');
};

/** On one message at most: the pictures the database takes, and as many videos. */
const MAX_PICTURES = 4, MAX_VIDEOS = 4;
let boxItems = 0;

/** A sent message back in the box, to change: its words as runs, with its pictures and videos between them where they
 *  are, and any picture that was only attached at the end. Pictures can be moved, never taken off or added. */
function placedOf(body: string, attachments: Attachment[], decode: (text: string) => ReturnType<typeof decodeRefs>) {
  const blocks = splitMedia(body).filter((b) => !('picture' in b) || attachments[b.picture]);
  const there = new Set(blocks.flatMap((b) => ('picture' in b ? [b.picture] : [])));
  const all = [...blocks, ...attachments.flatMap((_, i): MediaBlock[] => (there.has(i) ? [] : [{ picture: i }]))];
  const media = all.flatMap((b): BoxItem[] => ('text' in b ? [] : 'picture' in b
    ? [{ id: ++boxItems, kind: 'picture', preview: imageUrl(attachments[b.picture].path), sent: b.picture, shape: attachments[b.picture] }]
    : [{ id: ++boxItems, kind: 'video', video: b.video, url: watchUrl(b.video.id, b.video.start), info: null, sent: true }]));
  // Decoded as one text, so a name means the same thing in every run; each thing's place is held by a mark no one types.
  const { text, picked } = decode(all.map((b) => ('text' in b ? b.text : '\uE000')).join('\n'));
  return { text, picked, placed: media.length ? { texts: text.split(/\n?\uE000\n?/), media } : undefined };
}

/**
 * The message box: a text field that grows to several lines, a picture button, a spoiler
 * switch and Send. Visitors get a sign-in button. Typing "#" lists things to point at, in any game
 * (#esh finds Eshmel), and "@" lists people (@an finds Ana); picking writes #Eshmel or @Ana, and
 * sending turns them into links. "/" in an empty box lists shortcuts to the buttons around it
 * (src/lib/chat-commands.ts). Pictures can also be pasted in.
 *
 * A picture goes under the line the cursor is on, as a small row between the words, and so does a YouTube link pasted on a
 * line of its own (Build 65, docs/forums.md, "Media anywhere in a post"). The words are then several runs, each a plain
 * text field of its own, with the rows between them (BoxMedia.tsx); "#", "@" and the keys work in whichever has the cursor.
 */
export function Composer({ me, placeholder, label, onSend, id, compact = false, replyTo = null, onCancelReply, signInNext, post, edit, keep, here = NOBODY, about = null, onTyping }: {
  me: Villager | null | undefined; placeholder: string; onSend: (body: string, spoiler: boolean, extra: Extra) => Promise<string | null>;
  /** What the box is called, where there's more than one on the page. */
  label?: string;
  /** Where signing in comes back to (a Draft's talk over the app reopens itself there). */
  signInNext?: string;
  /** The stream's box has an id, so "Say hi" can put the cursor in it. */
  id?: string;
  /** Inside a thread's card: smaller, no pictures, and no sign-in button (the stream's box has one). */
  compact?: boolean;
  /** Writing a new forum post: a taller box whose words are optional, `ready` once it has a title. Enter starts a new
   *  line. `words`: they aren't optional (its title is written for them). */
  post?: { ready: boolean; words?: boolean };
  /** Changing a message already sent: its words, whether it may go without any (`bare`), and `ready` where something
   *  else has to be right first. `placed`: its words as runs, with the pictures and videos it has between them. */
  edit?: { text: string; picked: { label: string; mark: '#' | '@'; token: string }[]; bare: boolean; ready?: boolean; placed?: InBox<BoxItem>; onCancel: () => void };
  /** The message being answered, quoted above the box until it's sent or cancelled. */
  replyTo?: ChatMessage | null;
  onCancelReply?: () => void;
  /** Keeps what's typed under this name (and finds it under the older ones after it), so leaving the chat and coming back
   *  loses nothing (src/lib/unsent-chat.ts). */
  keep?: string[];
  /** Who has spoken in this chat, for "@": they're offered first, then anyone else. */
  here?: ChatMessage['author'][];
  /** What this chat is about, for its "/" shortcuts. */
  about?: ThreadInfo | null;
  /** An open chat's box: it's being typed in (`true`), or was emptied or sent (useTyping). */
  onTyping?: (typing: boolean) => void;
}) {
  const [kept] = useState(() => recall<KeptBox>(keep ?? []));
  // The words, as the runs they're in, and what's placed between each two. With nothing placed it's one run: the box as it always was.
  const [box, setBox] = useState<InBox<BoxItem>>(() => (Array.isArray(kept?.rest?.texts) ? { texts: kept.rest.texts, media: kept.rest.media } : edit?.placed ?? { texts: [kept?.text ?? edit?.text ?? ''], media: [] }));
  const { texts, media } = box, many = media.length > 0;
  /** The run the cursor is in: what "#", "@" and "/" read. */
  const [active, setActive] = useState(0);
  const at = Math.min(active, texts.length - 1), text = texts[at];
  /** All of it, for what only asks whether there are words. */
  const whole = texts.filter((t) => t.trim()).join('\n');
  const setText = (said: string) => setBox((b) => ({ ...b, texts: b.texts.map((t, i) => (i === at ? said : t)) }));
  const field = useRef<HTMLTextAreaElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [spoiler, setSpoiler] = useState(kept?.spoiler ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const links = useContext(ChatLinks);
  const [caret, setCaret] = useState(0);
  /** Whether the cursor has ever been in the box: until then, things go at the end. */
  const touched = useRef(false);
  const [picked, setPicked] = useState<{ label: string; mark: '#' | '@'; token: string }[]>(kept?.picked ?? edit?.picked ?? []);
  const [sel, setSel] = useState(0);
  const [hidden, setHidden] = useState(false);
  // A poll being written: its choices and how long it runs. The question is the box's words.
  const [pollChoices, setPollChoices] = useState<DraftChoice[] | null>(kept?.rest?.poll ?? null);
  const [hours, setHours] = useState<number>(kept?.rest?.hours ?? DEFAULT_HOURS);
  const keepAs = keep?.join('\n');
  // Kept as it's typed. After a refresh only the words are left, read once the page has started.
  const started = useRef(Boolean(kept));
  useEffect(() => {
    if (keepAs === undefined) return;
    const keys = keepAs.split('\n');
    if (!started.current) {
      started.current = true;
      const words = whole || media.length ? null : recallWords(keys);
      if (words) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- reading this tab's storage after hydration
        setBox({ texts: [words.text], media: [] }); setPicked(words.picked); setSpoiler(words.spoiler);
        return;
      }
    }
    remember(keys, { text: many ? whole : texts[0], picked, spoiler, rest: { texts, media, poll: pollChoices, hours } satisfies KeptBox }, !texts.some(Boolean) && !media.length && !pollChoices);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `whole` and `many` are worked out from the runs
  }, [keepAs, texts, media, picked, spoiler, pollChoices, hours]);

  const lines = post ? 8 : 5;
  const listId = useId();
  const names = picked.filter((p) => p.mark === '#').map((p) => p.label);
  const typed = links ? typedMark(text, Math.min(caret, text.length), names) : null;
  // Closed with Escape: that one stays closed while it's typed on.
  const [shut, setShut] = useState<number | null>(null);
  const hash = typed?.mark === '#' && !hidden && shut !== typed.start ? typed.query : null;
  const named = usePickThings(hash, links?.gameId ?? '', links?.threads.options ?? NOBODY, links?.spoilers);
  // "#my map": the player's own, once shared (docs/blocks/world.md, "My map").
  const maps = useMyMapThings(hash, me?.id, links?.gameId ?? '');
  // And their shared sheets, by name (docs/blocks/planner.md, "Sheets").
  const sheets = useSheetThings(hash, me?.id, links?.gameId ?? '');
  const things = maps.length || sheets.length ? [...maps, ...sheets, ...named].slice(0, PICK_ROWS) : named;
  const games = useGames();
  const router = useRouter();
  const [buttons, setButtons] = useState<CommandChat['buttons']>({});
  const place = useChatPlace();
  const chat: CommandChat = { place, buttons, entry: about?.entry?.name, block: about?.block ? { page: about.block.page.id, id: about.block.id, title: about.block.title } : null };
  const command = links && !post && !edit && !many && !pollChoices ? typedCommand(text) : null;
  const commands = command !== null && !hidden && shut !== 0 ? commandsFor(chat, command) : [];
  const byName = (list: { id: string; name: string; username: string }[]) => rank(list, typed!.query, (p) => ({ name: p.name, text: p.username }));
  const found = usePeople(typed?.mark === '@' && !hidden ? typed.query : null);
  const people = typed?.mark === '@' && links && shut !== typed.start ? peopleFor(byName(here), [...byName(links.threads.people), ...found], me?.id) : [];
  // The mods, for "@" (docs/staff.md, "Calling the mods"): this game's first.
  const calls = modTags(games, (place.scope === 'game' && place.game) || null);
  const mods = typed?.mark === '@' && links && shut !== typed.start ? findModTags(calls, games, typed.query) : [];
  const modRows = mods.map((t) => ({ key: t.token, row: <ModTagRow tag={t} />, choose: () => pick(t.label, t.token) }));
  // The rows of whichever list is open, and what choosing each does.
  type Choice = { key: string; row: React.ReactNode; choose: () => void };
  const withMods = (list: Choice[]): Choice[] => (tagsFirst(typed?.query ?? '') ? [...modRows, ...list] : [...list, ...modRows]);
  const choices: Choice[] = commands.length
    ? commands.map((c) => ({ key: `/${c.name}`, row: <CommandRow command={c} chat={chat} />, choose: () => run(c) }))
    : typed?.mark === '#' ? things.map((t) => ({ key: `${t.game}|${t.key}`, row: <ThingRow thing={t} />, choose: () => pickThing(t) }))
    : withMods(people.map((p) => ({ key: p.id, choose: () => pick(p.name, mentionToken(p.id)), row: (
      <span className="flex min-w-0 items-baseline gap-2 text-sm"><span className="shrink-0 font-bold">@{p.name}</span><span className="min-w-0 truncate text-xs text-muted">@{p.username}</span></span>
    ) })));
  const picking = !hidden && choices.length > 0;
  // "@" with no one to pick says why, so it doesn't look broken; so does a lone "#" where there's no game to list from.
  const nobody = !typed || !links || hidden || shut === typed.start || choices.length ? null
    : typed.mark === '@' ? (typed.query ? 'No one by that name.' : 'Type a name to tag someone.')
    : typed.query ? null : 'Type a name to add a list or anything in one, from any game.';
  const chips = stillIn(texts.join('\n'), picked).filter((p) => p.mark === '#');
  // The box grows with what's written, up to five lines (a new post, eight), then scrolls inside itself. An empty box keeps
  // its natural one-line size: a box drawn while hidden (a phone's Build tab, the chat still
  // loading) measures nothing, and pinning that would leave it squashed until you typed.
  // With things placed in it, each run is as tall as its words, and the whole of it scrolls (`.box-flow`).
  useEffect(() => {
    const all = many ? [...area.current?.querySelectorAll('textarea') ?? []] : field.current ? [field.current] : [];
    for (const el of all) {
      el.style.height = 'auto';
      if ((!many && !el.value) || !el.scrollHeight) continue;
      const { lineHeight, paddingTop, paddingBottom } = getComputedStyle(el);
      el.style.height = `${many ? el.scrollHeight : Math.min(el.scrollHeight, lines * parseFloat(lineHeight) + parseFloat(paddingTop) + parseFloat(paddingBottom))}px`;
    }
    // Typing at the end of a run that has grown past the box's edge: the line being written stays in view.
    const flow = area.current, on = document.activeElement;
    if (many && flow && on instanceof HTMLTextAreaElement && flow.contains(on) && on.selectionStart === on.value.length) {
      const over = on.getBoundingClientRect().bottom - flow.getBoundingClientRect().bottom;
      if (over > 0) flow.scrollTop += over + 4;
    }
  }, [texts, many, lines]);
  // Choosing Reply puts the cursor in the box.
  useEffect(() => { if (replyTo) field.current?.focus(); }, [replyTo]);
  // "Reply…" on the home's card came here to type.
  useReplyNow(field, edit ? undefined : keepAs, me);
  // Editing opens with the cursor after the last word.
  const editing = Boolean(edit);
  useEffect(() => { const el = field.current; if (editing && el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, [editing]);
  // After something was put in the box: the cursor goes to the run it was meant for, once that run is drawn.
  const cursorTo = useRef<{ seg: number; caret: number } | null>(null);
  useEffect(() => {
    const to = cursorTo.current;
    if (!to) return;
    cursorTo.current = null;
    const el = area.current?.querySelector<HTMLTextAreaElement>(`textarea[data-seg="${to.seg}"]`);
    if (el) { el.focus(); el.setSelectionRange(to.caret, to.caret); el.scrollIntoView({ block: 'nearest' }); }
  });
  const moving = useMediaDrag(area, texts, (from, seg, line) => setBox((b) => moveMedia(b, from, seg, line)));

  if (me === null) return compact ? null : <div className="chat-box mt-auto p-2"><SignInPrompt next={signInNext} forWhat="join the talk">Sign in to chat</SignInPrompt></div>;

  const pick = (label: string, token: string) => {
    if (!typed) return;
    const next = insertPick(text, typed.start, Math.min(caret, text.length), label, typed.mark);
    setText(next.text);
    setCaret(next.caret);
    setPicked((p) => [...p.filter((x) => !(x.label === label && x.mark === typed.mark)), { label, mark: typed.mark, token }]);
    setSel(0);
    requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(next.caret, next.caret); });
  };
  const pickThing = (t: GameThing) => {
    const token = refToken({ game: t.game, key: t.key });
    pick(pickLabel(t.name, token, games.find((g) => g.id === t.game)?.shortTitle ?? t.game, chips), token);
  };
  // A shortcut leaves the box empty and does what its button does.
  const run = (c: ChatCommand) => {
    const el = field.current;
    setText(''); setCaret(0); setSel(0);
    if (c.press) { if (el) press(el, c.press); return; }
    if (keep) forget(keep);
    links?.leave?.();
    router.push(c.go!(chat));
  };
  const unpick = (p: (typeof picked)[number]) => {
    setBox((b) => ({ ...b, texts: b.texts.map((t) => dropPick(t, p)) }));
    setPicked((all) => all.filter((x) => x !== p));
    field.current?.focus();
  };

  const pictureCount = media.filter((m) => m.kind === 'picture').length, videoCount = media.length - pictureCount;
  /**
   * Puts things under the line the cursor is on. The cursor then goes under them when that line has words (the next step of
   * an answer), and stays above them in an empty run: words, then a picture, is how a quick message has always read.
   * `instead`: in place of that line, which is empty (a link pasted on it).
   */
  const put = (items: BoxItem[], instead = false) => {
    const c = touched.current ? Math.min(caret, text.length) : text.length;
    const before = text.slice(0, c), line = before.split('\n').length;
    setBox((b) => {
      let d = b;
      if (instead) {
        const rows = (b.texts[at] ?? '').split('\n');
        rows.splice(line - 1, 1);
        d = { ...b, texts: b.texts.map((t, i) => (i === at ? rows.join('\n') : t)) };
      }
      items.forEach((it, k) => { d = placeMedia(d, at + k, k ? 0 : instead ? line - 1 : line, it); });
      return d;
    });
    const under = instead || Boolean(before.trim());
    if (under) { setActive(at + items.length); setCaret(0); cursorTo.current = { seg: at + items.length, caret: 0 }; }
  };
  const addPictures = (list: FileList | File[]) => {
    const images = [...list].filter((f) => f.type.startsWith('image/'));
    if (!images.length) return;
    const room = Math.max(0, MAX_PICTURES - pictureCount);
    setError(images.length > room ? 'Four pictures at most on one message.' : '');
    if (room) put(images.slice(0, room).map((file): BoxItem => ({ id: ++boxItems, kind: 'picture', file, preview: URL.createObjectURL(file) })));
  };
  /** Takes one out; a video that couldn't be shown leaves its link where it was (`leave`). */
  const dropItem = (itemId: number, leave = '') => setBox((b) => {
    const j = b.media.findIndex((m) => m.id === itemId), it = b.media[j];
    if (!it) return b;
    if (it.kind === 'picture' && it.file) URL.revokeObjectURL(it.preview);
    const d = takeMedia(b, j);
    return leave ? { ...d, texts: d.texts.map((t, i) => (i === j ? [b.texts[j], leave, b.texts[j + 1]].filter((x) => x !== '').join('\n') : t)) } : d;
  });
  // A YouTube link pasted on a line of its own: the video, once the village knows it can be played (docs/blocks/videos.md).
  const addVideo = (video: PostVideo, url: string) => {
    const item: BoxItem = { id: ++boxItems, kind: 'video', video, url, info: null };
    put([item], true);
    lookUpVideo(video.id).then((got) => {
      if (typeof got === 'string') { dropItem(item.id, url); setError(got); return; }
      setBox((b) => ({ ...b, media: b.media.map((m) => (m.id === item.id ? { ...item, info: got } : m)) }));
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Editing tells nobody, so a tag typed into an old message stays words.
    const code = (t: string) => (edit ? encodeRefs(t, picked) : encodeModTags(encodeRefs(t, picked), calls));
    // Each run, then what's under it. A video still being checked goes as the link it was pasted as.
    const { body, pictures: order } = buildBody(texts.flatMap((t, i): Draft[] => {
      const m = media[i];
      return [{ text: code(t) }, ...(!m ? [] : m.kind === 'picture' ? [{ picture: m.sent ?? i }] : m.info || m.sent ? [{ video: m.video }] : [{ text: m.url }])];
    }), Boolean(edit));
    if (busy || !me || !links) return;
    if (pollChoices) {
      // A post's title is its poll's question (the button waits for one), so its words stay optional.
      const problem = pollProblem(post ? 'title' : whole, pollChoices);
      if (problem) { setError(problem); return; }
    } else if (post || edit ? !canSend : !body && !order.length) return;
    if (body.length > (post ? 3800 : 4000)) { setError(`${post ? 3800 : 4000} characters at most.`); return; }
    setBusy(true);
    onTyping?.(false);
    const attachments: Attachment[] = [];
    for (const n of pollChoices || edit ? [] : order) {
      const p = media[n];
      if (p?.kind !== 'picture' || !p.file) continue;
      const up = await uploadChatImage(links.folder ?? links.gameId, me.id, p.file);
      if (typeof up === 'string') { setBusy(false); setError(up); return; }
      attachments.push(up);
    }
    // A poll's choices: their pictures go up first, then the poll goes with the question.
    let poll: Extra['poll'] = null;
    if (pollChoices) {
      const options: PollOption[] = [];
      for (const c of pollChoices.filter((x) => x.label.trim())) {
        if (!c.file) { options.push({ label: c.label }); continue; }
        const up = await uploadChatImage(links.folder ?? links.gameId, me.id, c.file);
        if (typeof up === 'string') { setBusy(false); setError(up); return; }
        options.push({ label: c.label, image: up });
      }
      poll = pollToSend(options, hours);
    }
    const err = await onSend(body, spoiler, { attachments, replyTo: replyTo?.id ?? null, poll });
    setBusy(false);
    setError(err ?? '');
    if (!err && !edit) {
      // Sent, even if the player has moved on to another chat meanwhile.
      if (keep) forget(keep);
      setSpoiler(false); setPicked([]); setCaret(0); setActive(0);
      for (const m of media) if (m.kind === 'picture' && m.file) URL.revokeObjectURL(m.preview);
      setBox({ texts: [''], media: [] });
      pollChoices?.forEach((c) => c.preview && URL.revokeObjectURL(c.preview));
      setPollChoices(null); setHours(DEFAULT_HOURS);
      onCancelReply?.();
    }
  };
  // Small to look at, 44px to tap on a phone.
  const size = 'tap tap-room-28 size-7';
  const track = (el: HTMLTextAreaElement) => setCaret(el.selectionStart ?? el.value.length);
  // Enter sends and Shift+Enter starts a new line. On a phone (no hover, an on-screen keyboard)
  // Enter starts a new line, and the Send button sends.
  const enterSends = () => !post && typeof window !== 'undefined' && !window.matchMedia('(hover: none)').matches;
  const canSend = edit ? edit.ready !== false && (edit.bare || Boolean(whole)) : post ? post.ready && (!post.words || Boolean(whole)) : Boolean(whole || (media.length && !pollChoices));
  const startPoll = () => {
    setPollChoices([{ label: '' }, { label: '' }]);
    setError('');
    // The box is already there, so the cursor goes straight into it for the question.
    field.current?.focus();
  };
  const endPoll = () => {
    pollChoices?.forEach((c) => c.preview && URL.revokeObjectURL(c.preview));
    setPollChoices(null);
    setError('');
  };
  const most = post ? 3800 : 4000, used = texts.reduce((n, t) => n + t.length + 1, 0) + media.length * 24;
  const newPictures = media.filter((m) => m.kind === 'picture' && m.file).length;
  /** One run of words: the box itself when nothing is placed in it. */
  const run_ = (said: string, i: number) => (
    <textarea key={`t${i}`} ref={i === at ? field : undefined} data-seg={i} id={i === 0 ? id : undefined} value={said} maxLength={Math.max(said.length, most - (used - said.length - 1))} disabled={me === undefined} rows={post && !many ? 4 : 1}
      onChange={(e) => {
        const now = e.target.value;
        setBox((b) => ({ ...b, texts: b.texts.map((t, j) => (j === i ? now : t)) }));
        setActive(i); track(e.target); setHidden(false); setSel(0); if (error) setError('');
        const slash = many ? null : typedCommand(now);
        onTyping?.(Boolean(now.trim() || texts.some((t, j) => j !== i && t.trim())) && slash === null);
        if (slash !== null) setButtons(buttonsNear(e.target));
        if (shut !== null && shut !== (slash !== null ? 0 : typedMark(now, e.target.selectionStart ?? now.length, names)?.start)) setShut(null);
      }}
      onSelect={(e) => { if (i === at) track(e.currentTarget); }}
      onPaste={(e) => {
        if (compact) return;
        if (e.clipboardData.files.length) { e.preventDefault(); addPictures(e.clipboardData.files); return; }
        // A YouTube link, and nothing else, onto an empty line.
        const el = e.currentTarget, pasted = e.clipboardData.getData('text').trim(), video = pasted && !/\s/.test(pasted) ? parseVideoLink(pasted) : null;
        if (!video || pollChoices || !/(^|\n)[ \t]*$/.test(el.value.slice(0, el.selectionStart)) || !/^[ \t]*(\n|$)/.test(el.value.slice(el.selectionEnd))) return;
        e.preventDefault();
        if (videoCount >= MAX_VIDEOS) { setError('Four videos at most on one message.'); return; }
        addVideo(video, pasted);
      }}
      onBlur={() => setHidden(true)}
      onFocus={(e) => {
        const el = e.currentTarget;
        touched.current = true;
        setActive(i); track(el); setHidden(false);
        // A box in a page that scrolls (a forum's list): once the keyboard is up, make sure it's above it. An open
        // chat's own box is always there (useKeyboard.ts), and moving the page for it would only make it jump.
        setTimeout(() => { if (document.activeElement === el && !el.closest('[data-open-chat], .above-keyboard')) el.scrollIntoView({ block: 'nearest' }); }, 350);
      }}
      onKeyDown={(e) => {
        if (!picking) {
          if (e.key === 'Escape' && edit) { e.preventDefault(); e.stopPropagation(); edit.onCancel(); return; }
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && enterSends()) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); }
          return;
        }
        if (e.key === 'ArrowDown') { e.preventDefault(); setSel((sel + 1) % choices.length); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((sel - 1 + choices.length) % choices.length); }
        else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); choices[Math.min(sel, choices.length - 1)].choose(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setShut(commands.length ? 0 : typed?.start ?? null); }
      }}
      role="combobox" aria-expanded={picking && i === at} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={picking && i === at ? `${listId}-${Math.min(sel, choices.length - 1)}` : undefined}
      className={'min-w-0 resize-none bg-transparent outline-none placeholder:text-muted ' + (pollChoices && !post ? 'font-bold placeholder:font-normal ' : '')
        + (many ? 'block w-full overflow-hidden ' + (compact ? 'px-2.5 text-sm leading-5' : 'px-3 leading-6')
          : 'flex-1 self-center overflow-y-auto ' + (compact ? 'px-2.5 py-1 text-sm leading-5' : 'min-h-10 w-full self-stretch px-3 pb-0.5 pt-2 leading-6'))}
      placeholder={many ? (said || texts.length > 2 || i ? 'Write here' : placeholder) : pollChoices && !post ? 'Ask your question' : compact || edit || post?.words ? placeholder : `${placeholder} · # to add a list`}
      aria-label={many && i ? `${label ?? placeholder}, part ${i + 1}` : pollChoices && !post ? 'The poll question' : label ?? placeholder} />
  );

  return (
    <div className={'relative ' + (compact ? '' : 'chat-box mt-auto p-2')}>
      {picking && (
        <ul id={listId} role="listbox" aria-label={commands.length ? 'Shortcuts' : typed?.mark === '#' ? 'Point at something' : 'Mention someone'} className="absolute inset-x-0 bottom-full z-(--z-pop) mb-2 max-h-[min(23rem,calc(var(--vv-h,100dvh)*0.45))] overflow-y-auto overscroll-contain rounded-2xl bg-card p-1 text-ink shadow-soft ring-1 ring-line">
          {choices.map((o, i) => (
            <li key={o.key} id={`${listId}-${i}`} role="option" aria-selected={i === sel} ref={i === sel ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}>
              <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={o.choose} onMouseEnter={() => setSel(i)}
                className={'flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 py-1 text-left ' + (i === sel ? 'bg-card-2 ring-1 ring-ink' : '')}>
                {o.row}
              </button>
            </li>
          ))}
        </ul>
      )}
      {nobody && (
        <p role="status" className="absolute inset-x-0 bottom-full z-(--z-pop) mb-2 rounded-2xl bg-card px-3 py-2 text-sm text-muted shadow-soft ring-1 ring-line">{nobody}</p>
      )}
      {chips.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1.5">{chips.map((p) => <PickChip key={p.token} token={p.token} label={p.label} onRemove={() => unpick(p)} />)}</div>
      )}
      {replyTo && (
        <div className="mb-1.5 flex items-center gap-2 rounded-xl bg-card-2 px-3 py-1.5 text-xs text-ink ring-1 ring-line">
          <CornerUpLeft size={13} className="shrink-0 text-muted" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">Replying to <b>{replyTo.author.id === me?.id ? 'yourself' : replyTo.author.name}</b>: {gist(replyTo, links)}</span>
          <button type="button" onClick={onCancelReply} aria-label="Don't reply" className="tap grid size-5 shrink-0 place-items-center rounded-full text-muted hover:bg-card hover:text-ink">
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      )}
      {/* The whole box takes a click: the text field fills its height, and a click on its edge lands in the field. */}
      <form onSubmit={submit} onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); field.current?.focus(); } }}
        // In the chat: a roomy box, the words on top and a toolbar under them, like a work tool.
        // In a small card: one row.
        className={'cursor-text bg-card text-ink ring-1 ring-line ' + (compact
          ? 'flex items-end gap-1.5 rounded-[1.25rem] p-1 focus-within:ring-2 focus-within:ring-sky'
          : 'grid rounded-lg focus-within:ring-2 focus-within:ring-signal')}>
        {/* With nothing placed, the one run is the box, as it always was; with something, the runs and rows scroll together. */}
        <div ref={area} data-box-flow={many ? '' : undefined} className={many ? 'box-flow thin-scroll relative grid min-w-0 flex-1 content-start gap-1 overflow-y-auto overscroll-contain ' + (compact ? 'py-1' : 'pb-1 pt-2') : 'contents'}>
          {texts.flatMap((said, i) => {
            const it = media[i];
            return [run_(said, i), ...(it ? [
              <BoxMediaRow key={`m${it.id}`} item={it} blur={spoiler} dragging={moving.drag?.from === i} {...moving.rowProps(i)}
                onStep={(dir) => setBox((b) => stepMedia(b, i, dir))}
                // A picture already on a sent message stays on it: only where it shows can change.
                onRemove={it.kind === 'picture' && it.sent !== undefined ? undefined : () => { dropItem(it.id); setError(''); }} />,
            ] : [])];
          })}
          {moving.drag && <div aria-hidden="true" data-drop-line className="pointer-events-none absolute inset-x-2 h-[3px] -translate-y-1/2 rounded-full bg-(--forum-accent,var(--signal))" style={{ top: moving.drag.at }} />}
        </div>
        {pollChoices && !compact && <PollForm choices={pollChoices} onChoices={setPollChoices} hours={hours} onHours={setHours} onRemove={endPoll} hint={post ? 'the title is the question' : undefined} />}
        <div className={compact ? 'contents' : 'flex items-center gap-0.5 px-1 pb-1'}>
        {!compact && (
          <>
            <input ref={files} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple className="hidden"
              onChange={(e) => { if (e.target.files) addPictures(e.target.files); e.target.value = ''; }} />
            <Tip text="Add a picture under the line you're on (or paste one)" className="shrink-0">
              <button type="button" onClick={() => files.current?.click()} disabled={pictureCount >= MAX_PICTURES || Boolean(pollChoices)}
                className={'grid place-items-center rounded-lg text-muted hover:bg-card-2 hover:text-ink disabled:opacity-40 ' + size}>
                <ImagePlus size={16} aria-hidden="true" /><span className="sr-only">Add a picture</span>
              </button>
            </Tip>
            <Tip text={pollChoices ? 'Remove the poll' : 'Make a poll: ask, and let people pick'} className="shrink-0">
              <button type="button" onClick={pollChoices ? endPoll : startPoll} aria-pressed={Boolean(pollChoices)} disabled={many}
                className={'grid place-items-center rounded-lg disabled:opacity-40 ' + size + ' ' + (pollChoices ? 'bg-ink text-paper' : 'text-muted hover:bg-card-2 hover:text-ink')}>
                <ChartBarBig size={16} aria-hidden="true" /><span className="sr-only">Poll</span>
              </button>
            </Tip>
          </>
        )}
        {!edit && <Tip text="Spoiler: hide this message behind a tap" className="shrink-0">
          <button type="button" onClick={() => setSpoiler(!spoiler)} aria-pressed={spoiler}
            className={'grid place-items-center ' + (compact ? 'rounded-full ' : 'rounded-lg ') + size + ' ' + (spoiler ? 'bg-ink text-paper' : 'text-muted hover:bg-card-2 hover:text-ink')}>
            <EyeOff size={compact ? 14 : 16} aria-hidden="true" /><span className="sr-only">Spoiler</span>
          </button>
        </Tip>}
        {!compact && <span className="ml-1 hidden truncate text-xs text-muted sm:inline">@ a person</span>}
        {edit ? (
          <button disabled={busy || !canSend} className="btn-primary h-7 shrink-0 rounded-full px-3 text-xs font-bold disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
        ) : compact ? (
          <button disabled={busy || !canSend} className={'btn-primary grid place-items-center rounded-full disabled:opacity-50 ' + size} aria-label={busy ? 'Sending' : 'Send'}>
            <Send size={14} aria-hidden="true" />
          </button>
        ) : (
          <button disabled={busy || !canSend} className="btn-primary tap ml-auto inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-sm font-bold disabled:opacity-50">
            {busy ? 'Sending…' : post ? 'Post' : pollChoices ? 'Post poll' : 'Send'}<Send size={14} aria-hidden="true" />
          </button>
        )}
        </div>
      </form>
      {spoiler && <p className="mt-1 px-3 text-xs opacity-70">Hidden behind a tap until someone chooses to read it.</p>}
      {many && !busy && !edit && <p data-box-hint className="mt-1 px-3 text-xs opacity-70"><span className="[@media(hover:none)]:hidden">Drag a picture or video to move it.</span><span className="[@media(hover:hover)]:hidden">Press and hold a picture or video to move it.</span></p>}
      {busy && newPictures > 0 && <p role="status" className="mt-1 px-3 text-xs opacity-70">Sending your picture{newPictures > 1 ? 's' : ''}…</p>}
      {error && <p role="status" className="mt-1 w-fit rounded-full bg-berry-soft px-3 text-sm text-berry">{error}</p>}
    </div>
  );
}

const NOBODY: never[] = [];

/** Sends a message into a thread, stored under its key and tagged with its Page. */
export function sendToThread(live: ThreadData, info: ThreadInfo) {
  return (body: string, spoiler: boolean, extra?: Extra) => live.send(body, {
    blockKey: info.block?.page.id ?? null, threadKey: info.key,
    draftId: info.kind === 'new' ? info.drafts.at(-1)?.id ?? null : null, spoiler, ...extra,
  });
}

/** Where a chat's unsent words are kept: under its own name, or one it had before (a new entry's update). */
export const keepNames = (gameId: string, info: ThreadInfo) => [...new Set([info.key, ...info.storedKeys])].map((k) => chatId(gameId, k));

/** A thread in the stream: what it's about, its latest words, and a box to reply right there. */
function ThreadCard({ info, messages, onOpen, as: Box = 'li' }: {
  info: ThreadInfo; messages: ChatMessage[]; onOpen: () => void;
  /** A row in the stream (lined up with the words above it); a plain box under a message that points at it. */
  as?: 'li' | 'div';
}) {
  const links = useContext(ChatLinks);
  const talk = messages.filter((m) => !m.removed && m.kind !== 'system');
  const last = talk.at(-1);
  // One line, like a thread summary in a work chat: what it's about, how many replies, the
  // latest words, and Chat. Its picture and name open the thing itself, the rest its chat (Matt, 2026-12-23). Its Page
  // color runs down the left edge.
  const href = links && subjectHref(links.gameId, info);
  const name = <><ThreadIcon info={info} tiny /><b className="min-w-0 truncate">{info.title}</b></>;
  return (
    <Box className={Box === 'li' ? 'py-1 pl-[54px] pr-3' : 'mt-1.5'}>
      <div className="flex w-full min-w-0 items-stretch rounded-xl border-l-[3px] bg-card-2/60 text-left text-[13px] ring-1 ring-line hover:bg-card hover:ring-ink"
        style={{ borderLeftColor: info.block ? `var(--${info.block.page.tint})` : 'var(--ink)' }}>
        {href ? <Link href={href} onClick={links?.leave} className="flex min-w-0 max-w-[60%] items-center gap-2 py-1.5 pl-2 hover:underline">{name}</Link>
          : <span className="flex min-w-0 max-w-[60%] items-center gap-2 py-1.5 pl-2">{name}</span>}
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pl-1 pr-2 text-left">
        <span className="min-w-0 flex-1 truncate">
          <span className="sr-only">{info.title}</span>
          <span className="text-muted">
            {'· '}{talk.length ? `${talk.length} ${talk.length === 1 ? 'reply' : 'replies'}` : 'no replies yet'}
            {last ? ` · ${last.author.name}: ${last.spoiler ? 'Spoiler' : gist(last, links)}` : ''}
          </span>
        </span>
        {last && <time dateTime={last.createdAt} className="shrink-0 text-xs text-muted">{clock(last.createdAt)}</time>}
        <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-sky">Chat<PanelRight size={13} aria-hidden="true" /></span>
        </button>
      </div>
    </Box>
  );
}

/** The message being answered in a chat, kept while the page lives, like the words in its box. */
const replying = new Map<string, ChatMessage>();
function useReplyTo(chat: string) {
  const [replyTo, set] = useState<ChatMessage | null>(() => replying.get(chat) ?? null);
  const setReplyTo = useCallback((m: ChatMessage | null) => { if (m) replying.set(chat, m); else replying.delete(chat); set(m); }, [chat]);
  return [replyTo, setReplyTo] as const;
}

/** Keeps the newest message in view, unless you've scrolled up to read. */
function useStickToBottom(lastId: number | undefined, me: Villager | null | undefined, lastAuthor?: string) {
  const el = useRef<HTMLUListElement | null>(null);
  const stick = useRef(true);
  /** Where the list was last known to be, to tell a move the browser hasn't reported yet. */
  const at = useRef(0);
  const watcher = useRef<{ disconnect: () => void } | null>(null);
  const settle = useCallback((node: HTMLUListElement, mine = false) => {
    // Moved up to a message (the last one read, a linked one) with the scroll event still to come: leave it there.
    const left = node.scrollHeight - node.scrollTop - node.clientHeight;
    if (node.scrollTop < at.current - 2 && left > 2) stick.current = left < 80;
    if (stick.current || mine) node.scrollTop = node.scrollHeight;
    at.current = node.scrollTop;
  }, []);
  useEffect(() => {
    if (el.current) settle(el.current, Boolean(me && lastAuthor === me.id));
  }, [lastId, me, lastAuthor, settle]);
  // The list only appears once the chat has loaded, so it's set up as it appears: it opens at
  // the newest message, and when it gets shorter (a phone keyboard opening, the window
  // resizing), or something in it grows (a linked entry's card filling in), the newest message stays in view if that's
  // where you were.
  const list = useCallback((node: HTMLUListElement | null) => {
    el.current = node;
    watcher.current?.disconnect();
    watcher.current = null;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
    if (typeof ResizeObserver === 'undefined') return;
    at.current = node.scrollTop;
    const sizes = new ResizeObserver(() => settle(node));
    const all = () => { sizes.observe(node); for (const row of node.children) sizes.observe(row); };
    const rows = new MutationObserver(all);
    all();
    rows.observe(node, { childList: true });
    watcher.current = { disconnect: () => { sizes.disconnect(); rows.disconnect(); } };
  }, [settle]);
  const onScroll = () => {
    const node = el.current;
    if (!node) return;
    stick.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
    at.current = node.scrollTop;
  };
  return { list, onScroll };
}

const LINE_BUTTON = 'tap tap-room grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink';
/** Folds the chat to a thin bar on the left (on a phone, back to the work), at the right end of the chat's line. */
function FoldButton({ onFold, className = '' }: { onFold: () => void; className?: string }) {
  return (
    <Tip text="Fold the chat away, for more room" className={'shrink-0 ' + className}>
      <button onClick={onFold} aria-label="Fold the chat away" className={LINE_BUTTON}><PanelLeftClose size={17} aria-hidden="true" /></button>
    </Tip>
  );
}

/** Other people's messages still here, by number: what can be new to you. */
const othersIn = (messages: ChatMessage[], me: Villager | null | undefined) => messages.filter((m) => m.kind !== 'system' && !m.removed && m.author.id !== me?.id).map((m) => m.id);

/** Who has spoken, the latest first. */
const talkers = (messages: ChatMessage[]) => messages.filter((m) => m.kind !== 'system').map((m) => m.author).reverse();

/** The game's one chat: messages to everyone, and a card for each thread that's talking. */
export function Stream({ topic, onAll, onFold, bar, path, top, className = '', messages, me, live, threads, onOpen }: {
  /** A Page chosen in the chips: the stream narrows to it. */
  topic: { key: string; label: string } | null; onAll: () => void;
  /** Folds the chat to a thin bar on the left (on phones, back to the work). */
  onFold?: () => void;
  /** Before the heading, like the edit and chat switch over an editor. */
  bar?: React.ReactNode;
  /** Where this chat lives (ChatPath), on its first line. */
  path?: React.ReactNode;
  /** Between the line and the messages. */
  top?: React.ReactNode;
  className?: string;
  messages: ChatMessage[];
  me: Villager | null | undefined; live: ThreadData; threads: Threads;
  onOpen: (key: ThreadKey) => void;
}) {
  // A week's "was updated in the app" notices are one line, by Market Day (the 2026-12-10 review).
  // Not shown for now (SHOW_MARKET_DAY).
  const items = useMemo(() => buildStream(messages, threads.byId, marketDayOf).filter((x) => SHOW_MARKET_DAY || x.kind !== 'week'), [messages, threads.byId]);
  const links = useContext(ChatLinks);
  const id = chatId(links?.gameId ?? '', MAIN_CHAT);
  const [replyTo, setReplyTo] = useReplyTo(id);
  const here = useMemo(() => talkers(messages.filter((m) => !m.threadKey && !m.draftId)), [messages]);
  const last = messages.at(-1);
  const { list, onScroll } = useStickToBottom(last?.id, me, last?.author.id);
  const game = links?.gameId ?? '';
  const peek = usePeek(id, live.state === 'ready' && me !== undefined && messages.some((m) => m.kind !== 'system'));
  useWarmPicks(gamePlace(game), Boolean(game && me));
  const typing = useTyping(live.typing, MAIN_CHAT, me?.id);
  // Narrowed to a Page, the newest on screen isn't the chat's newest, so nothing is marked read by it.
  // Threads show as cards here, and are read in their own chats.
  const said = useMemo(() => messages.filter((m) => !m.threadKey && !m.draftId), [messages]);
  const all = useMemo(() => said.map((m) => m.id), [said]), fresh = useMemo(() => othersIn(said, me), [said, me]);
  const reading = useReading({
    kind: 'main', all, fresh, on: !topic,
    chat: id, ref: game ? { place: gamePlace(game), thread: null } : null, me: me && me.id, last: last?.id,
    mine: messages.filter((m) => m.author.id === me?.id).length, ready: live.state === 'ready', olderKeys: '',
  });

  return (
    <section aria-label="Chat" className={FRAME + className}>
      <h2 className="sr-only">Chat</h2>
      <ChatHeader id={id} place={gamePlace(game)} path={path}>
        {bar && <span className="shrink-0">{bar}</span>}
        <FollowButton me={me} reading={reading} />
        {onFold && <FoldButton onFold={onFold} />}
        {topic && (
          <span className="basis-full pb-1.5 text-xs text-muted">
            {topic.label} only · <button onClick={onAll} className="font-bold text-ink underline underline-offset-2">show all</button>
          </span>
        )}
      </ChatHeader>
      {top && <div className="chat-top shrink-0 px-3 sm:px-4">{top}</div>}
      {live.state === 'loading' && messages.length === 0 ? (
        <div className="grid flex-1 place-items-center bg-card py-10 text-sm text-muted">Opening the workshop doors…</div>
      ) : messages.length === 0 ? (
        <div className="grid flex-1 place-items-center bg-card px-3 text-ink" style={PLAIN}><div className="grid max-w-sm justify-items-center gap-2 py-10 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-sky-soft text-sky"><MessageCircle aria-hidden="true" /></span>
          <h3 className="font-display text-xl">{topic ? `Nothing about ${topic.label} yet` : 'The village is quiet'}</h3>
          <p className="text-sm text-muted">Say what you&apos;ve found or what you&apos;re stuck on. Messages show up for everyone here right away.</p>
        </div></div>
      ) : (
        <ChatList id={id} listRef={list} onScroll={onScroll}>
          {items.map((x, i) => {
            const at = streamAt(x);
            const prev = items[i - 1];
            const prevAt = prev ? streamAt(prev) : null;
            const key = x.kind === 'thread' ? x.key : x.kind === 'week' ? `week:${x.marketDay}` : x.m.id;
            const isNew = x.kind === 'message' && x.m.id === reading.newAt;
            const grouped = !isNew && x.kind === 'message' && prev?.kind === 'message' && carriesOn(prev.m, x.m);
            const newDay = !prevAt || !sameDay(prevAt, at), paused = !newDay && (x.kind === 'message' || x.kind === 'thread') && pausedBetween(prevAt, at);
            return (
              <Fragment key={key}>
                {newDay ? <DayDivider iso={at} /> : paused ? <PauseLine iso={at} /> : !grouped && !isNew && <TurnLine />}
                {isNew && <NewDivider />}
                {x.kind === 'message' ? <Message m={x.m} me={me} live={live} onReply={setReplyTo} grouped={grouped} timed={paused} peek={peek === x.m.id} />
                  : x.kind === 'system' ? <SystemLine m={x.m} me={me} live={live} />
                  : x.kind === 'week' ? <WeekLine marketDay={x.marketDay} notes={x.notes} me={me} live={live} />
                  : <ThreadCard info={threads.info(x.key)} messages={x.messages} onOpen={() => onOpen(x.key)} />}
              </Fragment>
            );
          })}
          {/* Counts people, not the app's own notices, so a chat of only updates still invites a first word. */}
          {messages.filter((m) => m.kind !== 'system' && !m.removed).length < 4 && (
            <li className="mx-3 mt-3 rounded-xl bg-card-2 px-3 py-2.5 text-sm text-muted">
              It&apos;s quiet in here. Ask where something is, share something you found, or just say hi. Everyone here sees it right away.
            </li>
          )}
        </ChatList>
      )}
      <TypingLine line={typing.line} />
      <Composer id="chat-input" onTyping={typing.onTyping} me={me} keep={[id]} here={here} placeholder="Message" label={topic ? `Message about ${topic.label}` : 'Message everyone'}
        replyTo={replyTo} onCancelReply={() => setReplyTo(null)}
        onSend={(body, spoiler, extra) => live.send(body, { blockKey: topic?.key ?? null, spoiler, ...extra })} />
    </section>
  );
}

const DRAFT_STATUS: Record<string, string> = {
  approved: 'approved', preview: 'in Preview', stable: 'published', declined: 'declined', removed: 'removed', withdrawn: 'withdrawn by its author',
};

const DRAFT_SAYS: Record<LiveDraft['action'], string> = {
  edit: 'a new entry', remove: 'a request to remove it', add_page: 'a new Page', add_block: 'a new Block', setup: 'a new setup', game: 'new game settings', remove_block: 'a request to delete a Block',
};
export const isWaiting = (d: LiveDraft) => d.status === 'open' || d.status === 'checking';

/** A waiting update's own box, in a chat and in the forum's list (Build 86): the words it changes, and the pair under them. You check it
 *  right here. `next`: where signing in comes back to. */
export function WaitingBox({ draft, info, live, me, next, list, className = '' }: {
  draft: LiveDraft; info: ThreadInfo; live: ThreadData; me: Villager | null | undefined; next?: () => string; className?: string;
  /** In a forum's list, which never waits for the game's entries and never moves: two lines of the change, their place held till the entries
   *  are in, and the pair. This says whether they are. */
  list?: 'loading' | 'ready' | 'failed';
}) {
  const links = useContext(ChatLinks);
  if (list) {
    const held = <span className="shimmer block h-10 rounded-md" aria-label="Loading" />, none = <span className="text-muted">See it for what changes.</span>;
    return (
      <div className={className}>
        {draft.action === 'edit' && (
          <div data-waiting-short className="h-12 text-sm leading-6"><div className="line-clamp-2 break-words">
            {list === 'loading' ? held : info.block && links ? <Suspense fallback={held}><WaitingWords short none={none} draft={draft} entry={info.entry} block={info.block} routes={links.routes} /></Suspense> : none}
          </div></div>
        )}
        {(draft.action === 'remove' || draft.action === 'remove_block') && draft.source && <p className="line-clamp-2 break-words text-sm"><b>Why:</b> {draft.source}</p>}
        <ChangeCheck key={draft.id} short draft={draft} me={me} mod={live.mod} next={next} className="relative mt-2" onVote={(v) => live.vote(draft.id, v)} onTell={(words) => sendToThread(live, info)(words, false)} />
      </div>
    );
  }
  return (
    <div className={className}>
      {draft.action === 'edit' && info.block && links && <Suspense fallback={null}><WaitingWords draft={draft} entry={info.entry} block={info.block} routes={links.routes} /></Suspense>}
      {(draft.action === 'remove' || draft.action === 'remove_block') && draft.source && <p className="break-words text-sm"><b>Why:</b> {draft.source}</p>}
      <ChangeCheck key={draft.id} draft={draft} me={me} mod={live.mod} next={next} className="relative mt-2 w-fit max-w-full" onVote={(v) => live.vote(draft.id, v)} onTell={(words) => sendToThread(live, info)(words, false)} />
    </div>
  );
}

/**
 * One thread on its own: everything said about the thing, with its Drafts in the timeline so
 * feedback and votes sit beside the talk that led to them.
 */
export function ThreadPanel({ info, messages, me, live, gameId, onBack, onFold, onDraft, onEdit, bar, path, top, className = '', quickReplies, signInNext, inApp = false }: {
  info: ThreadInfo; messages: ChatMessage[]; me: Villager | null | undefined; live: ThreadData; gameId: string;
  /** One-tap answers above the box (a Draft's talk over the app), sent as ordinary messages. */
  quickReplies?: string[];
  /** Where signing in comes back to. */
  signInNext?: string;
  /** Opened over the app: no "See it in the app" link (it's there already). */
  inApp?: boolean;
  /** Phones: folds the chat away, back to the work. */
  onFold?: () => void;
  /** The level above, for Escape and for a post its author took away; on screen, the path is the way there. */
  onBack?: () => void;
  /** Between the line and the messages: what the chat is about, at its home. */
  top?: React.ReactNode;
  /** Opens a Draft's card, to read it and vote. */
  onDraft: (draftId: string) => void;
  /** Opens the entry's editor (not shown while it's already open). */
  onEdit?: () => void;
  bar?: React.ReactNode;
  /** Where this chat lives (ChatPath), on its first line. */
  path?: React.ReactNode;
  className?: string;
}) {
  const { loadThread } = live;
  const id = chatId(gameId, info.key);
  const [replyTo, setReplyTo] = useReplyTo(id);
  const keys = info.storedKeys.join('|');
  const draftIds = info.drafts.map((d) => d.id).join(',');
  // The whole history, past the newest messages the Workshop loads.
  const [whole, setWhole] = useState('');
  useEffect(() => { loadThread(keys.split('|'), draftIds ? draftIds.split(',') : []).catch(() => {}).then(() => setWhole(keys)); }, [loadThread, keys, draftIds]);

  const timeline = useMemo(() => [
    ...messages.map((m) => ({ at: m.createdAt, m })),
    ...info.drafts.map((d) => ({ at: d.createdAt, d })),
  ].sort((a, b) => a.at.localeCompare(b.at)), [messages, info.drafts]);
  const last = messages.at(-1);
  const { list, onScroll } = useStickToBottom(last?.id, me, last?.author.id);
  const talked = useMemo(() => talkers(messages), [messages]);
  const links = useContext(ChatLinks);
  // A Block's chat also holds its setups' older ones, still stored (and marked read) under their own names; an entry's are
  // its card's to the database already.
  const olderKeys = info.key.startsWith('block:') ? [...new Set(messages.flatMap((m) => {
    const k = m.threadKey ?? (m.draftId ? `draft:${m.draftId}` : null);
    return m.kind !== 'system' && k && k !== info.key ? [k] : [];
  }))].join('|') : '';
  const all = useMemo(() => messages.map((m) => m.id), [messages]), fresh = useMemo(() => othersIn(messages, me), [messages, me]);
  const reading = useReading({
    kind: info.kind === 'post' ? 'post' : 'chat', all, fresh, whole: whole === keys,
    chat: id, ref: info.kind === 'unknown' ? null : { place: links?.place ?? gamePlace(gameId), thread: info.key }, me: me && me.id, last: last?.id,
    mine: messages.filter((m) => m.author.id === me?.id).length, ready: live.state === 'ready', olderKeys,
  });
  const peek = usePeek(id, live.state === 'ready' && me !== undefined && messages.some((m) => m.kind !== 'system'));
  useWarmPicks(links?.place ?? gamePlace(gameId), Boolean(me));
  const typing = useTyping(live.typing, info.key, me?.id);
  const post = info.kind === 'post';
  const votes = useContext(PostVotesContext), bestId = post ? votes?.best ?? null : null;
  // Already right under the question: its own label is enough.
  const pinned = bestId && messages[1]?.id !== bestId ? messages.find((m) => m.id === bestId && !m.removed) : undefined;
  const href = !inApp && info.block && info.entry ? sharePath(gameId, info.block.page, info.block, info.entry) : null;
  const send = sendToThread(live, info);
  const [quickNote, setQuickNote] = useState('');
  const [askSignIn, setAskSignIn] = useState(false);
  const quick = async (q: string) => {
    if (!me) { setAskSignIn(true); return; }
    setQuickNote((await send(q, false)) ?? '');
  };

  return (
    // Escape goes back to the main chat, unless you're partway through writing a message.
    <section aria-label={`Thread: ${info.title}`}
      className={FRAME + className}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !onBack || e.defaultPrevented) return;
        // React also passes up the keys of a sheet opened from the chat: they're that sheet's.
        if (!e.currentTarget.contains(e.target as Node)) return;
        if (e.target instanceof HTMLInputElement && e.target.value.trim()) return;
        e.stopPropagation();
        onBack();
      }}>
      <h2 className="sr-only">{info.title}</h2>
      <ChatHeader id={id} place={links?.place ?? gamePlace(gameId)} path={path}>
        {onEdit && (
          <Tip text={info.kind === 'setup' ? 'Set up' : 'Fix'} className="shrink-0">
            <button onClick={onEdit} aria-label={info.kind === 'setup' ? 'Set up' : 'Fix'} className={FIX_LOOK + ' tap tap-room'}><FixPencil /></button>
          </Tip>
        )}
        {href && (
          <Tip text="See it in the app" className="shrink-0">
            <a href={href} aria-label="See it in the app" data-command="entry" className={LINE_BUTTON}><ExternalLink size={15} aria-hidden="true" /></a>
          </Tip>
        )}
        {info.kind !== 'unknown' && <FollowButton me={me} reading={reading} />}
        {bar && <span className="shrink-0">{bar}</span>}
        {onFold && <FoldButton onFold={onFold} className="lg:hidden" />}
      </ChatHeader>
      {top && <div className="chat-top shrink-0 px-3 sm:px-4">{top}</div>}
      <ChatList id={id} listRef={list} onScroll={onScroll}>
        {timeline.length === 0 && post && (
          <li className="m-auto py-8 text-sm text-muted">{live.state === 'loading' ? 'Opening the chat…' : live.state === 'offline' ? "Couldn't reach the village. Refresh to try again." : 'This chat is no longer here.'}</li>
        )}
        {timeline.length === 0 && !post && (
          <li className="m-auto grid max-w-xs justify-items-center gap-2 py-8 text-center">
            <h3 className="font-display text-lg">Start the chat</h3>
            <p className="text-sm text-muted">Ask what you&apos;re unsure of, or say what you&apos;re working on, so nobody does it twice.</p>
          </li>
        )}
        {timeline.map((x, i) => {
          const prev = timeline[i - 1];
          const prevMessage = prev && 'm' in prev ? prev.m : undefined;
          // A post stands on its own: its author's first reply shows as a message, not as more of the post.
          const isNew = 'm' in x && x.m.id === reading.newAt;
          const grouped = 'm' in x && !isNew && x.m.kind !== 'system' && !(post && i === 1) && x.m.id !== bestId && carriesOn(prevMessage, x.m);
          const newDay = !prev || !sameDay(prev.at, x.at), paused = !newDay && pausedBetween(prev.at, x.at);
          const divider = newDay ? <DayDivider iso={x.at} /> : paused ? <PauseLine iso={x.at} /> : !grouped && !isNew && <TurnLine />;
          return 'm' in x ? (
            <Fragment key={`m${x.m.id}`}>
              {divider}
              {isNew && <NewDivider />}
              {x.m.kind === 'system'
                ? <SystemNote m={x.m} info={info} me={me} live={live} />
                : <Message m={x.m} me={me} live={live} onReply={setReplyTo} grouped={grouped} timed={paused} peek={peek === x.m.id}
                    onRemoved={post && info.key === postThread(x.m.id) ? onBack : undefined} />}
              {pinned && i === 0 && <PinnedAnswer m={pinned} me={me} />}
            </Fragment>
          ) : (
          <Fragment key={`d${x.d.id}`}>
          {divider}
          <li data-draft-line={x.d.id} className="mx-3 my-0.5 rounded-xl bg-card px-3 py-2 text-sm ring-1 ring-line">
            <div className="flex items-center gap-2.5">
            <FileText size={16} className="shrink-0 text-muted" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <BuilderName person={x.d.author} stars={false} /> posted {x.d.action === 'edit' && x.d.cardId ? 'a fix' : DRAFT_SAYS[x.d.action]}
              <span className="text-muted"> · {ago(x.d.createdAt)}{!isWaiting(x.d) && <> · {DRAFT_STATUS[x.d.status] ?? x.d.status}</>}</span>
            </span>
            <button onClick={() => onDraft(x.d.id)} className="shrink-0 rounded-full bg-card px-2.5 py-1 text-xs font-bold ring-1 ring-line hover:ring-ink">
              See it
            </button>
            </div>
            {isWaiting(x.d) && <WaitingBox draft={x.d} info={info} live={live} me={me} next={signInNext ? () => signInNext : undefined} className="ghost-part mx-1 mb-1.5 mt-3 p-2.5" />}
          </li>
          </Fragment>
          );
        })}
      </ChatList>
      {quickReplies && quickReplies.length > 0 && (
        <div role="group" aria-label="Quick replies" className="flex flex-wrap gap-1.5 px-3 pt-2">
          {quickReplies.map((q) => (
            <button key={q} type="button" onClick={() => quick(q)} className="rounded-full bg-card px-3 py-1 text-xs font-bold ring-1 ring-line hover:ring-ink">{q}</button>
          ))}
          {quickNote && <p role="alert" className="basis-full text-xs text-berry">{quickNote}</p>}
        </div>
      )}
      {askSignIn && <SignInSheet next={signInNext ?? (typeof window === 'undefined' ? '/' : window.location.pathname + window.location.search)} forWhat="join the talk" onClose={() => setAskSignIn(false)} />}
      <TypingLine line={typing.line} />
      <Composer onTyping={typing.onTyping} me={me} placeholder={post ? 'Reply' : 'Message'} label={post ? undefined : `Message about ${info.title}`} about={info} onSend={send} signInNext={signInNext} keep={keepNames(gameId, info)} here={talked}
        replyTo={replyTo} onCancelReply={() => setReplyTo(null)} />
    </section>
  );
}
