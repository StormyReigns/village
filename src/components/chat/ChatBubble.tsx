'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { BUBBLE, badgeText, breathes, breathScale, nextBreath } from '@/lib/chat-bubble';
import { HOME_MOTION } from '@/lib/home-motion';
import { holdScroll } from '@/lib/scroll-lock';
import { useHint } from '@/components/useHint';
import { useHistorySheet } from '@/components/useHistorySheet';
import { useViewAsSetting } from '@/components/viewAs';
import { useBadge, useBadgeLive, useMyId } from './badge';
import { BubbleArt } from './BubbleArt';
import { openSearch } from './SearchHost';

const YourChats = lazy(() => import('./YourChats'));


/**
 * The little green chat bubble popping out of the wordmark's "e" (Build 29, docs/forums.md, "Always in reach"), in every
 * header: opens the chat home (YourChats.tsx), with a number for what's new and aimed at you. Its own button beside the logo's link, 44px
 * each way. Its look per skin is `.chat-bubble` in globals.css and skins/fantasy.css; its motion, src/lib/chat-bubble.ts.
 */
export function ChatBubble({ className = '', tight = false, tabs = false, inLine = false }: { className?: string; /** Something comes right after it on a phone. */ tight?: boolean;
  /** Away on a phone while the game's bar is along the bottom: its number is on the Forum tab there (Build 61). */ tabs?: boolean;
  /** In the row on top of a game's forum, on a phone only: the way to your chats where the header has no bubble. */ inLine?: boolean }) {
  const me = useMyId();
  useBadgeLive(me);
  const { count, reports: waiting } = useBadge();
  // Seeing the site as someone else, a moderator has no reports.
  const reports = useViewAsSetting() === 'self' ? waiting : 0;
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number }>({ left: 16, top: 64 });
  const step = useHistorySheet(open, useCallback(() => setOpen(false), []));
  const button = useRef<HTMLButtonElement>(null), art = useRef<HTMLSpanElement>(null);
  const { showing, done } = useHint(BUBBLE.hint.name, open || inLine || tabs ? null : 'header', BUBBLE.hint);
  const text = me ? badgeText(count + reports) : '';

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

  const place = useCallback(() => {
    const r = button.current!.getBoundingClientRect();
    setAt({ left: Math.max(16, r.left), top: r.bottom + 6 });
    holdScroll();
    setOpen(true);
  }, []);
  const show = () => { done(); place(); step.push({ villageChats: true }); };
  // Back to its own step, from a search that led somewhere: open again. Only the bubble on screen: there can be two.
  const { adopt } = step;
  useEffect(() => {
    const again = () => { if ((window.history.state as { villageChats?: boolean } | null)?.villageChats && button.current?.offsetParent && adopt()) place(); };
    window.addEventListener('popstate', again);
    return () => window.removeEventListener('popstate', again);
  }, [adopt, place]);
  return (
    <>
      <button ref={button} type="button" onClick={show} aria-haspopup="dialog" aria-expanded={open} data-command="chats" data-tight={tight ? '' : undefined} data-tabs={tabs ? '' : undefined} data-in-line={inLine ? '' : undefined} data-hint={showing ? '' : undefined}
        aria-label={!text ? 'Chats' : `Chats, ${[count && `${badgeText(count)} new`, reports && `${reports} ${reports === 1 ? 'report' : 'reports'}`].filter(Boolean).join(', ')}`} className={'chat-bubble ' + className}
        style={{ '--hm-ease': HOME_MOTION.ease, '--hm-hint': `${HOME_MOTION.idleHintMs}ms` } as CSSProperties}>
        <span ref={art} aria-hidden="true" className="chat-bubble-art">
          <BubbleArt />
        </span>
        {text && <span aria-hidden="true" data-badge data-reports={reports ? '' : undefined} className={'chat-bubble-badge ' + (reports ? 'bg-report! text-white!' : '')}>{text}</span>}
      </button>
      {open && <Suspense fallback={null}><YourChats me={me} reports={reports} at={at} onClose={step.close} onLeave={step.leave}
        // The search opens over the chat home. Which game this is, from the address: only now, since reading it as the header is
        // drawn would keep every page from being built ahead.
        onSearch={() => openSearch({ here: /^\/g\/([^/]+)/.exec(window.location.pathname)?.[1] ?? '', onLeave: step.leave })} /></Suspense>}
    </>
  );
}
