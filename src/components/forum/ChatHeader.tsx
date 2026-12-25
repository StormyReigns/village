'use client';

import { createContext, useContext, useEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { go, WAY_JS, wasReturnedTo } from '@/lib/chat-trail';
import { HeaderSwipe, SWIPE } from '@/lib/chat-swipe';
import { follow, hintStrength, HOME_MOTION } from '@/lib/home-motion';
import { SWIPED } from '@/lib/tip';
import { Tip } from '@/components/Tip';
import { useHint } from '@/components/useHint';
import { SearchButton } from '@/components/chat/SearchButton';
import type { Place } from '@/lib/chat-data';
import { useBeHere } from './here';
import { useTrail } from './useChatStop';

/** The back hint: after this long without a touch or key in a chat just jumped to, on this many jumps at most. */
export const BACK_HINT = { name: 'chat-back', afterMs: 2000, max: 3 } as const;

/** On a forum's own page, not a chat beside the Workshop or over the app: there the line has the search. */
export const InForum = createContext(false);

const noChange = () => () => {};

/** The Home button's motion (src/lib/home-motion.ts), for the header's own (`.ch-*` in globals.css). */
const MOTION = { '--hm-ease': HOME_MOTION.ease, '--hm-release': `${HOME_MOTION.releaseMs}ms`, '--hm-hint': `${HOME_MOTION.idleHintMs}ms` } as CSSProperties;

/**
 * The one line on top of every chat and forum list (docs/forums.md, "One shell"): the path on the left, then what the page
 * offers (`children`), and at the right end the two arrows, back to the chat before and forward to the one after (Matt,
 * 2026-12-23: the chats' names on both sides of the path read as one confusing trail). Each arrow's tip names its chat.
 * They're there once there's somewhere to go, always as a pair, so neither moves. A swipe on the line does the same: right
 * goes back, left goes forward (src/lib/chat-swipe.ts). Nothing else in the chat takes the swipe. The first few times
 * someone jumps from one chat to another it shows itself: once they pause, the line nudges sideways and the arrow shows
 * clearly for a beat.
 */
export function ChatHeader({ id, place, path, className = '', children }: {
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
  const { here, prev, next } = useTrail();
  const on = here?.id === id, back = on ? prev : null, ahead = on ? next : null;
  // True only while the server's HTML is what's on screen (and while the app takes it over).
  const firstPaint = useSyncExternalStore(noChange, () => false, () => true);
  const turn = back && !id.startsWith('list|') && !wasReturnedTo() ? here!.key : null;
  const { showing, done } = useHint(BACK_HINT.name, turn, BACK_HINT);

  // The latest ways, for the touch listeners.
  const ways = useRef({ back: false, forward: false, done });
  useEffect(() => { ways.current = { back: Boolean(back), forward: Boolean(ahead), done }; });

  // Touch events, not pointers, as on the Home button (HomeStick.tsx). A tap on a link in the header is left alone: the
  // touch is only claimed once it's clearly going sideways.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let s: HeaderSwipe | null = null, finger: number | null = null;
    const rest = () => {
      s = null; finger = null;
      for (const v of ['--ch-x', '--ch-back', '--ch-ahead']) el.style.removeProperty(v);
      delete el.dataset.dragging;
    };
    const find = (e: TouchEvent) => [...e.changedTouches].find((t) => t.identifier === finger);
    const start = (e: TouchEvent) => {
      // A second finger is a pinch, not a swipe.
      if (s) { rest(); return; }
      const t = e.changedTouches[0];
      s = new HeaderSwipe(t.clientX, t.clientY, performance.now(), window.innerWidth);
      finger = t.identifier;
    };
    const move = (e: TouchEvent) => {
      const t = find(e);
      if (!s || !t) return;
      const deciding = s.owner === 'open';
      s.move(t.clientX, t.clientY);
      if (s.owner !== 'header') return;
      if (deciding) window.dispatchEvent(new Event(SWIPED));
      if (e.cancelable) e.preventDefault();
      const way = s.dx > 0 ? 'back' : 'forward', can = ways.current[way];
      el.dataset.dragging = '';
      el.style.setProperty('--ch-x', can && !still.matches ? `${follow(s.dx).toFixed(1)}px` : '0px');
      const strength = can ? hintStrength(s.dx, SWIPE.minPx, 0).toFixed(2) : '0';
      el.style.setProperty('--ch-back', way === 'back' ? strength : '0');
      el.style.setProperty('--ch-ahead', way === 'forward' ? strength : '0');
    };
    const end = (e: TouchEvent) => {
      const t = find(e);
      if (!s || !t) return;
      const way = s.end(t.clientX, t.clientY, performance.now());
      rest();
      if (way === 'none' || !ways.current[way]) return;
      ways.current.done();
      go(way);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', rest);
    return () => {
      rest();
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', rest);
    };
  }, []);

  const tap = (way: 'back' | 'forward') => { done(); go(way); };
  return (
    <div ref={box} data-chat-header={id} data-hint={showing ? '' : undefined} className={'ch @container ' + className} style={MOTION}>
      {path}
      {inForum && <SearchButton place={place} />}
      {children}
      {(back || ahead || !here) && (
        <span className="ch-way" data-waiting={here ? undefined : ''}>
          {back ? <Tip text={`Back to ${back.label}`} className="shrink-0"><button type="button" onClick={() => tap('back')} aria-label={`Back to ${back.label}`} className="ch-arrow ch-back tap tap-room"><ChevronLeft size={18} aria-hidden="true" /></button></Tip>
            : <span className="ch-arrow ch-room-back tap-room" aria-hidden="true" suppressHydrationWarning><ChevronLeft size={18} /></span>}
          {ahead ? <Tip text={`Forward to ${ahead.label}`} className="shrink-0"><button type="button" onClick={() => tap('forward')} aria-label={`Forward to ${ahead.label}`} className="ch-arrow ch-ahead tap tap-room"><ChevronRight size={18} aria-hidden="true" /></button></Tip>
            : <span className="ch-arrow ch-room-ahead tap-room" aria-hidden="true" suppressHydrationWarning><ChevronRight size={18} /></span>}
        </span>
      )}
      {firstPaint && <script dangerouslySetInnerHTML={{ __html: WAY_JS }} />}
    </div>
  );
}
