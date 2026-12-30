'use client';

import { createContext, useContext, useRef } from 'react';
import { SearchButton } from '@/components/chat/SearchButton';
import type { Place } from '@/lib/chat-data';
import { useBeHere } from './here';
import { WayLine } from './WayLine';

/** On a forum's own page, not a chat beside the Workshop or over the app: there the line has the search. */
export const InForum = createContext(false);
/** In a sheet over the page, which covers the header: there the line has the arrows. */
export const OverPage = createContext(false);

/** The line on top of every chat (docs/forums.md, "One shell"): where it is on the left, then what the page offers
 *  (`children`). Where you are and the arrows are in the page's header (PageLine.tsx), so on a forum's page the left says only the
 *  chat's name, whole; in a sheet over the page the path and the arrows are here. */
export function ChatHeader({ id, place, path, className, children }: {
  /** Which chat it's the header of (chatId): only the open one's can be swiped back. */
  id: string;
  /** The forum it belongs to: whoever has this line on screen counts as here (here.ts). */
  place: Place;
  /** Where it is (ChatPath, ChatName). */
  path?: React.ReactNode;
  className?: string; children?: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useBeHere(place, box);
  const inForum = useContext(InForum), over = useContext(OverPage);
  return (
    <WayLine id={id} box={box} data-chat-header={id} className={className} arrows={over}>
      {path}
      {inForum && <SearchButton place={place} />}
      {children}
    </WayLine>
  );
}
