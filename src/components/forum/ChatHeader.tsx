'use client';

import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { go, WAY_JS, wasReturnedTo } from '@/lib/chat-trail';
import { HeaderSwipe, SWIPE } from '@/lib/chat-swipe';
import { follow, hintStrength, HOME_MOTION } from '@/lib/home-motion';
import { SWIPED } from '@/lib/tip';
import { useHint } from '@/components/useHint';
import { useTrail } from './useChatStop';

/** The back hint: after this long without a touch or key in a chat just jumped to, on this many jumps at most. */
export const BACK_HINT = { name: 'chat-back', afterMs: 2000, max: 3 } as const;

const noChange = () => () => {};

/** The Home button's motion (src/lib/home-motion.ts), for the header's own (`.ch-*` in globals.css). */
const MOTION = { '--hm-ease': HOME_MOTION.ease, '--hm-release': `${HOME_MOTION.releaseMs}ms`, '--hm-hint': `${HOME_MOTION.idleHintMs}ms` } as CSSProperties;

/**
 * A chat's header (or a forum list's): its first line has the previous chat's name, faint, on the left, and the next
 * one's on the right once there is one. Both are ways there, and so is a swipe on the header: right goes back, left goes
 * forward (src/lib/chat-swipe.ts). Nothing else in the chat takes the swipe. The first few times someone jumps from one
 * chat to another it shows itself: once they pause, the header nudges sideways and the name shows clearly for a beat.
 */
export function ChatHeader({ id, dark = false, className = '', children }: {
  /** Which chat it's the header of (chatId, listId): only the open one's has the way back. */
  id: string;
  /** On a chat's ink bar. */
  dark?: boolean; className?: string; children: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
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
  const label = 'ch-label inline-flex h-8 min-w-0 items-center gap-0.5 rounded-full text-sm font-bold ' + (dark ? 'hover:bg-white/10 ' : 'hover:bg-card-2 ');
  return (
    <div ref={box} data-chat-header={id} data-hint={showing ? '' : undefined} suppressHydrationWarning className={'ch ' + (dark ? 'ch-dark ' : '') + className} style={MOTION}>
      {firstPaint && <script dangerouslySetInnerHTML={{ __html: WAY_JS }} />}
      {/* The room for the line below, on a page load, until it's known which chats they are (WAY_JS). */}
      {!here && <div className="ch-room" aria-hidden="true" />}
      {(back || ahead) && (
        <div className="flex min-w-0 basis-full items-center justify-between gap-3">
          {back ? <button type="button" onClick={() => tap('back')} aria-label={`Back to ${back.label}`} className={label + 'ch-back -ml-1 pr-2.5'}>
            <ChevronLeft size={16} className="shrink-0" aria-hidden="true" /><span className="truncate">{back.label}</span>
          </button> : <span />}
          {ahead && <button type="button" onClick={() => tap('forward')} aria-label={`Forward to ${ahead.label}`} className={label + 'ch-ahead -mr-1 pl-2.5'}>
            <span className="truncate">{ahead.label}</span><ChevronRight size={16} className="shrink-0" aria-hidden="true" />
          </button>}
        </div>
      )}
      {children}
    </div>
  );
}
