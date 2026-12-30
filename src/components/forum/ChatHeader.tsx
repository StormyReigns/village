'use client';

import { createContext, useContext, useRef } from 'react';
import { SearchButton } from '@/components/chat/SearchButton';
import type { Place } from '@/lib/chat-data';
import { useBeHere } from './here';
import { StripTools } from './StripTools';
import { WayLine } from './WayLine';

/** On a forum's own page, not a chat beside the Workshop or over the app: there the header's strip is the chat's line, and has the search. */
export const InForum = createContext(false);
/** In a sheet over the page, which covers the header: there the line has the arrows. */
export const OverPage = createContext(false);

/** The line on top of every chat (docs/forums.md, "One shell"): where it is on the left, then what the page offers
 *  (`children`). A chat that is the page has no line of its own (2026-12-30): its path and the arrows are on the header's strip, and what
 *  it offers goes to the strip's right end. In a sheet over the page, and in the Workshop, the path is here. */
export function ChatHeader({ id, place, path, className, children }: {
  /** Which chat it's the header of (chatId): only the open one's can be swiped back. */
  id: string;
  /** The forum it belongs to: whoever has this line on screen counts as here (here.ts). */
  place: Place;
  /** Where it is (ChatPath, ChatName). */
  path?: React.ReactNode;
  className?: string; children?: React.ReactNode;
}) {
  const inForum = useContext(InForum), over = useContext(OverPage);
  if (inForum && !over) return <>{path}<StripTools id={id} place={place}><SearchButton place={place} />{children}</StripTools></>;
  return <Line id={id} place={place} path={path} className={className} over={over}>{children}</Line>;
}

/** The Workshop's chat fills a phone's screen, where the header's strip steps aside for it: then this line has the arrows (`.ch-own`). */
function Line({ id, place, path, className = '', over, children }: { id: string; place: Place; path?: React.ReactNode; className?: string; over: boolean; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useBeHere(place, box);
  return <WayLine id={id} box={box} data-chat-header={id} className={over ? className : `ch-own ${className}`} hints={over}>{path}{children}</WayLine>;
}
