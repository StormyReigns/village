'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import Link from 'next/link';
import { BUBBLE, badgeText, breathes, breathScale, nextBreath } from '@/lib/chat-bubble';
import { forumsHref } from '@/lib/forum';
import { HOME_MOTION } from '@/lib/home-motion';
import { useHint } from '@/components/useHint';
import { useViewAsSetting } from '@/components/viewAs';
import { useBadge, useBadgeLive, useMyId } from './badge';
import { BubbleArt } from './BubbleArt';

/**
 * The little green chat bubble popping out of the wordmark's "e" (Build 29, docs/forums.md, "Always in reach"), in every
 * header: the way to the forum home (ForumsHome.tsx, Build 62), with a number for what's new and aimed at you. Its own link beside the
 * logo's, 44px each way. Its look per skin is `.chat-bubble` in globals.css and skins/fantasy.css; its motion, src/lib/chat-bubble.ts.
 */
export function ChatBubble({ className = '', tight = false, tabs = false, game }: { className?: string; /** The game this page is of: the forum home opens with its forum first. */ game?: string; /** Something comes right after it on a phone. */ tight?: boolean;
  /** Away on a phone while the game's bar is along the bottom: its number is on the Forum tab there (Build 61). */ tabs?: boolean }) {
  const me = useMyId();
  useBadgeLive(me);
  const { count, reports: waiting } = useBadge();
  // Seeing the site as someone else, a moderator has no reports.
  const reports = useViewAsSetting() === 'self' ? waiting : 0;
  const art = useRef<HTMLSpanElement>(null);
  const { showing, done } = useHint(BUBBLE.hint.name, tabs ? null : 'header', BUBBLE.hint);
  const text = me ? badgeText(count + reports) : '';

  // Now and then it breathes.
  const latest = useRef({ count: 0, busy: false });
  useEffect(() => { latest.current = { count: me ? count : 0, busy: showing }; });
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

  return (
    <Link href={forumsHref(game)} onClick={done} data-command="chats" data-tight={tight ? '' : undefined} data-tabs={tabs ? '' : undefined} data-hint={showing ? '' : undefined}
      aria-label={!text ? 'Chats' : `Chats, ${[count && `${badgeText(count)} new`, reports && `${reports} ${reports === 1 ? 'report' : 'reports'}`].filter(Boolean).join(', ')}`} className={'chat-bubble ' + className}
      style={{ '--hm-ease': HOME_MOTION.ease, '--hm-hint': `${HOME_MOTION.idleHintMs}ms` } as CSSProperties}>
      <span ref={art} aria-hidden="true" className="chat-bubble-art">
        <BubbleArt />
      </span>
      {text && <span aria-hidden="true" data-badge data-reports={reports ? '' : undefined} className={'chat-bubble-badge ' + (reports ? 'bg-report! text-white!' : '')}>{text}</span>}
    </Link>
  );
}
