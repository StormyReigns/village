'use client';

import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { go, isPage, WAY_JS, wasReturnedTo } from '@/lib/chat-trail';
import { HeaderSwipe, SWIPE } from '@/lib/chat-swipe';
import { follow, hintStrength, HOME_MOTION } from '@/lib/home-motion';
import { SWIPED } from '@/lib/tip';
import { Tip } from '@/components/Tip';
import { useHint } from '@/components/useHint';
import { useTrail } from './useChatStop';

/** The back hint: after this long without a touch or key in a chat just jumped to, on this many jumps at most. */
export const BACK_HINT = { name: 'chat-back', afterMs: 2000, max: 3 } as const;

/** The Home button's motion (src/lib/home-motion.ts), for the header's own (`.ch-*` in globals.css). */
const MOTION = { '--hm-ease': HOME_MOTION.ease, '--hm-release': `${HOME_MOTION.releaseMs}ms`, '--hm-hint': `${HOME_MOTION.idleHintMs}ms` } as CSSProperties;

const noChange = () => () => {};

/**
 * A line with the ways back and forward (docs/forums.md, "On every page"). In the header of every page (Build 61), the two
 * arrows come first, then the path; in a chat over the app, whose sheet covers the header, they're at its right end; the
 * chat's own line on a forum page has none, one pair on a screen being enough. Each arrow's tip names the place. Always a
 * pair, the one with nowhere to go faint, so neither moves. A swipe on any of the three does the same: right goes back, left goes forward (src/lib/chat-swipe.ts). The first
 * few times someone jumps from one chat to another it shows itself: once they pause, the line nudges sideways and the arrow
 * shows clearly for a beat.
 */
export function WayLine({ id, box, className = '', children, header = false, arrows = true, hints = true, ...rest }: {
  /** Which chat or list it's the line of: only the open one's has a way back. Null: the page's own, whatever is open. */
  id: string | null;
  box?: RefObject<HTMLDivElement | null>; className?: string; children?: React.ReactNode;
  /** The page's header: the arrows first. */
  header?: boolean;
  arrows?: boolean;
  /** Whether it may show the hint: the header does for a chat that is the page, not for one in a sheet over it. */
  hints?: boolean;
  'data-chat-header'?: string; 'data-page-line'?: string;
}) {
  const own = useRef<HTMLDivElement>(null), line = box ?? own;
  const { here, prev, next } = useTrail();
  const on = here !== null && (id === null || here.id === id), back = on ? prev : null, ahead = on ? next : null;
  // From one chat to another: on a page, or in a chat opened from one, there's no hint.
  const turn = back && arrows && hints && !isPage(here!.id) && !here!.id.startsWith('list|') && !isPage(back.id) && !wasReturnedTo() ? here!.key : null;
  const { showing, done } = useHint(BACK_HINT.name, turn, BACK_HINT);

  // The latest ways, for the touch listeners.
  const ways = useRef({ back: false, forward: false, done });
  useEffect(() => { ways.current = { back: Boolean(back), forward: Boolean(ahead), done }; });

  // Touch events, not pointers, as on the Home button (HomeStick.tsx). A tap on a link in the header is left alone: the
  // touch is only claimed once it's clearly going sideways.
  useEffect(() => {
    const el = line.current;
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
  }, [line]);

  const tap = (way: 'back' | 'forward') => { done(); go(way); };
  // True only while the server's HTML is what's on screen (and while the app takes it over).
  const firstPaint = useSyncExternalStore(noChange, () => false, () => true);
  const way = arrows && (
      <span className="ch-way">
        {back ? <Tip text={`Back to ${back.label}`} className="shrink-0"><button type="button" onClick={() => tap('back')} aria-label={`Back to ${back.label}`} className="ch-arrow ch-back tap tap-room"><ChevronLeft size={18} aria-hidden="true" /></button></Tip>
          : <span className="ch-arrow ch-room-back tap-room" aria-hidden="true" suppressHydrationWarning><ChevronLeft size={18} /></span>}
        {ahead ? <Tip text={`Forward to ${ahead.label}`} className="shrink-0"><button type="button" onClick={() => tap('forward')} aria-label={`Forward to ${ahead.label}`} className="ch-arrow ch-ahead tap tap-room"><ChevronRight size={18} aria-hidden="true" /></button></Tip>
          : <span className="ch-arrow ch-room-ahead tap-room" aria-hidden="true" suppressHydrationWarning><ChevronRight size={18} /></span>}
      </span>
  );
  return (
    // The header's isn't a container: its menus hang from the bar, not from this line.
    <div ref={line} {...rest} data-hint={showing ? '' : undefined} className={'ch ' + (header ? '' : '@container ') + className} style={MOTION}>
      {header && way}
      {children}
      {!header && way}
      {header && firstPaint && <script dangerouslySetInnerHTML={{ __html: WAY_JS }} />}
    </div>
  );
}
