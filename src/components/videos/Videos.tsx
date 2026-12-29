'use client';

import { useCapturing } from '@/components/capture/capturing';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Flag, MoreHorizontal, PictureInPicture2, Play, Plus, ThumbsDown, ThumbsUp, Trash2, X } from 'lucide-react';
import { canModerate, useVillager } from '@/components/useVillager';
import { BETTER_CHECK_AT, REMOVAL_NOTE, deleteMinutesLeft, embedUrl, formatTime, parseTime, countText, parseVideoLink, subscribeUrl, tallyText, thumbUrl, watchUrl, type LookedUp, type VideoDetails, type VideoLink } from '@/lib/videos';
import { lookUp, useVideos, type LiveVideo } from './useVideos';
import { addSlot, play, removeSlot, setMode, stop, useDock } from './dock';
import { wordColor } from '@/lib/skins';
import { Tip } from '@/components/Tip';
import { Overlay } from '@/components/Overlay';

// Videos on an entry (docs/blocks/videos.md). They play in YouTube's own privacy-enhanced
// player, only after a tap, and every one says who made it, as YouTube says (saved, so nothing here asks YouTube). Two sizes:
//   big    an open guide: the top video as a big card ("See it done"), then the rest
//   small  a character's or item's card, or the entry panel: small rows; tapping one plays it
//          full width in place
// One video plays at a time, in the site's one player (VideoDock), which sits over the video's
// spot and pops out to a corner when you scroll away or tap "Pop out".

const REASONS = [
  { key: 'wrong', label: 'Wrong or out of date' },
  { key: 'spoiler', label: 'Unmarked spoiler' },
  { key: 'spam', label: 'Spam or off topic' },
  { key: 'rude', label: 'Rude or hurtful' },
  { key: 'other', label: 'Something else' },
];

/** The entry's id in the database. Cards are handed entries as EntryContent, but in the app it's
 *  the live Entry with its ref; samples and Workshop previews have none, so they show no videos. */
export const cardIdOf = (entry: object) => ('ref' in entry ? (entry as { ref?: { card?: string } }).ref?.card : undefined);

export function Videos({ cardId, size, name, label, color, className = '', addTo }: {
  /** The entry's id in the database. Samples and starter entries without one show nothing. */
  cardId?: string;
  size: 'big' | 'small';
  /** The entry's name, for "Add a video about Cai". */
  name: string;
  /** The part's heading. */
  label?: string;
  /** The heading's color: the Page color on cards, like their other parts. */
  color?: string;
  className?: string;
  /** Where "Add a video" goes while there are no videos yet, instead of in place. An open guide
   *  puts it under the guide, so a writers' prompt stays out of what players read. */
  addTo?: Element | null;
}) {
  const me = useVillager();
  const data = useVideos(cardId, me?.id);
  const dock = useDock();
  // A picture of it (Copy as image) shows every video.
  const capturing = useCapturing();
  const [adding, setAdding] = useState(false);
  const more = useMoreSheet();
  if (!cardId || data.state === 'missing' || data.state === 'offline') return null;
  const videos = data.videos;
  // Nothing yet while loading, so the card doesn't show "Add a video" and then jump.
  if (data.state === 'loading') return null;

  const adder = adding && (
    <AddVideo name={name} signedIn={Boolean(me)} already={videos.map((v) => v.youtubeId)} onAdd={data.add} onClose={() => setAdding(false)}
      top={videos.length >= BETTER_CHECK_AT ? videos[0] : undefined} />
  );
  if (addTo !== undefined && !videos.length) {
    return addTo && createPortal(
      <>
        <button type="button" onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">
          <Plus size={14} aria-hidden="true" /> Add a video
        </button>
        {adder}
      </>,
      addTo,
    );
  }

  const heading = label ?? (size === 'big' ? 'See it done' : 'Videos');
  // Moderators take any video down; whoever added it gets their first hour (VideoCard).
  const canRemove = (v: LiveVideo) => canModerate(me, v.gameId);
  const shared = { me, data, canRemove };

  // One video up front (Matt, 2026-12-19): the one playing here, else the top one. The rest are in a sheet, so a
  // spot with 30 videos looks and loads like a spot with one (their thumbnails load only when it opens).
  const playingHere = videos.find((v) => dock.now?.id === v.id);
  const front = playingHere ?? videos[0];
  const rest = videos.filter((v) => v !== front);

  return (
    // With no videos yet it only offers "Add a video": a picture of the card (Copy as image) leaves it out.
    <section aria-label={heading} data-capture-hide={videos.length ? undefined : true} className={'grid gap-2 ' + className}>
      <h3 className="text-xs font-bold uppercase tracking-wide text-muted" style={color ? { color: wordColor(color) } : undefined}>{heading}</h3>
      {front && (size === 'big' || playingHere
        ? <VideoCard v={front} {...shared} onClose={size === 'small' ? stop : undefined} />
        : <VideoRow v={front} {...shared} />)}
      {capturing && rest.length > 0 && (
        <ul className="grid gap-2">{rest.map((v) => <li key={v.id}><VideoRow v={v} {...shared} /></li>)}</ul>
      )}
      <div data-capture-hide className="flex flex-wrap items-center gap-2">
        {rest.length > 0 && (
          <button type="button" onClick={more.open} aria-label={`${rest.length} more ${rest.length === 1 ? 'video' : 'videos'}`}
            className="btn-quiet rounded-full px-3 py-1.5 text-sm font-bold">
            +{rest.length} more
          </button>
        )}
        <button type="button" onClick={() => setAdding(true)}
          className={'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ' + (videos.length ? 'text-muted hover:text-ink' : 'btn-quiet')}>
          <Plus size={14} aria-hidden="true" /> Add a video
        </button>
      </div>
      {more.shown && rest.length > 0 && <MoreVideos videos={rest} name={name} {...shared} onClose={more.close} />}
      {adder}
    </section>
  );
}

/** The "+N more" sheet, as a step in the browser's history (like the fix sheet): the phone's swipe-back or the
 *  browser's Back closes it, and closing it steps back. */
function useMoreSheet() {
  const [shown, setShown] = useState(false);
  const pushed = useRef(false);
  const open = useCallback(() => {
    setShown(true);
    if (!pushed.current) {
      window.history.pushState({ villageVideos: true }, '', window.location.href);
      pushed.current = true;
    }
  }, []);
  const close = useCallback(() => {
    setShown(false);
    if (pushed.current) { pushed.current = false; window.history.back(); }
  }, []);
  useEffect(() => {
    if (!shown) return;
    const onPop = () => { if (pushed.current) { pushed.current = false; setShown(false); } };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [shown]);
  return { shown, open, close };
}

/** The rest of a spot's videos, best first, each with its votes. Playing one closes the sheet and plays it up
 *  front, in the spot. */
function MoreVideos({ videos, name, onClose, ...shared }: Shared & { videos: LiveVideo[]; name: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <Overlay onClose={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`More videos about ${name}`} onClick={(e) => e.stopPropagation()}
        className="rise flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-[2rem] bg-card shadow-soft sm:rounded-[2rem]">
        <div className="flex items-center gap-3 px-5 pb-2 pt-5">
          <h2 className="min-w-0 flex-1 font-display text-2xl leading-tight">{videos.length} more {videos.length === 1 ? 'video' : 'videos'}</h2>
          <button type="button" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full bg-card-2" aria-label="Close"><X size={18} aria-hidden="true" /></button>
        </div>
        <ol aria-label="Videos, best first" className="grid min-h-0 gap-3 overflow-y-auto px-5 pb-5">
          {videos.map((v) => <li key={v.id}><VideoRow v={v} {...shared} votes onPlayed={onClose} /></li>)}
        </ol>
      </div>
    </Overlay>
  );
}

type Shared = { me: ReturnType<typeof useVillager>; data: ReturnType<typeof useVideos>; canRemove: (v: LiveVideo) => boolean };

/** The thumbnail with a play button. Once tapped, the site's one player (VideoDock) sits over
 *  this spot; while it's in the corner, the spot says so and can bring it back. */
export function Player({ v, title, seconds = null, underBar = false, onPlay }: { v: Pick<LiveVideo, 'id' | 'youtubeId' | 'start'>; title: string; seconds?: number | null; underBar?: boolean; onPlay?: () => void }) {
  const dock = useDock();
  const playing = dock.now?.id === v.id;
  // React 19 ref cleanup: the spot is handed to the player while it's on the page.
  const slot = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    addSlot(el);
    return () => removeSlot(el);
  }, []);
  return (
    // Under the creator's bar it joins it as one dark block, rounded only at the bottom.
    <div className={'relative aspect-video w-full overflow-hidden bg-ink ' + (underBar ? 'rounded-b-2xl' : 'rounded-2xl')}>
      {playing && !dock.host ? (
        // No VideoDock on this page: play in place, as before.
        <iframe src={embedUrl(v.youtubeId, v.start)} title={title} className="absolute inset-0 size-full" loading="lazy"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      ) : playing ? (
        <div ref={slot} className="absolute inset-0">
          {dock.mode !== 'inline' && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, shown as YouTube serves it */}
              <img src={thumbUrl(v.youtubeId)} alt="" loading="lazy" decoding="async" className="size-full object-cover opacity-30" />
              <span className="absolute inset-0 grid place-content-center justify-items-center gap-2 p-3 text-center text-paper">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold"><PictureInPicture2 size={16} aria-hidden="true" /> Playing in the corner</span>
                <button type="button" onClick={() => setMode('inline')} className="btn-primary rounded-full px-3 py-1.5 text-sm font-bold">Bring it back</button>
              </span>
            </>
          )}
        </div>
      ) : (
        <button type="button" onClick={() => { onPlay?.(); play({ id: v.id, youtubeId: v.youtubeId, start: v.start, title }); }} aria-label={`Play ${title}`} className="group absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, shown as YouTube serves it */}
          <img src={thumbUrl(v.youtubeId)} alt="" className="size-full object-cover" loading="lazy" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-16 place-items-center rounded-full bg-signal text-ink shadow-soft transition group-hover:scale-105">
              <Play size={28} fill="currentColor" aria-hidden="true" className="translate-x-0.5" />
            </span>
          </span>
          {v.start > 0 && <span className="absolute bottom-2 left-2 rounded-full bg-ink/80 px-2 py-0.5 text-xs font-bold text-paper">Starts at {formatTime(v.start)}</span>}
          <Length seconds={seconds} />
        </button>
      )}
    </div>
  );
}

/** How long it is, in the thumbnail's corner, where YouTube puts it. */
function Length({ seconds, small = false }: { seconds: number | null; small?: boolean }) {
  if (!seconds) return null;
  return <span className={'absolute rounded bg-ink/80 font-bold text-paper ' + (small ? 'bottom-1 right-1 px-1 text-[11px]' : 'bottom-2 right-2 px-1.5 py-0.5 text-xs')}><span className="sr-only">Length </span>{formatTime(seconds)}</span>;
}

/** Who made it: an ink bar across the top of the video with YouTube's mark, the channel's picture, its name and how many
 *  subscribe, linking to their channel. The creator is the point of the credit, so their name heads every video (Matt,
 *  2026-11-20), and "Subscribe" sits beside it (Matt, 2026-12-29). One height whatever YouTube says, so nothing moves.
 *  `preview`: checking a link before adding it, where the numbers are listed below. */
function CreatorBar({ info, small = false, preview = false }: { info: VideoDetails; small?: boolean; preview?: boolean }) {
  const subscribers = countText(info.subscribers, 'subscriber');
  return (
    <div className={'flex items-center gap-2 bg-ink text-paper ' + (small ? 'h-11 rounded-t-xl px-2.5' : 'h-12 rounded-t-2xl px-3')}>
      <Tip bare text={`${info.channel} on YouTube`}><a href={info.channelUrl} target="_blank" rel="noopener noreferrer" aria-label={`By ${info.channel}, on YouTube`}
        className="flex h-full min-w-0 flex-1 items-center gap-1.5 underline-offset-2 hover:underline">
        <YouTubeMark small={small} />
        {/* eslint-disable-next-line @next/next/no-img-element -- the channel's own picture, from YouTube's server */}
        {info.avatar && <img src={info.avatar} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} className={'shrink-0 rounded-full bg-white/15 object-cover ' + (small ? 'size-6' : 'size-8')} />}
        <span className="grid min-w-0 leading-tight">
          <span className={'truncate font-extrabold ' + (small ? 'text-[13px]' : 'text-base')}>{info.channel}</span>
          {!preview && subscribers && <span className="truncate text-[11px] opacity-80">{subscribers}</span>}
        </span>
      </a></Tip>
      {!preview && (
        <a data-capture-hide href={subscribeUrl(info.channelId)} target="_blank" rel="noopener noreferrer" aria-label={`Subscribe to ${info.channel} on YouTube`}
          className={'btn-primary tap shrink-0 rounded-full font-bold ' + (small ? 'px-3 py-1 text-[13px]' : 'px-4 py-1.5 text-sm')}>Subscribe</a>
      )}
    </div>
  );
}

/** YouTube's play mark, so it's clear the name is a YouTube channel. */
function YouTubeMark({ small }: { small: boolean }) {
  return (
    <svg viewBox="0 0 20 14" aria-label="YouTube" role="img" className={'shrink-0 ' + (small ? 'h-2.5 w-3.5' : 'h-3 w-[17px]')}>
      <rect width="20" height="14" rx="4" fill="#FF0033" />
      <path d="M8 4l5.2 3L8 10z" fill="#fff" />
    </svg>
  );
}

/** "5.2K views · Nov 3, 2026", then "from 0:43 · Helped 23 players": quieter than the credit. */
function Meta({ v, className = '' }: { v: LiveVideo; className?: string }) {
  const about = aboutText(v.info);
  return (
    <div className={'text-muted ' + className}>
      {about && <p>{about}</p>}
      <p>{[v.start > 0 ? `from ${formatTime(v.start)}` : '', tallyText(v)].filter(Boolean).join(' · ')}</p>
    </div>
  );
}

const aboutText = (i: VideoDetails) => [
  countText(i.views, 'view'),
  i.publishedAt && new Date(i.publishedAt).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }),
].filter(Boolean).join(' · ');

/** A video as a big card: the player, the credit, the votes. */
function VideoCard({ v, me, data, canRemove, onClose }: Shared & { v: LiveVideo; onClose?: () => void }) {
  const dock = useDock();
  const inPlace = dock.now?.id === v.id && dock.host && dock.mode === 'inline';
  const { title } = v.info;
  const own = Boolean(me && v.addedBy === me.id);

  return (
    <div className="grid gap-2">
      <div>
        <CreatorBar info={v.info} />
        <Player v={v} title={title} seconds={v.info.seconds} underBar onPlay={() => data.countPlay(v.id)} />
      </div>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-bold leading-snug">{title}</p>
            <Meta v={v} className="mt-0.5 text-sm" />
          </div>
          {inPlace && (
            // Keeps playing in a corner while you scroll on, or open another Page.
            <Tip bare text="Keep it playing in the corner while you scroll"><button type="button" onClick={() => setMode('pinned')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-card-2 px-3 py-1.5 text-sm font-bold hover:bg-line">
              <PictureInPicture2 size={15} aria-hidden="true" /> Pop out
            </button></Tip>
          )}
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close the video" className="grid size-8 shrink-0 place-items-center rounded-full bg-card-2 hover:bg-line"><X size={16} aria-hidden="true" /></button>
          )}
        </div>
      <Manage v={v} me={me} data={data} canRemove={canRemove} lead={(say) => (
        <>
          {own ? <span className="px-1 text-xs font-bold text-muted">You added this</span> : (
            <>
              <Vote on={v.mine === 1} signedIn={Boolean(me)} label="This helped" icon={<ThumbsUp size={14} aria-hidden="true" />}
                onClick={async () => say((await data.vote(v.id, 1)) ?? '')} />
              <Vote on={v.mine === -1} signedIn={Boolean(me)} label="Didn’t help" icon={<ThumbsDown size={14} aria-hidden="true" />}
                onClick={async () => say((await data.vote(v.id, -1)) ?? '')} />
            </>
          )}
          <a data-capture-hide href={watchUrl(v.youtubeId, v.start)} target="_blank" rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold text-muted hover:text-ink">
            Watch on YouTube <ExternalLink size={13} aria-hidden="true" />
          </a>
        </>
      )} />
    </div>
  );
}

/** Reporting and taking a video down, on its card and behind "⋯" on its row: a report for
 *  anyone else's, the bin for moderators, Delete for whoever added it in its first hour, then
 *  Request removal. `lead` goes first in the same row (the votes on a card). */
function Manage({ v, me, data, canRemove, lead }: Shared & { v: LiveVideo; lead?: (say: (note: string) => void) => React.ReactNode }) {
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState('');
  const own = Boolean(me && v.addedBy === me.id);
  const minutesLeft = useMinutesLeft(own ? v.createdAt : null);
  // On its own (behind a row's "⋯") the buttons say what they do; on a card they're icons.
  const labelled = !lead;
  const iconBtn = labelled
    ? 'inline-flex items-center gap-1 rounded-full bg-card-2 px-2.5 py-1 text-xs font-bold hover:bg-line'
    : 'grid size-8 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink';
  return (
    <>
      <div className={'flex flex-wrap items-center gap-1.5 text-sm' + (labelled ? ' justify-end' : '')}>
        {lead?.(setNote)}
        {me && !own && (data.reported.has(v.id)
          ? <span className="px-1 text-xs font-bold text-muted">Reported</span>
          : (
            <button type="button" onClick={() => setReporting(!reporting)} aria-label="Report this video" aria-expanded={reporting}
              className={iconBtn}><Flag size={14} aria-hidden="true" />{labelled && ' Report'}</button>
          ))}
        {canRemove(v) ? (
          // Moderators: any video, any time.
          <Tip bare text="Take it down"><button type="button" aria-label="Take this video down"
            onClick={async () => { if (window.confirm('Take this video down? It leaves this entry for everyone.')) setNote((await data.remove(v.id)) ?? ''); }}
            className={iconBtn}><Trash2 size={14} aria-hidden="true" />{labelled && ' Take it down'}</button></Tip>
        ) : own && minutesLeft > 0 ? (
          // Whoever added it: their own call for the first hour.
          <button type="button"
            onClick={async () => { if (window.confirm(`Delete this video? You can delete it yourself for ${minutesLeft} more ${minutesLeft === 1 ? 'minute' : 'minutes'}.`)) setNote((await data.remove(v.id)) ?? ''); }}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-muted hover:bg-card-2 hover:text-ink">
            <Trash2 size={13} aria-hidden="true" /> Delete · {minutesLeft} min left
          </button>
        ) : own && (data.reported.has(v.id) ? (
          <span className="px-1 text-xs font-bold text-muted">Removal requested</span>
        ) : (
          // After the hour, others may rely on it: a moderator decides.
          <button type="button"
            onClick={async () => {
              if (!window.confirm('Ask the moderators to take this video down?')) return;
              setNote((await data.report(v.id, 'other', REMOVAL_NOTE)) ?? 'Sent. A moderator will take a look.');
            }}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-muted hover:bg-card-2 hover:text-ink">
            <Flag size={13} aria-hidden="true" /> Request removal
          </button>
        ))}
      </div>
      {reporting && (
        <div className="flex flex-wrap gap-1.5 text-xs">
          <span className="w-full font-bold text-muted">What’s wrong with it?</span>
          {REASONS.map((r) => (
            <button key={r.key} type="button" className="rounded-full bg-card-2 px-2.5 py-1 font-bold ring-1 ring-line hover:ring-ink"
              onClick={async () => { const err = await data.report(v.id, r.key); setReporting(false); setNote(err ?? 'Thanks. A moderator will take a look.'); }}>
              {r.label}
            </button>
          ))}
        </div>
      )}
      {note && <p role="status" className="text-xs font-bold text-muted">{note}</p>}
    </>
  );
}

/** Minutes left to delete your own video, counted down while the card is open (0 for others). */
function useMinutesLeft(createdAt: string | null): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!createdAt) return;
    const tick = () => setLeft(deleteMinutesLeft(createdAt, Date.now()));
    tick();
    const timer = setInterval(tick, 15000);
    return () => clearInterval(timer);
  }, [createdAt]);
  return createdAt ? left : 0;
}

function Vote({ on, signedIn, label, icon, onClick }: { on: boolean; signedIn: boolean; label: string; icon: React.ReactNode; onClick: () => void }) {
  const cls = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold ' + (on ? 'bg-signal text-ink' : 'btn-quiet');
  if (!signedIn) {
    return <span data-capture-hide className="contents"><SignInLink className={cls} what="vote on videos">{icon} {label}</SignInLink></span>;
  }
  return <button data-capture-hide type="button" aria-pressed={on} onClick={onClick} className={cls}>{icon} {label}</button>;
}

/** "Sign in" that comes back to this exact spot (the open entry is in the address). */
function SignInLink({ className, what, children }: { className: string; what: string; children: React.ReactNode }) {
  const router = useRouter();
  const go = (e: React.MouseEvent) => {
    // Read where we are at the tap, so the open entry (?e=…) comes back after signing in.
    e.preventDefault();
    router.push(`/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}&for=${encodeURIComponent(what)}`);
  };
  return <Link href="/signin" onClick={go} className={className}>{children}</Link>;
}

/** A video as a small row: a thumbnail, the title and who made it. Tapping plays it. */
function VideoRow({ v, votes = false, onPlayed, ...shared }: Shared & { v: LiveVideo; votes?: boolean; onPlayed?: () => void }) {
  const [managing, setManaging] = useState(false);
  const [note, setNote] = useState('');
  const { title } = v.info;
  const own = Boolean(shared.me && v.addedBy === shared.me.id);
  const onPlay = () => {
    shared.data.countPlay(v.id);
    play({ id: v.id, youtubeId: v.youtubeId, start: v.start, title });
    onPlayed?.();
  };
  // Signed in, there's always something to do: report someone else's, or take down your own.
  const canManage = Boolean(shared.me);
  return (
    <div className="grid gap-1.5">
      <div>
      <CreatorBar info={v.info} small />
      <div className="grid gap-2 rounded-b-xl p-2 ring-1 ring-inset ring-line">
      <div className="flex items-center gap-3">
      <button type="button" onClick={onPlay} aria-label={`Play ${title}`}
        className="group relative aspect-video w-[120px] shrink-0 overflow-hidden rounded-xl bg-ink">
        {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, shown as YouTube serves it */}
        <img src={thumbUrl(v.youtubeId)} alt="" className="size-full object-cover" loading="lazy" />
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-8 place-items-center rounded-full bg-signal text-ink transition group-hover:scale-105">
            <Play size={14} fill="currentColor" aria-hidden="true" className="translate-x-px" />
          </span>
        </span>
        <Length seconds={v.info.seconds} small />
      </button>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onPlay} className="line-clamp-2 text-left text-sm font-bold leading-snug hover:underline">{title}</button>
        <Meta v={v} className="mt-0.5 text-xs" />
      </div>
      {canManage && (
        <Tip bare text="Report or remove"><button type="button" onClick={() => setManaging(!managing)} aria-label="Report or remove this video" aria-expanded={managing} className={'grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink ' + (managing ? 'bg-card-2 text-ink' : '')}>
          <MoreHorizontal size={16} aria-hidden="true" />
        </button></Tip>
      )}
      </div>
      </div>
    </div>
    {votes && (
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        {own ? <span className="px-1 text-xs font-bold text-muted">You added this</span> : (
          <>
            <Vote on={v.mine === 1} signedIn={Boolean(shared.me)} label="This helped" icon={<ThumbsUp size={14} aria-hidden="true" />}
              onClick={async () => setNote((await shared.data.vote(v.id, 1)) ?? '')} />
            <Vote on={v.mine === -1} signedIn={Boolean(shared.me)} label="Didn’t help" icon={<ThumbsDown size={14} aria-hidden="true" />}
              onClick={async () => setNote((await shared.data.vote(v.id, -1)) ?? '')} />
          </>
        )}
        {note && <p role="status" className="w-full text-xs font-bold text-muted">{note}</p>}
      </div>
    )}
    {managing && <Manage v={v} {...shared} />}
    </div>
  );
}

/** Add a video: paste a link and the card fills itself (/api/videos/lookup), pick the moment. */
function AddVideo({ name, signedIn, already, onAdd, onClose, top }: {
  name: string; signedIn: boolean; already: string[];
  onAdd: (youtubeId: string, start: number, better?: boolean) => Promise<string | null>; onClose: () => void;
  /** The spot's top video, when it already has 3 or more: adding first asks whether yours is better. */
  top?: LiveVideo;
}) {
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState('');
  const [link, setLink] = useState<VideoLink | null>(null);
  const [said, setSaid] = useState<LookedUp | undefined>(undefined);
  const info = said && 'ok' in said ? said : null;
  const [startText, setStartText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const asked = useRef(0);
  const read = (value: string) => {
    setAsking(false);
    setText(value);
    setError('');
    const l = parseVideoLink(value);
    setLink(l);
    setSaid(undefined);
    setStartText(l && l.start > 0 ? formatTime(l.start) : '');
    const turn = ++asked.current;
    // Only the last paste's answer counts.
    if (l) lookUp(l.id).then((s) => { if (turn === asked.current) setSaid(s); });
  };

  const start = startText.trim() ? parseTime(startText) : 0;
  const isAlready = Boolean(link && already.includes(link.id));
  const ready = Boolean(link && info && info.ok && start !== null && !isAlready);

  const submit = async (better = false) => {
    if (!link || !ready || start === null) return;
    setBusy(true);
    const err = await onAdd(link.id, start, better);
    setBusy(false);
    if (err) setError(err); else onClose();
  };

  return (
    <Overlay onClose={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Add a video" onClick={(e) => e.stopPropagation()}
        className="rise flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-[2rem] bg-card shadow-soft sm:rounded-[2rem]">
        <div className="flex items-center gap-3 px-5 pb-2 pt-5">
          <h2 className="min-w-0 flex-1 font-display text-2xl leading-tight">Add a video</h2>
          <button onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full bg-card-2" aria-label="Close"><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="grid min-h-0 gap-3 overflow-y-auto px-5 pb-5">
          <p className="text-sm text-muted">A YouTube video that helps with <span className="font-bold text-ink">{name}</span>. It plays in YouTube’s own player, so the creator keeps the view.</p>
          <label className="grid gap-1">
            <span className="text-sm font-bold">YouTube link</span>
            <input autoFocus value={text} onChange={(e) => read(e.target.value)} inputMode="url" placeholder="https://youtu.be/…"
              className="rounded-xl bg-card-2 px-3 py-2.5 ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-signal" />
          </label>
          {text.trim() && !link && <p className="text-sm text-muted">That doesn’t look like a link to a YouTube video. Copy it from the Share button under the video.</p>}
          {link && said === undefined && <p role="status" className="text-sm text-muted">Asking YouTube about it…</p>}
          {link && said && 'error' in said && <p role="alert" className="text-sm font-bold text-berry">{said.error}</p>}
          {link && said && 'signIn' in said && <p className="text-sm text-muted">Sign in, and the card fills itself from the link.</p>}
          {link && info && !info.ok && (
            <p role="alert" className="text-sm font-bold text-berry">{info.reason === 'blocked' ? 'This video only plays on YouTube itself, so it can’t be added here.' : 'That video is private, deleted, or the link is wrong, so it can’t be added.'}</p>
          )}
          {asking && link && info && info.ok && top ? (
            <div className="grid gap-3">
              <p className="text-lg font-bold">Is yours better than this one?</p>
              <div className="grid grid-cols-2 gap-3">
                <Compare label="On top now" youtubeId={top.youtubeId} info={top.info} />
                <Compare label="Yours" youtubeId={link.id} info={info} />
              </div>
            </div>
          ) : link && info && info.ok && (
            <div className="grid gap-2 rounded-2xl bg-card-2 p-3">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">Is this the one?</span>
              <div>
                <CreatorBar info={info} small preview />
                <div className="flex items-center gap-3 rounded-b-xl bg-card p-2 ring-1 ring-inset ring-line">
                  {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail */}
                  <span className="relative aspect-video w-[120px] shrink-0 overflow-hidden rounded-xl bg-ink"><img src={info.thumb ?? thumbUrl(link.id)} alt="" loading="lazy" decoding="async" className="size-full object-cover" /><Length seconds={info.seconds} small /></span>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-sm font-bold leading-snug">{info.title}</p>
                    <p className="mt-0.5 text-xs text-muted">{aboutText(info)}</p>
                    <p className="text-xs text-muted">{[countText(info.likes, 'like'), countText(info.subscribers, 'subscriber')].filter(Boolean).join(' · ')}</p>
                  </div>
                </div>
              </div>
              {isAlready && <p className="text-sm font-bold">It’s already on {name}.</p>}
            </div>
          )}
          {link && info && info.ok && !isAlready && !asking && (
            <label className="grid gap-1">
              <span className="text-sm font-bold">Start at <span className="font-normal text-muted">(optional)</span></span>
              <input value={startText} onChange={(e) => setStartText(e.target.value)} placeholder="0:00" inputMode="numeric"
                className="w-28 rounded-xl bg-card-2 px-3 py-2 ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-signal" />
              <span className="text-xs text-muted">{start === null ? 'Write it like 4:32.' : 'Skip to the part that helps, like 4:32.'}</span>
            </label>
          )}
          {error && <p role="alert" className="text-sm font-bold text-berry">{error}</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {signedIn && asking ? (
              <>
                <button type="button" onClick={onClose} className="mr-auto rounded-full px-3 py-2 font-bold text-muted hover:text-ink">Never mind</button>
                <button type="button" disabled={busy} onClick={() => submit(false)} className="btn-quiet rounded-full px-4 py-2 font-bold disabled:opacity-50">Add it anyway</button>
                <button type="button" disabled={busy} onClick={() => submit(true)} className="btn-primary rounded-full px-5 py-2 font-bold disabled:opacity-50">
                  {busy ? 'Adding…' : 'Yes, mine’s better'}
                </button>
              </>
            ) : signedIn ? (
              <button type="button" disabled={!ready || busy} onClick={() => (top ? setAsking(true) : submit())} className="btn-primary rounded-full px-5 py-2 font-bold disabled:opacity-50">
                {busy ? 'Adding…' : 'Add video'}
              </button>
            ) : (
              <SignInLink className="btn-primary inline-flex rounded-full px-5 py-2 font-bold" what="add a video">Sign in to add it</SignInLink>
            )}
          </div>
        </div>
      </div>
    </Overlay>
  );
}

/** One side of "Is yours better than this one?": the thumbnail, who made it and the title. */
function Compare({ label, youtubeId, info }: { label: string; youtubeId: string; info: VideoDetails }) {
  return (
    <figure className="grid min-w-0 content-start gap-1.5">
      <figcaption className="text-xs font-bold uppercase tracking-wide text-muted">{label}</figcaption>
      {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail */}
      <img src={thumbUrl(youtubeId)} alt="" loading="lazy" decoding="async" className="aspect-video w-full rounded-xl bg-ink object-cover" />
      <p className="truncate text-xs font-extrabold">{info.channel}</p>
      <p className="line-clamp-2 text-sm font-bold leading-snug">{info.title}</p>
    </figure>
  );
}
