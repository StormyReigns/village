'use client';

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowRight, Flag, Search } from 'lucide-react';
import { listed } from '@/data/games';
import { ago, showInList } from '@/app/g/[game]/workshop/chat/bits';
import { warmPosts } from '@/app/g/[game]/workshop/useWorkshop';
import { useBadge, useMyId } from '@/components/chat/badge';
import { useSaves } from '@/components/chat/saves';
import { openSearch } from '@/components/chat/SearchHost';
import { openAt } from '@/components/chat/useReading';
import { loadSaved, loadTagged, loadYourChats, type ChatRow, type MessageRow } from '@/components/chat/your-chats';
import { signedOut } from '@/components/asked';
import { useGames } from '@/components/GamesProvider';
import { SignInPrompt } from '@/components/SignInPrompt';
import { isStaff, useAccount } from '@/components/useVillager';
import { useViewAsSetting } from '@/components/viewAs';
import { badgeText } from '@/lib/chat-bubble';
import type { Place } from '@/lib/chat-data';
import { placeCode } from '@/lib/chat-search';
import { chatId, chatIsHere, freshState, listId, wasReturnedTo } from '@/lib/chat-trail';
import { BUSY, busyNow, forumHref, forumOrder, forumPath, MAIN_CHAT, whereSaid } from '@/lib/forum';
import type { ForumTimes } from '@/lib/forum-times';
import { forumsScript, YOURS_KEPT } from '@/lib/first-draw';
import { filterChats, refId, yoursFirst } from '@/lib/my-chats';
import { noticeBoardHref } from '@/lib/reports';
import { hasSignIn } from '@/lib/shelf';
import { hasUnsent } from '@/lib/unsent-chat';
import { ForumMark } from './ForumMark';
import { useHereLine, useWatchHere } from './here';
import { LiveDot } from './LiveDot';
import { PostState } from './PostVotes';
import { useChatStop } from './useChatStop';
import { loadStarters, type Starter } from './starters';
import { usePosts } from './usePosts';
import { useYourGames } from './useYourGames';

// The forum home (Build 62, docs/forums.md): the front door to every chat, at /forums, or /g/<game>/forums from a game. Yours
// (what you follow or posted in), Busy now in every forum, then the forums themselves. One scroll on a phone; on a computer Yours is
// at the left, the rest at the right. A page like any other, so Back from a chat is this list where it was left.

/** How many of your chats show before "Show all", and how many forums' "here now" are listened to at once. */
const HOME = { yours: 5, watch: 8 } as const;

type Show = 'all' | 'unread' | 'tagged' | 'saved';
const CHIPS: { key: Show; name: string; empty: string }[] = [
  { key: 'all', name: 'All', empty: 'No chats yet. Say something anywhere and it lands here.' },
  { key: 'unread', name: 'Unread', empty: 'All caught up. Nothing new for you.' },
  { key: 'tagged', name: 'Tagged', empty: 'Nobody has tagged you yet. Give them something to talk about.' },
  { key: 'saved', name: 'Saved', empty: 'Nothing saved yet. Hold a message and tap Save to keep it here.' },
];
const UNREACHED = "Couldn't reach the village just now.";
const box = 'surface overflow-hidden rounded-2xl';

/** Whether this browser has a sign-in, known before anyone has answered whose. Null in the page's own HTML, which has both places: a script marks
 *  which (src/lib/first-draw.ts). */
const never = () => () => {};
const useSignIn = () => useSyncExternalStore<boolean | null>(never, () => hasSignIn(document.cookie), () => null);

type GameName = (id: string) => string;
const nameIn = (game: GameName, p: Place) => (p.scope === 'game' ? game(p.game) : null);

const LISTS = 'lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]', RIGHT = 'grid grid-cols-[minmax(0,1fr)] gap-3 lg:gap-4';

export function ForumsHome({ from = null, times }: { /** The game it was opened from. */ from?: string | null; times: ForumTimes }) {
  const games = useGames(), me = useMyId();
  useLayoutEffect(chatIsHere, []);
  const game: GameName = (id) => games.find((g) => g.id === id)?.shortTitle ?? id;
  const yours = useYours(me);
  const { posts, state } = usePosts('everywhere', 'home');
  const { yours: yourGames, ready } = useYourGames();
  const order = useMemo(() => forumOrder(from, yourGames.map((g) => g.id), listed(games).map((g) => g.id), times), [from, yourGames, games, times]);
  // Not the ones in Yours, right beside it. Which those are is known first, so the list doesn't change under a finger.
  const known = me === null || yours.failed || yours.rows !== null;
  // Talk that's only in Yours is talk all the same: then it isn't quiet. With no posts the clock isn't read: the page's own HTML is built
  // ahead, and whatever reads the clock is left out of it.
  const talking = useMemo(() => posts.length > 0 && busyNow(posts, listed(games).map((g) => g.id), 1).length > 0, [posts, games]);
  const busy = useMemo(() => {
    const had = new Set(yours.rows?.map((c) => refId(c.ref)));
    return known && posts.length ? busyNow(posts.filter((p) => !had.has(refId(p))), listed(games).map((g) => g.id)) : [];
  }, [posts, yours.rows, games, known]);
  // Signed out the page is only read: no live line, so no "3 here now" either.
  useWatchHere(signedOut() ? [] : [...new Map([...busy.map((p) => p.place), ...order.near].map((p) => [placeCode(p), p])).values()].slice(0, HOME.watch));
  // The shared times are up to 5 minutes old; a post read just now may be newer.
  const lastAt = useMemo(() => {
    const at: ForumTimes = { ...times };
    for (const p of posts) { const code = placeCode(p.place); if ((at[code] ?? '') < p.lastAt) at[code] = p.lastAt; }
    return at;
  }, [posts, times]);
  const kept = useSignIn(), visitor = useViewAsSetting() === 'visitor', signedIn = me === undefined ? (kept === null ? null : kept && !visitor) : me !== null;
  const out = signedIn === false;
  return (
    <div data-forums-home className="group/forums forum-list" suppressHydrationWarning>
      {signedIn === null && <script dangerouslySetInnerHTML={{ __html: forumsScript }} />}
      {/* Only these read the address, so all the rest is in the page's own HTML, on screen before any code has run. */}
      <Suspense fallback={null}><Stop /></Suspense>
      <div data-topics className="forum-topics forums-top">
        <h1 className="sr-only">Forums</h1>
        <button type="button" aria-haspopup="dialog" onClick={() => openSearch({ here: from ?? '' })}
          className="tap flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-card px-3 text-left text-sm text-muted ring-1 ring-line hover:ring-ink pointer-coarse:h-10">
          <Search size={17} aria-hidden="true" className="shrink-0" /><span className="truncate">Search chats, entries and lists</span>
        </button>
      </div>
      <div className={'grid grid-cols-[minmax(0,1fr)] items-start gap-3 px-3 sm:px-4 lg:gap-4 ' + (signedIn ? LISTS : out ? 'lg:grid-cols-2' : 'lg:grid-cols-2 group-data-in/forums:lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]')}>
        {!signedIn && (
          <section aria-label="Yours" className={box + ' flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 lg:col-span-2' + (out ? '' : ' group-data-in/forums:hidden')}>
            <p className="min-w-0 flex-1 text-sm">Sign in to follow chats and see what&apos;s new for you.</p>
            <SignInPrompt>Sign in</SignInPrompt>
          </section>
        )}
        {signedIn === null ? <YoursPlace early /> : signedIn && <Suspense fallback={<YoursPlace />}><Yours me={me} game={game} {...yours} /></Suspense>}
        <div className={signedIn ? RIGHT : out ? 'contents' : 'grid grid-cols-[minmax(0,1fr)] gap-3 lg:contents lg:gap-4 group-data-in/forums:lg:grid'}>
          <BusyNow busy={busy} talking={talking} loading={!known || (state === 'loading' && !busy.length)} offline={state === 'offline'} order={[...order.near, ...order.others]} ordered={ready} game={game} />
          <Forums from={from} order={order} ready={ready} lastAt={lastAt} game={game} />
        </div>
      </div>
    </div>
  );
}

/** This page is a step of its own on the way back, left and returned to at the same spot. */
function Stop() {
  useChatStop(listId(usePathname()), 'Forums');
  return null;
}

/** Its shape while the page arrives. */
export const ForumsLoading = () => (
  <div className="forum-list"><div className="h-14" />
    <div className="grid grid-cols-1 gap-3 px-3 sm:px-4 lg:grid-cols-2 lg:gap-4"><div className={box}><Waiting label="Loading" rows={BUSY.show} /></div><div className={box}><Waiting label="Loading" rows={BUSY.show} /></div></div>
  </div>
);
/** Rows on their way, as tall as the lines that come (Line): `said` with their latest words, as in Yours. */
const Waiting = ({ label, rows = 3, said = false }: { label: string; rows?: number; said?: boolean }) => (
  <div role="status" aria-label={label}>{Array.from({ length: rows }, (_, i) => <div key={i} className="border-b border-line px-4 py-2.5 last:border-b-0"><div className={'shimmer rounded-xl ' + (said ? 'h-14' : 'h-9')} /></div>)}</div>
);
const Title = ({ children, side }: { children: ReactNode; side?: ReactNode }) => (
  <div className="flex min-h-11 items-center gap-2 px-4 pt-1"><h2 className="font-display text-lg">{children}</h2>{side}</div>
);

// Yours --------------------------------------------------------------------------------------------------------------------------

/** Yours before your chats are in: as tall as it was the last time on this device, else as with a few. `early`: in the page's own HTML, for someone signed in. */
const TALL = { height: 'var(--yours-tall, auto)' };
const YoursPlace = ({ early = false }: { early?: boolean }) => (
  <section aria-label="Yours" style={TALL} className={box + (early ? ' hidden group-data-in/forums:block' : '')} suppressHydrationWarning>
    <Title>Yours</Title><div className="h-[2.875rem]" /><div className="border-t border-line"><Waiting label="Loading your chats" rows={HOME.yours} said /></div>
  </section>
);

/** Your chats as they were last read on this page: on screen at once when you're back. Only ever shown to the same person. */
let last: { me: string; rows: ChatRow[] } | null = null;

function useYours(me: string | null | undefined) {
  const { version } = useBadge();
  const [rows, setRows] = useState<ChatRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  /** What was unread as you left for a chat: still under Unread when you're back, so the list is as you left it. */
  const [held, setHeld] = useState<Set<string>>(new Set());
  /** Opened anew, not come back to: put in order again. */
  const anew = useRef(true);
  useLayoutEffect(() => {
    anew.current = !wasReturnedTo();
    if (!me) return;
    const had = last?.me === me ? last.rows : null;
    setHeld(new Set(anew.current ? [] : had?.filter((c) => c.unread > 0).map((c) => refId(c.ref))));
    setRows(had && (anew.current ? yoursFirst(had) : had));
  }, [me]);
  // Read again whenever the bubble's number is: something new came in, or was read.
  useEffect(() => {
    if (!me) return;
    let gone = false;
    loadYourChats(me).then((r) => {
      if (gone) return;
      const rows = yoursFirst(r, !anew.current && last?.me === me ? last.rows : null);
      anew.current = false;
      last = { me, rows };
      setRows(rows); setFailed(false);
    }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [me, version]);
  return { rows: me ? rows : null, failed: failed && !rows, held };
}

/** Which of your chats show is in the address (?show=unread&all=1), changed in place: Back from a chat is the same list, and a link here
 *  always starts from All. */
function useShow() {
  const q = useSearchParams(), path = usePathname(), asked = q.get('show');
  const on: Show = CHIPS.find((c) => c.key === asked)?.key ?? 'all', whole = q.get('all') === '1';
  const go = (show: Show, all: boolean) => {
    const s = [show !== 'all' && `show=${show}`, all && 'all=1'].filter(Boolean).join('&');
    window.history.replaceState(freshState(), '', path + (s ? `?${s}` : ''));
  };
  return { on, whole, pick: (show: Show) => go(show, false), showAll: () => go(on, true) };
}

function Yours({ me, game, rows, failed, held }: { me: string | null | undefined; game: GameName; rows: ChatRow[] | null; failed: boolean; held: Set<string> }) {
  const { on, whole, pick, showAll } = useShow();
  const { version, reports } = useBadge(), self = useViewAsSetting() === 'self';
  // Only asked where it shows: under Saved, and with no chats, where it decides whether there's anything to pick from.
  const saves = useSaves(on === 'saved' || rows?.length === 0 ? me : null);
  const unread = filterChats(rows ?? [], 'unread'), shown = on === 'unread' ? (rows ?? []).filter((c) => c.unread > 0 || held.has(refId(c.ref))) : rows ?? [];
  const section = useRef<HTMLElement>(null), plain = Boolean(rows) && on === 'all' && !whole;
  useEffect(() => {
    if (plain && section.current) try { localStorage.setItem(YOURS_KEPT, JSON.stringify({ w: innerWidth, h: Math.round(section.current.getBoundingClientRect().height) })); } catch { /* storage unavailable: it's guessed */ }
  }, [plain, rows]);
  const none = rows?.length === 0 && !saves?.size && on === 'all';
  return (
    <section ref={section} aria-label="Yours" className={box} style={!rows && !failed && on === 'all' ? TALL : undefined}>
      <Title>Yours</Title>
      {reports > 0 && self && <ReportsLink reports={reports} />}
      {!none && (
        <div role="group" aria-label="Show" className="flex gap-1.5 px-4 pb-2.5 pt-0.5">
          {CHIPS.map((c) => (
            <button key={c.key} type="button" aria-pressed={c.key === on} onClick={() => pick(c.key)}
              className={'tap h-9 rounded-full px-3 text-sm font-bold ring-1 ' + (c.key === on ? 'bg-(--forum-accent) text-[#15171c] ring-(--forum-accent)' : 'bg-card text-ink ring-line hover:ring-ink')}>
              {c.name}{c.key === 'unread' && unread.length > 0 && <span className="ml-1 font-normal opacity-70">{badgeText(unread.length)}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="border-t border-line">
        {me && (on === 'saved' || on === 'tagged') ? <Messages key={on} which={on} me={me} game={game} again={on === 'saved' ? saves?.size : version} whole={whole} onAll={showAll} />
          : failed ? <Failed /> : !rows ? <Waiting label="Loading your chats" rows={HOME.yours} said />
          : shown.length === 0 ? <Empty>{CHIPS.find((c) => c.key === on)!.empty}</Empty> : (
            <>
              <ul aria-label="Chats">{shown.slice(0, whole ? undefined : HOME.yours).map((c) => <Row key={refId(c.ref)} chat={c} game={game} />)}</ul>
              {!whole && shown.length > HOME.yours && <All n={shown.length} onClick={showAll} />}
            </>
          )}
      </div>
    </section>
  );
}
const Empty = ({ children }: { children: ReactNode }) => <p className="px-4 py-4 text-sm text-muted">{children}</p>;
const Failed = () => <p role="status" className="m-4 rounded-2xl bg-berry-soft px-4 py-3 text-sm text-berry">{UNREACHED} Refresh the page to try again.</p>;
const All = ({ n, onClick }: { n: number; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="block min-h-11 w-full px-4 py-2.5 text-left text-sm font-bold hover:bg-card-2 focus-visible:-outline-offset-2">Show all {n}</button>
);

function Row({ chat: c, game }: { chat: ChatRow; game: GameName }) {
  const { place, thread } = c.ref, chat = chatId(place.scope === 'game' ? place.game : '', thread ?? MAIN_CHAT);
  return (
    <Line row={refId(c.ref)} href={c.href} attrs={{ 'data-your-chat': refId(c.ref) }} path={c.path(game)} title={c.title} line={c.line} draft={hasUnsent([chat])} strong={c.unread > 0}
      onGo={() => openAt(chat, c.openAt)}
      side={c.lastAt && <><LiveDot at={c.lastAt} /><time dateTime={c.lastAt}>{ago(c.lastAt)}</time></>}
      // Yellow is what the bubble counts; gray is talk in a chat you posted in but don't follow.
      under={c.unread > 0 && <span className={'rounded-full px-1.5 text-center font-bold leading-5 ' + (c.aimed ? 'bg-signal text-[#15171c]' : 'bg-card-2 text-muted ring-1 ring-line')}>{c.tagged && <span aria-hidden="true">@ </span>}{badgeText(c.unread)}<span className="sr-only"> new{c.tagged ? ', you were tagged' : ''}</span></span>} />
  );
}

/** Messages, not chats: what you saved, or what tags you (who, then what they said), the newest first. Each opens its chat at
 *  that message. It's read again when `again` changes: something was saved, or came in. */
function Messages({ which, me, game, again, whole, onAll }: { which: 'saved' | 'tagged'; me: string; game: GameName; again?: number; whole: boolean; onAll: () => void }) {
  const [rows, setRows] = useState<MessageRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const saved = which === 'saved';
  useEffect(() => {
    let gone = false;
    (saved ? loadSaved : loadTagged)(me).then((r) => { if (!gone) { setRows(r); setFailed(false); } }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [me, saved, again]);
  if (!rows) return failed ? <Failed /> : <Waiting label={saved ? 'Loading what you saved' : 'Loading your tags'} rows={HOME.yours} said />;
  if (!rows.length) return <Empty>{CHIPS.find((c) => c.key === which)!.empty}</Empty>;
  return (
    <>
      <ul aria-label={saved ? 'Saved' : 'Tagged'}>
        {rows.slice(0, whole ? undefined : HOME.yours).map((s) => (
          <Line key={s.id} row={`msg|${s.id}`} href={s.href} onGo={() => { openAt('', null); showInList(document.getElementById(`msg-${s.id}`)); }} attrs={{ [saved ? 'data-saved' : 'data-tagged']: s.id }} path={s.path(game)} strong={s.fresh}
            title={saved ? s.words : s.by} line={saved ? s.by : s.words} side={<time dateTime={s.at}>{ago(s.at)}</time>}
            under={s.fresh && <span className="rounded-full bg-signal px-1.5 font-bold leading-5 text-[#15171c]">New</span>} />
        ))}
      </ul>
      {!whole && rows.length > HOME.yours && <All n={rows.length} onClick={onAll} />}
    </>
  );
}

/** To where reports are handled: the Staff room, or for a game's moderator, who can't go in, that game's Notice Board. */
function ReportsLink({ reports }: { reports: number }) {
  const me = useAccount(), { reportGame } = useBadge();
  // Until it's known who you are, the Staff room, which shows a game's moderator the way to their own.
  return (
    <Link href={me && !isStaff(me) && reportGame ? noticeBoardHref(reportGame) : '/staff'} className="mx-4 mb-2.5 flex min-h-11 items-center gap-2 rounded-xl bg-report px-3 py-2.5 text-sm font-bold text-white">
      <Flag size={16} aria-hidden="true" /> {reports === 1 ? '1 report needs you' : `${reports} reports need you`} <ArrowRight size={15} className="ml-auto" aria-hidden="true" />
    </Link>
  );
}

// Busy now -----------------------------------------------------------------------------------------------------------------------

/** The busiest threads of every forum, or with none the pinned starters: never an empty box. */
function BusyNow({ busy, talking, loading, offline, order, ordered, game }: {
  busy: ReturnType<typeof usePosts>['posts']; /** Someone answered someone lately, in Yours included. */ talking: boolean; loading: boolean; offline: boolean; order: Place[]; /** Which games are yours is known. */ ordered: boolean; game: GameName;
}) {
  const quiet = !loading && !busy.length, [starters, setStarters] = useState<Starter[] | null>(null);
  useEffect(() => {
    if (!quiet || starters) return;
    let gone = false;
    loadStarters().then((s) => { if (!gone) setStarters(s); }, () => { if (!gone) setStarters([]); });
    return () => { gone = true; };
  }, [quiet, starters]);
  // Those of the forums nearest to you first, and one a forum before a second of any.
  const start = useMemo(() => {
    const at = new Map(order.map((p, i) => [placeCode(p), i])), seen = new Map<string, number>();
    return (starters ?? []).filter((s) => at.has(placeCode(s.place)))
      .map((s) => { const code = placeCode(s.place), n = seen.get(code) ?? 0; seen.set(code, n + 1); return { s, n, i: at.get(code)! }; })
      .sort((a, b) => a.n - b.n || a.i - b.i).slice(0, BUSY.show).map((x) => x.s);
  }, [starters, order]);
  // "12 here now" once a forum, on its first thread.
  const first = new Set(busy.filter((p, i) => busy.findIndex((q) => placeCode(q.place) === placeCode(p.place)) === i));
  // Nothing busy: it says what to do instead. Neither name until it's known which, so one never turns into the other.
  const waiting = loading || (quiet && (!starters || !ordered)), name = quiet && !offline ? 'Start a chat' : 'Busy now';
  return (
    <section aria-label={name} data-busy-now className={box}>
      <Title>{waiting ? <span aria-hidden="true" className="shimmer inline-block w-24 rounded-md">&nbsp;</span> : name}</Title>
      {waiting ? <Waiting label="Loading what's busy" rows={BUSY.show} /> : busy.length ? (
        <ul aria-label="Busy now">
          {busy.map((p) => (
            <Line key={p.thread} row={`busy|${p.thread}`} href={forumHref(p.place, { chat: p.thread })} attrs={{ 'data-busy-chat': p.thread }} onNear={() => { warmPosts([p]).catch(() => {}); }}
              path={whereSaid(p.place, nameIn(game, p.place), p.topic)} here={first.has(p) ? p.place : undefined} title={p.title}
              side={<><LiveDot at={p.lastAt} /><time dateTime={p.lastAt}>{ago(p.lastAt)}</time></>}
              under={<span className="inline-flex items-center gap-2"><PostState post={p} /><span>{p.replies} {p.replies === 1 ? 'reply' : 'replies'}</span></span>} />
          ))}
        </ul>
      ) : start.length ? (
        <>
          <p className="px-4 pb-1.5 text-sm text-muted">{talking ? '' : 'Quiet right now. '}Good ones to get talking:</p>
          <ul aria-label="Good ones to start with" className="border-t border-line">
            {start.map((s) => <Line key={s.thread} row={`busy|${s.thread}`} href={forumHref(s.place, { chat: s.thread })} attrs={{ 'data-starter': s.thread }} path={whereSaid(s.place, nameIn(game, s.place), s.topic)} title={s.title} />)}
          </ul>
        </>
      ) : <Empty>{offline ? UNREACHED : 'All quiet. Start a chat in your game and it could be the first.'}</Empty>}
    </section>
  );
}

// Forums -------------------------------------------------------------------------------------------------------------------------

function Forums({ from, order, ready, lastAt, game }: { from: string | null; order: ReturnType<typeof forumOrder>; ready: boolean; lastAt: ForumTimes; game: GameName }) {
  const place = (p: Place) => <div key={placeCode(p)} className="flex h-[3.75rem] items-center border-b border-line px-4 last:border-b-0"><div className="shimmer h-9 w-full rounded-xl" /></div>;
  const row = (p: Place) => <ForumRow key={placeCode(p)} place={p} name={game} at={ready ? lastAt[placeCode(p)] ?? null : undefined} came={p.scope === 'game' && p.game === from} />;
  return (
    <section aria-label="Forums" className={box}>
      <Title>Forums</Title>
      {/* Which games are yours is known before any order shows; the one you came from is first whatever it is. */}
      {!ready ? <div role="status" aria-label="Loading the forums" className="border-t border-line">{from && <ul>{row(order.near[0])}</ul>}{order.near.slice(from ? 1 : 0).map(place)}{order.others.length > 0 && <div aria-hidden="true" className="border-t border-line bg-card-2 px-4 py-1.5 text-xs font-bold">&nbsp;</div>}{order.others.map(place)}</div> : (
        <>
          <ul aria-label="Your forums" className="border-t border-line">{order.near.map(row)}</ul>
          {order.others.length > 0 && <><h3 className="border-t border-line bg-card-2 px-4 py-1.5 text-xs font-bold text-muted">More games</h3><ul aria-label="More games" className="border-t border-line">{order.others.map(row)}</ul></>}
        </>
      )}
    </section>
  );
}

const ABOUT = { site: 'Every game in one square', talk: 'Ideas and bugs for Village itself' };
function ForumRow({ place, name, at, came }: { place: Place; name: GameName; /** Undefined: not said yet. The page's own HTML is built ahead, so it can't say how long ago anything was. */ at?: string | null; came: boolean }) {
  const here = useHereLine(place), about = came ? "This game's forum" : place.scope === 'game' ? '' : ABOUT[place.scope];
  return (
    <li className="border-b border-line last:border-b-0" data-chat-row={`forum|${placeCode(place)}`}>
      <Link href={forumPath(place)} data-forum-row={placeCode(place)} className="flex h-[3.75rem] items-center gap-3 px-4 hover:bg-card-2 focus-visible:-outline-offset-2">
        <ForumMark place={place} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{place.scope === 'game' ? name(place.game) : place.scope === 'talk' ? 'Village talk' : 'Village forum'}</span>
          {(here || about) && <span className="block truncate text-xs text-muted">{here ? <span data-here-now className="here-now font-bold">{here}</span> : about}</span>}
        </span>
        <span className="inline-flex shrink-0 items-center gap-2 text-xs text-muted">{at ? <><LiveDot at={at} /><time dateTime={at}><span className="sr-only">Last active </span>{ago(at)}</time></> : at === null && 'No chats yet'}</span>
      </Link>
    </li>
  );
}

// One chat in any of the lists ----------------------------------------------------------------------------------------------------

/** Where it is, its name and a line, with how fresh it is at the right. `row`: its name for Back, which returns to the row at the top
 *  (useChatStop); not a forum list's own name for the same chat, since Next may keep that page, hidden. */
function Line({ row, href, onGo, onNear, path, here, title, line, draft = false, strong = false, side, under, attrs }: {
  row: string; href: string; onGo?: () => void; onNear?: () => void; path: string[]; /** Its forum, to say how many are in it. */ here?: Place; title: string; line?: string;
  /** Something is written in its box and not sent. */ draft?: boolean; strong?: boolean; side?: ReactNode; under?: ReactNode; attrs?: Record<string, string | number>;
}) {
  return (
    <li className="border-b border-line last:border-b-0" data-chat-row={`home|${row}`}>
      <Link href={href} {...attrs} onPointerEnter={onNear} onPointerDown={onNear} onFocus={onNear}
        onClick={(e) => { if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) onGo?.(); }}
        className="flex items-start gap-3 px-4 py-2.5 hover:bg-card-2 focus-visible:-outline-offset-2">
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 gap-2 text-xs text-muted"><span className="truncate">{path.join(' › ')}</span>{here && <Here place={here} />}</span>
          <span data-title className={'line-clamp-2 break-words leading-5 ' + (strong ? 'font-extrabold' : 'font-bold')}>{title}</span>
          {draft ? <span className="block text-sm"><span data-draft className="inline-block rounded-md bg-card-2 px-1.5 text-xs font-bold leading-5 text-ink ring-1 ring-line">Unsent</span></span>
            : line && <span className={'block truncate text-sm ' + (strong ? 'text-ink' : 'text-muted')}>{line}</span>}
        </span>
        {(side || under) && <span className="grid shrink-0 justify-items-end gap-1 pt-0.5 text-xs text-muted"><span className="inline-flex items-center gap-2">{side}</span>{under}</span>}
      </Link>
    </li>
  );
}
function Here({ place }: { place: Place }) {
  const here = useHereLine(place);
  return here && <span data-here-now className="here-now shrink-0 whitespace-nowrap font-bold">{here}</span>;
}
