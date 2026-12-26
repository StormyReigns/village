'use client';

import { createContext, useContext, useRef, useSyncExternalStore } from 'react';
import { WAY_JS } from '@/lib/chat-trail';
import { SearchButton } from '@/components/chat/SearchButton';
import type { Place } from '@/lib/chat-data';
import { useBeHere } from './here';
import { WayLine } from './WayLine';

/** On a forum's own page, not a chat beside the Workshop or over the app: there the line has the search. */
export const InForum = createContext(false);

const noChange = () => () => {};

/** The line on top of every chat and forum list (docs/forums.md, "One shell"): the path on the left, then what the page
 *  offers (`children`), then the arrows every page has (WayLine.tsx). */
export function ChatHeader({ id, place, path, className, children }: {
  /** Which chat it's the header of (chatId, listId): only the open one's has the way back. */
  id: string;
  /** The forum it belongs to: whoever has this line on screen counts as here (here.ts). */
  place: Place;
  /** Where it is (ChatPath). */
  path?: React.ReactNode;
  className?: string; children?: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useBeHere(place, box);
  const inForum = useContext(InForum);
  // True only while the server's HTML is what's on screen (and while the app takes it over).
  const firstPaint = useSyncExternalStore(noChange, () => false, () => true);
  return (
    <WayLine id={id} box={box} data-chat-header={id} className={className} last={firstPaint && <script dangerouslySetInnerHTML={{ __html: WAY_JS }} />}>
      {path}
      {inForum && <SearchButton place={place} />}
      {children}
    </WayLine>
  );
}
