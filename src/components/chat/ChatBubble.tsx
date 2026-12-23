'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { BUBBLE, badgeText, breathes, breathScale, nextBreath } from '@/lib/chat-bubble';
import { HOME_MOTION } from '@/lib/home-motion';
import { holdScroll } from '@/lib/scroll-lock';
import { useHint } from '@/components/useHint';
import { useHistorySheet } from '@/components/useHistorySheet';
import { useBadge, useBadgeLive, useMyId } from './badge';

const YourChats = lazy(() => import('./YourChats'));

/**
 * The little green chat bubble popping out of the wordmark's "e" (Build 29, docs/forums.md, "Always in reach"), in every
 * header: opens your chats, with a number for what's new and aimed at you. Its own button beside the logo's link, 44px
 * each way. Its look per skin is `.chat-bubble` in globals.css and skins/fantasy.css; its motion, src/lib/chat-bubble.ts.
 */
export function ChatBubble({ className = '' }: { className?: string }) {
  const me = useMyId();
  useBadgeLive(me);
  const { count } = useBadge();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number }>({ left: 16, top: 64 });
  const step = useHistorySheet(open, useCallback(() => setOpen(false), []));
  const button = useRef<HTMLButtonElement>(null), art = useRef<HTMLSpanElement>(null);
  const { showing, done } = useHint(BUBBLE.hint.name, open ? null : 'header', BUBBLE.hint);
  const text = me ? badgeText(count) : '';

  // Now and then it breathes.
  const latest = useRef({ count: 0, busy: false });
  useEffect(() => { latest.current = { count: me ? count : 0, busy: open || showing }; });
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let timer: ReturnType<typeof setTimeout>;
    const next = () => { timer = setTimeout(breathe, nextBreath()); };
    const breathe = () => {
      const el = art.current;
      if (el && !latest.current.busy && document.visibilityState === 'visible' && breathes(latest.current.count, still.matches)) {
        el.dataset.breaths = String(Number(el.dataset.breaths ?? 0) + 1);
        el.animate([{ transform: 'scale(1)' }, { transform: `scale(${breathScale()})` }, { transform: 'scale(1)' }], { duration: BUBBLE.breathMs, easing: 'ease-in-out' });
      }
      next();
    };
    next();
    return () => clearTimeout(timer);
  }, []);

  const show = () => {
    const r = button.current!.getBoundingClientRect();
    setAt({ left: Math.max(16, r.left), top: r.bottom + 6 });
    holdScroll();
    done();
    setOpen(true);
    step.push();
  };
  return (
    <>
      <button ref={button} type="button" onClick={show} aria-haspopup="dialog" aria-expanded={open} data-command="chats" data-hint={showing ? '' : undefined}
        aria-label={text ? `Your chats, ${text} new` : 'Your chats'} className={'chat-bubble ' + className}
        style={{ '--hm-ease': HOME_MOTION.ease, '--hm-hint': `${HOME_MOTION.idleHintMs}ms` } as CSSProperties}>
        <span ref={art} aria-hidden="true" className="chat-bubble-art">
          {/* The tail points down and left, at the "e" it comes out of. */}
          <svg viewBox="0 0 28 24" width="28" height="24">
            <path className="bubble-round" d="M10 1h9a8 8 0 0 1 0 16h-7.5C9 19.8 5.8 21.9 1.5 22.6 3.9 19.9 4.6 17.4 4.4 14.6A8 8 0 0 1 10 1Z" />
            <path className="bubble-pixel" shapeRendering="crispEdges" d="M8 0h14v2h4v2h2v10h-2v2h-4v2H12v2H8v2H4v2H0v-2h2v-4h2v-4H2V4h2V2h4Z" />
            <g className="bubble-dots"><circle cx="10.6" cy="9" r="1.6" /><circle cx="15.2" cy="9" r="1.6" /><circle cx="19.8" cy="9" r="1.6" /></g>
          </svg>
        </span>
        {text && <span aria-hidden="true" data-badge className="chat-bubble-badge">{text}</span>}
      </button>
      {open && <Suspense fallback={null}><YourChats me={me} at={at} onClose={step.close} onLeave={step.leave} /></Suspense>}
    </>
  );
}
