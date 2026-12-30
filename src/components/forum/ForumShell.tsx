'use client';

import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { useParams } from 'next/navigation';
import { AwayMark } from '@/components/AwayMark';
import { useGame } from '@/components/GamesProvider';
import { useSkin } from '@/components/useSkin';
import { useViewAsSetting } from '@/components/viewAs';
import { skinScript } from '@/lib/skins';
import { earlyScript } from '@/lib/early-chat';
import { PRESSED_JS } from '@/lib/pressed';
import { chatIsHere } from '@/lib/chat-trail';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase/config';
import { ChatBubble } from '@/components/chat/ChatBubble';
import { SearchButton } from '@/components/chat/SearchButton';
import { InForum } from './ChatHeader';
import { useSayPath } from './header-path';
import { useBeHere, useHereLine } from './here';
import { ListLoading, TopicChips } from './parts';
import { useKeyboard } from './useKeyboard';
import { headerPath, type Crumb } from '@/lib/forum';
import type { Place } from '@/lib/chat-data';

// The one shell of every forum and chat page (docs/forums.md, "One shell"): the site forum, Village talk, each game's
// forum, and any chat opened in them. One column under the header, which has the path (PageLine.tsx): a list has one row, its
// topics and what it offers; a chat has one line, its name and what it offers.
// It sits outside the skins: only the page's tint and the accent follow the game's (`--forum-*` in globals.css).

const noChange = () => () => {};
/** Asks for the open chat's words as the page's HTML arrives, not once its code has (src/lib/early-chat.ts). */
const EARLY = earlyScript(SUPABASE_URL, SUPABASE_ANON_KEY);

/** The page under the top bar. `inGame`: room for the phone's bar along the bottom, and the tint of the game's skin. */
export function ForumShell({ inGame = false, children }: { inGame?: boolean; children: ReactNode }) {
  const { game } = useParams<{ game?: string }>();
  const [skin] = useSkin(game ?? '');
  const defaultSkin = useGame(game)?.defaultSkin;
  const firstPaint = useSyncExternalStore(noChange, () => false, () => true);
  const script = inGame && game && firstPaint ? skinScript(game, 'data-look', defaultSkin) : null;
  const box = useRef<HTMLDivElement>(null);
  useKeyboard();
  // The topics stick right under the top bar, whatever its height in this skin.
  useLayoutEffect(() => {
    const el = box.current, bar = document.querySelectorAll<HTMLElement>('.top-bar');
    const shown = [...bar].find((b) => b.offsetHeight);
    if (!el || !shown) return;
    const fit = () => { if (shown.offsetHeight) el.style.setProperty('--bar-h', `${shown.offsetHeight}px`); };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(shown);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} data-forum-shell data-look={inGame ? skin : undefined} data-in-game={inGame ? '' : undefined} suppressHydrationWarning className="forum-shell flex min-h-0 flex-1 flex-col">
      {/* First, and an async module: a plain script in the page waits for the stylesheets above it, and holds up what's
          below it. */}
      {firstPaint && EARLY && <script type="module" async dangerouslySetInnerHTML={{ __html: EARLY }} />}
      {firstPaint && <script dangerouslySetInnerHTML={{ __html: PRESSED_JS }} />}
      {script && <script dangerouslySetInnerHTML={{ __html: script }} />}
      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col"><InForum value>{children}</InForum></main>
      <AwayMark />
    </div>
  );
}

/** A forum's list: its topics with the search and "+" beside them (they stay in view as the list scrolls), then the posts.
 *  `title`: the page's name for screen readers; the header's path says it on screen. */
export function ForumList({ title, path, action, place, topics, on, children }: {
  title: string; path: Crumb[]; /** The round "+". */ action?: ReactNode;
  place: Place; topics: { key: string; name: string }[]; on: string; children: ReactNode;
}) {
  const here = useHereLine(place), row = useRef<HTMLDivElement>(null);
  useBeHere(place, row);
  useSayPath(headerPath(place, path));
  useLayoutEffect(chatIsHere, []);
  return (
    <div className="forum-list">
      <h1 className="sr-only">{title}</h1>
      <div ref={row} data-topics className="forum-topics">
        <div className="min-w-0 flex-1"><TopicChips place={place} topics={topics} on={on} /></div>
        {here && <span data-here-now className="here-now shrink-0 whitespace-nowrap text-xs text-muted">{here}</span>}
        {/* A game's forum on a phone: the header has no bubble there, its number being on the Forum tab, and this is what it counts. */}
        {place.scope === 'game' && <ChatBubble inLine />}
        <SearchButton place={place} />
        {action}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 px-3 sm:px-4">{children}</div>
    </div>
  );
}

/** The list's shape while the page arrives. */
export const ForumLoading = () => <div className="forum-list"><div className="h-11" /><div className="px-3 sm:px-4"><ListLoading /></div></div>;

/** An open chat: it fills the screen under the top bar, its box at the bottom, above the keyboard once that's open. The
 *  phone's bar and Home button are away while it's open (`[data-open-chat]` in globals.css). */
export function ChatRoom({ children }: { children: ReactNode }) {
  useKeyboard(true);
  useLayoutEffect(chatIsHere, []);
  // A moderator seeing the site as someone else has a reminder pinned at the bottom.
  const viewingAs = useViewAsSetting() !== 'self';
  return <div data-open-chat="" className={'flex min-h-0 flex-1 flex-col ' + (viewingAs ? 'pb-20' : '')}>{children}<AwayMark /></div>;
}
