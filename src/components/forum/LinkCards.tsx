'use client';

import Link from 'next/link';
import { ArrowRight, Unlink } from 'lucide-react';
import type { Block, EntryContent, Page } from '@/data/pages';
import { Avatar } from '@/components/Avatar';
import { BlockIcon } from '@/components/Icon';
import { EntryIcon } from '@/components/app/EntryIcon';
import { useGame } from '@/components/GamesProvider';
import { showInList } from '@/app/g/[game]/workshop/chat/bits';
import { blockTypeInfo } from '@/lib/block-types';
import type { ThreadKey } from '@/lib/threads';
import { gamePlace } from '@/lib/chat-data';
import { forumHref } from '@/lib/forum';
import { messagePlace, useMessage, useThing, type Looked, type Thing, type ThingRef } from './linked';
import { cardAt, useCardSheet } from './card-sheet';
import { wordColor } from '@/lib/skins';

// Links to Village itself, pasted in a chat (docs/forums.md, "Links are live cards"): a message, an entry or a Block
// shows as what it is now, in the place of its address. Made of spans, so a card can sit in the middle of a sentence.

// Every card, loading, live or gone, is this tall with a picture this big (Build 42), so nothing under one moves as it fills in.
const shell = 'link-card my-1 flex h-17 w-full max-w-sm items-center gap-2.5 whitespace-normal rounded-xl bg-card px-2.5 text-left text-sm leading-tight text-ink ring-1 ring-line ';
const PICTURE = 44;
const Slot = ({ children }: { children: React.ReactNode }) => <span className="grid size-11 shrink-0 place-items-center">{children}</span>;

export function Gone() {
  return (
    <span data-link-card="gone" className={shell + 'text-muted [outline:1px_dashed_var(--line)]'}>
      <Slot><Unlink size={18} aria-hidden="true" /></Slot> No longer available
    </span>
  );
}
const Opening = () => (
  <span role="status" aria-label="Loading a link" className={shell}>
    <span className="shimmer size-11 shrink-0 rounded-xl" />
    <span className="grid flex-1 gap-2"><span className="shimmer h-3 w-3/5 rounded-full" /><span className="shimmer h-2.5 w-2/5 rounded-full" /></span>
  </span>
);

/** An entry's piece, or a Block's symbol (Blocks are never pieces). */
export function ThingIcon({ block, page, content, icon = 'MessagesSquare' }: { block?: Block | null; page?: Pick<Page, 'tint'> | null; content?: EntryContent | null; icon?: string }) {
  const color = page ? `var(--${page.tint})` : 'var(--ink)';
  if (block && content) return <EntryIcon entry={content} block={block} size="sm" color={color} />;
  return (
    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-card-2" style={{ color }}>
      <BlockIcon name={block?.icon ?? icon} size={20} />
    </span>
  );
}

/** "Items" for a Block, or the Block an entry is in, then the game. */
export function thingWhere(t: Thing, gameName: string) {
  const type = t.note ? t.note : t.kind === 'block' && t.block ? blockTypeInfo(t.block.type)?.name ?? 'Collection' : t.kind === 'draft' ? 'An update' : t.block?.title;
  return [type, gameName].filter(Boolean).join(' · ');
}

/** An entry or a Block: its picture, name and game. `link` off where it's only shown (the box you're writing in). `chat`: its
 *  chat's own address was shared, so the card says so and opens the chat. An entry's opens its full card right here, as a
 *  sheet over the chat, and the arrow at its right end goes to its page (Build 65). */
export function ThingCard({ at, url, link = true, chat = false, known, onLeave }: { at: ThingRef; url: string; link?: boolean; chat?: boolean; /** What it points at, when that came along with the words (null: gone), so it isn't asked for. */ known?: Thing | null; onLeave?: () => void }) {
  const looked = useThing(known === undefined ? at : null), { state, data: t }: Looked<Thing> = known === undefined ? looked : known ? { state: 'ready', data: known } : { state: 'gone', data: null };
  const game = useGame(at.game)?.shortTitle ?? at.game;
  const card = useCardSheet(link && !chat && t?.kind === 'entry' ? cardAt(t) : null);
  if (state === 'loading') return <Opening />;
  if (state === 'gone') return <Gone />;
  if (state === 'offline') return <OutLink url={url} />;
  // A spoiler entry's name and picture are what's hidden.
  const hidden = Boolean(t.entry?.spoiler);
  const inside = (
    <>
      <Slot><ThingIcon block={t.block} page={t.page} content={hidden ? null : t.entry} icon={t.kind === 'map' ? 'MapPin' : t.kind === 'sheet' ? 'ClipboardList' : undefined} /></Slot>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words font-bold">{hidden ? 'Spoiler · tap to open' : t.title}{!hidden && t.line && <span className="font-normal"> {t.line}</span>}</span>
        <span className="mt-0.5 block truncate text-xs text-muted">{chat && 'Chat · '}{thingWhere(t, game)}</span>
      </span>
    </>
  );
  if (card.warm) {
    const name = hidden ? 'a spoiler' : t.title;
    return (
      <span data-link-card={t.kind} className={shell + '!gap-0 !px-0 hover:ring-ink'}>
        <button type="button" onClick={card.tap} onPointerEnter={card.warm} onTouchStart={card.warm} aria-haspopup="dialog" aria-label={`Open ${name}`}
          className="flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-l-xl pl-2.5 pr-1 text-left">{inside}</button>
        <Link href={t.href} onClick={onLeave} aria-label={`Go to ${name} in the app`} data-card-page
          className="grid h-full w-11 shrink-0 place-items-center rounded-r-xl text-muted hover:bg-card-2 hover:text-ink"><ArrowRight size={18} aria-hidden="true" /></Link>
        {card.sheet}
      </span>
    );
  }
  return link ? <Link href={chat && t.kind !== 'map' && t.kind !== 'sheet' ? chatHref(t.game, t.key) : t.href} onClick={onLeave} data-link-card={t.kind} className={shell + 'hover:ring-ink'}>{inside}</Link>
    : <span data-link-card={t.kind} className={shell}>{inside}</span>;
}

/** A message: who, its first line and where it is. It opens at the message, without leaving if it's in this chat. */
export function MessageCard({ id, url, jump, onLeave }: { id: number; url: string; jump?: (id: number) => void; onLeave?: () => void }) {
  const { state, data: m } = useMessage(id);
  const game = useGame(m?.place.scope === 'game' ? m.place.game : undefined)?.shortTitle ?? null;
  if (state === 'loading') return <Opening />;
  if (state === 'gone') return <Gone />;
  if (state === 'offline') return <OutLink url={url} />;
  return (
    <Link href={m.href} data-link-card="message" className={shell + 'hover:ring-ink'}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        const here = document.getElementById(`msg-${id}`);
        if (here?.offsetParent) { e.preventDefault(); showInList(here); } else if (jump) { e.preventDefault(); jump(id); } else onLeave?.();
      }}>
      <Slot><Avatar name={m.author.name} url={m.author.avatarUrl} size={PICTURE} /></Slot>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words"><b>{m.author.name}</b> {m.line}</span>
        <span className="mt-0.5 block truncate text-xs text-muted">{messagePlace(m, game)}</span>
      </span>
    </Link>
  );
}

/** The same links as a word or two in a line of text, where there's no room for a card (a window's messages). */
export function MessageWord({ id }: { id: number }) {
  const { state, data: m } = useMessage(id);
  if (state === 'gone') return <span className="text-muted">a message no longer available</span>;
  return m ? <Link href={m.href} className="font-bold text-(--forum-link,var(--sky)) hover:underline">{m.author.name}&apos;s message</Link> : <span className="text-muted">a message</span>;
}

/** Something by its name, opening the thing itself. `tag`: a "#" pick, "#Eshmel" (Matt, 2026-12-23: a name opens the
 *  entry, not its chat). `chat`: a chat's own address, which reads the same and opens the chat. */
export function ThingWord({ at, tag = false, chat = false, onLeave }: { at: ThingRef; tag?: boolean; chat?: boolean; onLeave?: () => void }) {
  const hash = tag || chat;
  const { state, data: t } = useThing(at);
  // An entry's name opens its card here, as its small card does.
  const card = useCardSheet(!chat && t?.kind === 'entry' ? cardAt(t) : null);
  if (state === 'gone') return <span className="text-muted">{hash ? '#something no longer available' : 'something no longer available'}</span>;
  if (!t) return <span className="text-muted">{hash ? '#…' : 'a link'}</span>;
  const tint = t.page?.tint;
  return (
    <>
      <Link href={chat ? chatHref(t.game, t.key) : t.href} onClick={(e) => { card.tap(e); if (!e.defaultPrevented) onLeave?.(); }} onPointerEnter={card.warm} onTouchStart={card.warm}
        className="rounded-md px-1 font-bold hover:underline" style={tint ? { background: `var(--${tint}-soft)`, color: wordColor(`var(--${tint})`) } : undefined}>
        {hash ? '#' : ''}{t.entry?.spoiler ? 'a spoiler' : t.title}
      </Link>
      {card.sheet}
    </>
  );
}
export const chatHref = (game: string, key: ThreadKey) => forumHref(gamePlace(game), { chat: key });

/** Any other address: a plain link that opens in a new tab. */
export function OutLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow ugc"
      className="break-all font-bold text-(--forum-link,var(--sky)) underline underline-offset-2">{url.replace(/^https?:\/\//, '')}</a>
  );
}
