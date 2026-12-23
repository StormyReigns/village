'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { useGames } from '@/components/GamesProvider';
import { Overlay } from '@/components/Overlay';
import { SignInPrompt } from '@/components/SignInPrompt';
import { ago } from '@/app/g/[game]/workshop/chat/bits';
import { badgeText } from '@/lib/chat-bubble';
import { chatId } from '@/lib/chat-trail';
import { filterChats, refId, type ChatFilter } from '@/lib/my-chats';
import { useBadge } from './badge';
import { loadYourChats, type ChatRow } from './your-chats';
import { openAt } from './useReading';

const CHIPS: { key: ChatFilter; name: string; empty: string }[] = [
  { key: 'all', name: 'All', empty: 'No chats yet. Say something anywhere and it lands here.' },
  { key: 'unread', name: 'Unread', empty: 'All caught up. Nothing new for you.' },
  { key: 'tagged', name: 'Tagged', empty: 'Nobody has tagged you yet. Give them something to talk about.' },
];

/**
 * Your chats (Build 29, docs/forums.md): everything you've posted in or follow, wherever it lives, newest talk first. A
 * sheet on a phone, a panel under the bubble on a computer. Tapping one takes over the sheet's own step in the history, so
 * Back from the chat returns to the page this was opened on.
 */
export default function YourChats({ me, at, onClose, onLeave }: {
  me: string | null | undefined; at: { left: number; top: number }; onClose: () => void; onLeave: () => void;
}) {
  const { version } = useBadge();
  const names = useGames();
  const [rows, setRows] = useState<ChatRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [on, setOn] = useState<ChatFilter>('all');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // Read again whenever the number is: something new came in, or was read.
  useEffect(() => {
    if (!me) return;
    let gone = false;
    loadYourChats(me).then((r) => { if (!gone) { setRows(r); setFailed(false); } }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [me, version]);

  const shown = rows ? filterChats(rows, on) : [];
  const forum = <Link href="/forum" replace onClick={onLeave} className="font-bold text-ink underline underline-offset-2">Visit the Village forum</Link>;
  return (
    <Overlay onClose={onClose} style={{ '--chats-left': `${at.left}px`, '--chats-top': `${at.top}px` } as CSSProperties}
      className="flex items-end justify-center bg-ink/30 backdrop-blur-sm sm:items-start sm:justify-start">
      <div ref={box} role="dialog" aria-modal="true" aria-label="Your chats" tabIndex={-1} onClick={(e) => e.stopPropagation()}
        className="your-chats rise surface pop flex h-[80dvh] w-full flex-col overflow-hidden rounded-t-[2rem] text-ink outline-none sm:h-auto sm:max-h-[min(40rem,calc(100dvh-var(--chats-top)-1rem))] sm:min-h-64 sm:w-[26rem] sm:rounded-2xl">
        <div className="flex items-center gap-2 px-4 pb-1 pt-3">
          <h2 className="font-display text-xl">Your chats</h2>
          <button type="button" onClick={onClose} aria-label="Close your chats" className="-mr-1.5 ml-auto grid size-11 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><X size={18} aria-hidden="true" /></button>
        </div>
        {me && (
          <div role="group" aria-label="Show" className="flex gap-1.5 px-4 pb-2.5">
            {CHIPS.map((c) => (
              <button key={c.key} type="button" aria-pressed={c.key === on} onClick={() => setOn(c.key)}
                className={'h-9 rounded-full px-3.5 text-sm font-bold ring-1 ' + (c.key === on ? 'bg-signal text-[#15171c] ring-signal' : 'bg-card text-ink ring-line hover:ring-ink')}>{c.name}</button>
            ))}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line pb-[env(safe-area-inset-bottom)]">
          {me === null ? (
            <div className="grid justify-items-center gap-3 px-6 py-10 text-center text-sm text-muted">
              <p>Sign in and your chats from every game gather here.</p>
              <SignInPrompt>Sign in</SignInPrompt>{forum}
            </div>
          ) : failed && !rows ? (
            <p role="status" className="m-4 rounded-2xl bg-berry-soft px-4 py-3 text-sm text-berry">Couldn&apos;t reach the village just now. Close this and try again.</p>
          ) : !rows ? (
            <div role="status" aria-label="Loading your chats" className="grid gap-2 p-4">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-card-2 motion-reduce:animate-none" />)}</div>
          ) : shown.length === 0 ? (
            <div className="grid justify-items-center gap-3 px-6 py-10 text-center text-sm text-muted"><p>{CHIPS.find((c) => c.key === on)!.empty}</p>{forum}</div>
          ) : (
            <ul aria-label="Chats">
              {shown.map((c) => <Row key={refId(c.ref)} chat={c} game={(id) => names.find((g) => g.id === id)?.shortTitle ?? id} onLeave={onLeave} />)}
            </ul>
          )}
        </div>
      </div>
    </Overlay>
  );
}

function Row({ chat: c, game, onLeave }: { chat: ChatRow; game: (id: string) => string; onLeave: () => void }) {
  const { place, thread } = c.ref;
  return (
    <li className="border-b border-line last:border-b-0">
      <Link href={c.href} replace data-your-chat={refId(c.ref)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          openAt(chatId(place.scope === 'game' ? place.game : '', thread ?? 'main'), c.openAt);
          onLeave();
        }}
        className="flex items-start gap-3 px-4 py-2.5 hover:bg-card-2 focus-visible:-outline-offset-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-muted">{c.path(game).join(' › ')}</span>
          <span className={'block truncate ' + (c.unread ? 'font-extrabold' : 'font-bold')}>{c.title}</span>
          {c.line && <span className={'block truncate text-sm ' + (c.unread ? 'text-ink' : 'text-muted')}>{c.line}</span>}
        </span>
        <span className="grid shrink-0 justify-items-end gap-1 pt-0.5 text-xs text-muted">
          {c.lastAt && <time dateTime={c.lastAt}>{ago(c.lastAt)}</time>}
          {/* Yellow is what the bubble counts; gray is talk in a chat you posted in but don't follow. */}
          {c.unread > 0 && <span className={'rounded-full px-1.5 text-center font-bold leading-5 ' + (c.aimed ? 'bg-signal text-[#15171c]' : 'bg-card-2 text-muted ring-1 ring-line')}>{badgeText(c.unread)}<span className="sr-only"> new</span></span>}
        </span>
      </Link>
    </li>
  );
}
