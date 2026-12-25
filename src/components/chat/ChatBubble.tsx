'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { BUBBLE, badgeText, breathes, breathScale, nextBreath } from '@/lib/chat-bubble';
import { HOME_MOTION } from '@/lib/home-motion';
import { holdScroll } from '@/lib/scroll-lock';
import { useHint } from '@/components/useHint';
import { useHistorySheet } from '@/components/useHistorySheet';
import { useViewAsSetting } from '@/components/viewAs';
import { useBadge, useBadgeLive, useMyId } from './badge';
import { BubbleArt } from './BubbleArt';

const YourChats = lazy(() => import('./YourChats'));
const SearchSheet = lazy(() => import('./SearchSheet'));

/**
 * The little green chat bubble popping out of the wordmark's "e" (Build 29, docs/forums.md, "Always in reach"), in every
 * header: opens the chat home (YourChats.tsx), with a number for what's new and aimed at you. Its own button beside the logo's link, 44px
 * each way. Its look per skin is `.chat-bubble` in globals.css and skins/fantasy.css; its motion, src/lib/chat-bubble.ts.
 */
export function ChatBubble({ className = '' }: { className?: string }) {
  const me = useMyId();
  useBadgeLive(me);
  const { count, reports: waiting } = useBadge();
  // Seeing the site as someone else, a moderator has no reports.
  const reports = useViewAsSetting() === 'self' ? waiting : 0;
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number }>({ left: 16, top: 64 });
  // The search opens over the chat home, a step of its own: Back returns to the chat home. While it's open, a step back isn't
  // the chat home's.
  const [searching, setSearching] = useState(false);
  const step = useHistorySheet(open && !searching, useCallback(() => setOpen(false), []));
  const search = useHistorySheet(searching, useCallback(() => setSearching(false), []));
  const button = useRef<HTMLButtonElement>(null), art = useRef<HTMLSpanElement>(null);
  const { showing, done } = useHint(BUBBLE.hint.name, open ? null : 'header', BUBBLE.hint);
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
        aria-label={!text ? 'Chats' : `Chats, ${[count && `${badgeText(count)} new`, reports && `${reports} ${reports === 1 ? 'report' : 'reports'}`].filter(Boolean).join(', ')}`} className={'chat-bubble ' + className}
        style={{ '--hm-ease': HOME_MOTION.ease, '--hm-hint': `${HOME_MOTION.idleHintMs}ms` } as CSSProperties}>
        <span ref={art} aria-hidden="true" className="chat-bubble-art">
          <BubbleArt />
        </span>
        {text && <span aria-hidden="true" data-badge data-reports={reports ? '' : undefined} className={'chat-bubble-badge ' + (reports ? 'bg-report! text-white!' : '')}>{text}</span>}
      </button>
      {open && <Suspense fallback={null}><YourChats me={me} reports={reports} at={at} onClose={step.close} onLeave={step.leave} onSearch={() => { setSearching(true); search.push(); }} /></Suspense>}
      {searching && (
        <Suspense fallback={null}>
          <SearchOver onLeave={() => { search.leave(); step.leave(); }} />
        </Suspense>
      )}
    </>
  );
}

/** The search over the chat home. The page's address is read here, only once it's open: read in the header, it would keep
 *  every page from being built ahead. */
function SearchOver({ onLeave }: { onLeave: () => void }) {
  const router = useRouter(), { game } = useParams<{ game?: string }>();
  return (
    <SearchSheet here={game ?? ''} onClose={() => window.history.back()}
      onGo={(href) => {
        // Both steps go, so Back from there is the page under them.
        onLeave();
        window.addEventListener('popstate', () => setTimeout(() => router.replace(href)), { once: true });
        window.history.back();
      }} />
  );
}
