'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, Flag, Search, X } from 'lucide-react';
import { listed } from '@/data/games';
import { useGames } from '@/components/GamesProvider';
import { Overlay } from '@/components/Overlay';
import { SignInPrompt } from '@/components/SignInPrompt';
import { LiveDot } from '@/components/forum/LiveDot';
import { usePosts } from '@/components/forum/usePosts';
import { useYourGames } from '@/components/forum/useYourGames';
import { ago, showInList } from '@/app/g/[game]/workshop/chat/bits';
import { badgeText, CHAT_HOME } from '@/lib/chat-bubble';
import { chatId } from '@/lib/chat-trail';
import { busyNow, crumbs, forumHref, forumPath, MAIN_CHAT } from '@/lib/forum';
import { SITE } from '@/lib/chat-data';
import { filterChats, refId, type ChatFilter } from '@/lib/my-chats';
import { noticeBoardHref } from '@/lib/reports';
import { isStaff, useAccount } from '@/components/useVillager';
import { useBadge } from './badge';
import { hasUnsent } from '@/lib/unsent-chat';
import { PostState } from '@/components/forum/PostVotes';
import { loadSaved, loadTagged, loadYourChats, type ChatRow, type MessageRow } from './your-chats';
import { useSaves } from './saves';
import { openAt } from './useReading';

type Chip = ChatFilter | 'tagged' | 'saved';
const CHIPS: { key: Chip; name: string; empty: string }[] = [
  { key: 'all', name: 'All', empty: 'No chats yet. Say something anywhere and it lands here.' },
  { key: 'unread', name: 'Unread', empty: 'All caught up. Nothing new for you.' },
  { key: 'tagged', name: 'Tagged', empty: 'Nobody has tagged you yet. Give them something to talk about.' },
  { key: 'saved', name: 'Saved', empty: 'Nothing saved yet. Hold a message and tap Save to keep it here.' },
];

/**
 * The chat home, behind the header's bubble (Build 36, docs/forums.md, "Always in reach"): your chats (everything you've
 * posted in or follow, newest talk first), then the busiest threads right now. With no chats of your own, what's busy
 * leads. A sheet on a phone, a panel under the bubble on a computer. Tapping a chat takes over the sheet's own step in the
 * history, so Back from it returns to the page this was opened on.
 */
export default function YourChats({ me, reports = 0, at, onClose, onLeave, onSearch }: {
  me: string | null | undefined; /** Reports waiting for you (moderators only). */ reports?: number; at: { left: number; top: number }; onClose: () => void; onLeave: () => void; onSearch: () => void;
}) {
  const { version } = useBadge();
  const names = useGames();
  const [rows, setRows] = useState<ChatRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [on, setOn] = useState<Chip>('all');
  const [whole, setWhole] = useState(false);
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

  const game = (id: string) => names.find((g) => g.id === id)?.shortTitle ?? id;
  const saves = useSaves(me);
  const shown = rows && (on === 'all' || on === 'unread') ? filterChats(rows, on) : [];
  // Nothing of your own yet (or signed out): what's busy leads.
  const none = me === null || (rows?.length === 0 && !saves?.size && on !== 'saved');
  const busy = <BusyNow key="busy" game={game} leads={none} yourChats={rows ?? (me === null || failed ? NO_ROWS : null)} onLeave={onLeave} />;
  const yours = (
    <section key="yours" aria-label="Your chats">
      {me === null ? (
        <div className="grid justify-items-center gap-3 px-6 py-6 text-center text-sm text-muted">
          <p>Sign in and your chats from every game gather here.</p>
          <SignInPrompt>Sign in</SignInPrompt>
        </div>
      ) : me && (on === 'saved' || on === 'tagged') ? <Messages key={on} which={on} me={me} game={game} again={on === 'saved' ? saves?.size : version} onLeave={onLeave} />
      : failed && !rows ? (
        <p role="status" className="m-4 rounded-2xl bg-berry-soft px-4 py-3 text-sm text-berry">Couldn&apos;t reach the village just now. Close this and try again.</p>
      ) : !rows ? <Waiting label="Loading your chats" />
        : shown.length === 0 ? <p className="px-6 py-6 text-center text-sm text-muted">{CHIPS.find((c) => c.key === on)!.empty}</p> : (
          <>
            <ul aria-label="Chats">
              {shown.slice(0, whole ? undefined : CHAT_HOME.yours).map((c) => <Row key={refId(c.ref)} chat={c} game={game} onLeave={onLeave} />)}
            </ul>
            {!whole && shown.length > CHAT_HOME.yours && (
              <button type="button" onClick={() => setWhole(true)} className="block w-full px-4 py-3 text-left text-sm font-bold hover:bg-card-2 focus-visible:-outline-offset-2">Show all {shown.length}</button>
            )}
          </>
        )}
    </section>
  );
  return (
    <Overlay onClose={onClose} style={{ '--chats-left': `${at.left}px`, '--chats-top': `${at.top}px` } as CSSProperties}
      className="flex items-end justify-center bg-ink/30 backdrop-blur-sm sm:items-start sm:justify-start">
      <div ref={box} role="dialog" aria-modal="true" aria-label="Chats" tabIndex={-1} onClick={(e) => e.stopPropagation()}
        className="your-chats rise surface pop flex h-[80dvh] w-full flex-col overflow-hidden rounded-t-[2rem] text-ink outline-none sm:h-auto sm:max-h-[min(44rem,calc(100dvh-var(--chats-top)-1rem))] sm:min-h-64 sm:w-[26rem] sm:rounded-2xl">
        <div className="flex items-center gap-2 px-4 pb-1 pt-3">
          <h2 className="font-display text-xl">{none ? 'Chats' : 'Your chats'}</h2>
          <button type="button" onClick={onClose} aria-label="Close chats" className="-mr-1.5 ml-auto grid size-11 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><X size={18} aria-hidden="true" /></button>
        </div>
        <button type="button" onClick={onSearch} className="mx-4 mb-2.5 flex h-11 items-center gap-2.5 rounded-xl bg-card px-3 text-left text-muted ring-1 ring-line hover:ring-ink">
          <Search size={17} aria-hidden="true" className="shrink-0" /><span className="truncate">Search chats, entries and Blocks</span>
        </button>
        {reports > 0 && (
          <ReportsLink reports={reports} onLeave={onLeave} />
        )}
        {me && !none && (
          <div role="group" aria-label="Show" className="flex gap-1.5 px-4 pb-2.5">
            {CHIPS.map((c) => (
              <button key={c.key} type="button" aria-pressed={c.key === on} onClick={() => setOn(c.key)}
                className={'tap h-9 rounded-full px-3.5 text-sm font-bold ring-1 ' + (c.key === on ? 'bg-signal text-[#15171c] ring-signal' : 'bg-card text-ink ring-line hover:ring-ink')}>{c.name}</button>
            ))}
          </div>
        )}
        <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain border-t border-line pb-[env(safe-area-inset-bottom)]">
          {none ? [busy, yours] : [yours, busy]}
        </div>
      </div>
    </Overlay>
  );
}

const Waiting = ({ label }: { label: string }) => (
  <div role="status" aria-label={label} className="grid gap-2 p-4">{[0, 1, 2].map((i) => <div key={i} className="shimmer h-14 rounded-xl" />)}</div>
);

const NO_ROWS: ChatRow[] = [];
/** The busiest threads in your games, or in every game when you have none (or yours are quiet): Rising, with live dots. Not
 *  the ones in Your chats, which are right above (`yourChats`, null while they load). */
function BusyNow({ game, leads, yourChats, onLeave }: { game: (id: string) => string; leads: boolean; yourChats: ChatRow[] | null; onLeave: () => void }) {
  const all = useGames();
  const { yours, ready: gamesReady } = useYourGames();
  const ready = gamesReady && yourChats !== null;
  const { posts, state } = usePosts('games', 'home');
  const top = useMemo(() => {
    const had = new Set(yourChats?.map((c) => refId(c.ref)));
    return busyNow(posts.filter((p) => !had.has(refId({ place: p.place, thread: p.thread }))), yours.map((g) => g.id), listed(all).map((g) => g.id), CHAT_HOME.busy);
  }, [posts, yours, all, yourChats]);
  return (
    <section aria-label="Busy now" className="pb-2">
      <div className="flex items-center gap-2 pl-4 pr-2 pt-2">
        <h3 className="font-display text-lg">Busy now</h3>
        <Link href={forumPath(SITE)} replace onClick={onLeave} aria-label="See all in the Village forum"
          className="tap ml-auto inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-sm font-bold hover:bg-card-2">See all <ArrowRight size={14} aria-hidden="true" /></Link>
      </div>
      {leads && <p className="px-4 pb-1 text-sm text-muted">Jump in anywhere.</p>}
      {/* Which games and chats are yours is settled first, so the list doesn't change under a finger. */}
      {(!ready || state === 'loading') && !(ready && top.length) ? <Waiting label="Loading what's busy" />
        : top.length ? (
          <ul aria-label="Busy now">
            {top.map((p) => (
              <Line key={p.thread} href={forumHref(p.place, { chat: p.thread })} onGo={onLeave} busy={p.thread}
                path={crumbs(p.place, p.place.scope === 'game' ? game(p.place.game) : null, p.topic).slice(1).map((c) => c.label)} title={p.title}
                side={<span className="inline-flex items-center gap-2.5"><LiveDot at={p.lastAt} /><time dateTime={p.lastAt}>{ago(p.lastAt)}</time></span>}
                under={<span className="inline-flex items-center gap-2"><PostState post={p} />{p.replies > 0 && <span>{p.replies} {p.replies === 1 ? 'reply' : 'replies'}</span>}</span>} />
            ))}
          </ul>
        ) : <p className="px-4 py-3 text-sm text-muted">{state === 'offline' ? "Couldn't reach the village just now." : yourChats?.length ? 'Nothing else is busy right now.' : 'All quiet. Start a chat in your game and it could be the first.'}</p>}
    </section>
  );
}

/** One chat in either list: where it is, its name and a line, with how fresh it is at the right. */
function Line({ href, onGo, path, title, line, draft = false, strong = false, side, under, id, busy, saved, tagged }: {
  href: string; onGo: () => void; path: string[]; title: string; line?: string; /** Something is written in its box and not sent. */ draft?: boolean; strong?: boolean; side: ReactNode; under?: ReactNode;
  id?: string; busy?: string; saved?: number; tagged?: number;
}) {
  return (
    <li className="border-b border-line last:border-b-0">
      <Link href={href} replace data-your-chat={id} data-busy-chat={busy} data-saved={saved} data-tagged={tagged}
        onClick={(e) => { if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) onGo(); }}
        className="flex items-start gap-3 px-4 py-2.5 hover:bg-card-2 focus-visible:-outline-offset-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-muted">{path.join(' › ')}</span>
          <span className={'block truncate ' + (strong ? 'font-extrabold' : 'font-bold')}>{title}</span>
          {draft ? <span className="block text-sm"><span data-draft className="inline-block rounded-md bg-card-2 px-1.5 text-xs font-bold leading-5 text-ink ring-1 ring-line">Draft</span></span>
            : line && <span className={'block truncate text-sm ' + (strong ? 'text-ink' : 'text-muted')}>{line}</span>}
        </span>
        <span className="grid shrink-0 justify-items-end gap-1 pt-0.5 text-xs text-muted">{side}{under}</span>
      </Link>
    </li>
  );
}

/** Messages, not chats: what you saved, or what tags you (who, then what they said), the newest first. Each opens its chat at
 *  that message. It's read again when `again` changes: something was saved, or came in. */
function Messages({ which, me, game, again, onLeave }: { which: 'saved' | 'tagged'; me: string; game: (id: string) => string; again?: number; onLeave: () => void }) {
  const [rows, setRows] = useState<MessageRow[] | null>(null);
  const saved = which === 'saved';
  const [failed, setFailed] = useState(false);
  const [whole, setWhole] = useState(false);
  useEffect(() => {
    let gone = false;
    (saved ? loadSaved : loadTagged)(me).then((r) => { if (!gone) { setRows(r); setFailed(false); } }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [me, saved, again]);
  // Already in the open chat, at this very address: the link has nothing to change.
  const go = (r: MessageRow) => {
    openAt('', null);
    if (window.location.pathname + window.location.search === r.href) showInList(document.getElementById(`msg-${r.id}`));
    onLeave();
  };
  if (!rows) return failed ? <p role="status" className="m-4 rounded-2xl bg-berry-soft px-4 py-3 text-sm text-berry">Couldn&apos;t reach the village just now. Close this and try again.</p> : <Waiting label={saved ? 'Loading what you saved' : 'Loading your tags'} />;
  if (!rows.length) return <p className="px-6 py-6 text-center text-sm text-muted">{CHIPS.find((c) => c.key === which)!.empty}</p>;
  return (
    <>
      <ul aria-label={saved ? 'Saved' : 'Tagged'}>
        {rows.slice(0, whole ? undefined : CHAT_HOME.yours).map((s) => (
          <Line key={s.id} href={s.href} onGo={() => go(s)} saved={saved ? s.id : undefined} tagged={saved ? undefined : s.id} path={s.path(game)} strong={s.fresh}
            title={saved ? s.words : s.by} line={saved ? s.by : s.words} side={<time dateTime={s.at}>{ago(s.at)}</time>}
            under={s.fresh && <span className="rounded-full bg-signal px-1.5 font-bold leading-5 text-[#15171c]">New</span>} />
        ))}
      </ul>
      {!whole && rows.length > CHAT_HOME.yours && (
        <button type="button" onClick={() => setWhole(true)} className="block w-full px-4 py-3 text-left text-sm font-bold hover:bg-card-2 focus-visible:-outline-offset-2">Show all {rows.length}</button>
      )}
    </>
  );
}

function Row({ chat: c, game, onLeave }: { chat: ChatRow; game: (id: string) => string; onLeave: () => void }) {
  const { place, thread } = c.ref, chat = chatId(place.scope === 'game' ? place.game : '', thread ?? MAIN_CHAT);
  return (
    <Line href={c.href} id={refId(c.ref)} path={c.path(game)} title={c.title} line={c.line} draft={hasUnsent([chat])} strong={c.unread > 0}
      onGo={() => { openAt(chat, c.openAt); onLeave(); }}
      side={c.lastAt && <time dateTime={c.lastAt}>{ago(c.lastAt)}</time>}
      // Yellow is what the bubble counts; gray is talk in a chat you posted in but don't follow.
      under={c.unread > 0 && <span className={'rounded-full px-1.5 text-center font-bold leading-5 ' + (c.aimed ? 'bg-signal text-[#15171c]' : 'bg-card-2 text-muted ring-1 ring-line')}>{badgeText(c.unread)}<span className="sr-only"> new</span></span>} />
  );
}

/** To where reports are handled: the Staff room, or for a game's moderator, who can't go in, that game's Notice Board. */
function ReportsLink({ reports, onLeave }: { reports: number; onLeave: () => void }) {
  const me = useAccount(), { reportGame } = useBadge();
  // Until it's known who you are, the Staff room, which shows a game's moderator the way to their own.
  return (
    <Link href={me && !isStaff(me) && reportGame ? noticeBoardHref(reportGame) : '/staff'} replace onClick={onLeave} className="mx-4 mb-2.5 flex min-h-11 items-center gap-2 rounded-xl bg-report px-3 py-2.5 text-sm font-bold text-white">
      <Flag size={16} aria-hidden="true" /> {reports === 1 ? '1 report needs you' : `${reports} reports need you`} <ArrowRight size={15} className="ml-auto" aria-hidden="true" />
    </Link>
  );
}
