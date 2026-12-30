'use client';

import { useCapturing } from '@/components/capture/capturing';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Flag, MoreHorizontal, PictureInPicture2, Pin, PinOff, Play, Plus, ThumbsUp, Trash2, X } from 'lucide-react';
import { canModerate, useVillager } from '@/components/useVillager';
import { BETTER_CHECK_AT, REMOVAL_NOTE, deleteMinutesLeft, embedUrl, formatTime, parseTime, countText, parseVideoLink, smallThumb, subscribeUrl, thumbUrl, watchUrl, type LookedUp, type VideoDetails, type VideoLink } from '@/lib/videos';
import { lookUp, useVideos, type LiveVideo } from './useVideos';
import { addSlot, play, removeSlot, setMode, stop, useDock } from './dock';
import { wordColor } from '@/lib/skins';
import { Tip } from '@/components/Tip';
import { Overlay } from '@/components/Overlay';
import { SignInSheet } from '@/components/SignInPrompt';
import { ScrollRow } from '@/components/ScrollRow';
import type { RelatedAsk } from '@/lib/related-videos';

// Videos on an entry (docs/blocks/videos.md). They play in YouTube's own privacy-enhanced
// player, only after a tap, and every one says who made it, as YouTube says (saved, so nothing here asks YouTube).
//   several videos   one big player, a row of thumbnails right under it, then what's playing: who, what, the likes
//   one, big         an open guide: the player alone
//   one, small       a character's or item's card, or the entry panel: a small row; tapping it plays it full width in place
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

export function Videos({ cardId, size, name, label, color, className = '', addTo, related, waiting, inSteps, onSteps }: {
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
  /** On a guide: the entries and Blocks it links to, whose videos follow its own. Null when it links to none. */
  related?: RelatedAsk | null;
  /** A guide being written, before it's an entry: its own videos, as they'll look. */
  waiting?: { id: string; start: number }[];
  /** A walkthrough: the YouTube ids in its steps, which play there and not in this list. */
  inSteps?: string[];
  /** Hands those to the steps once they're read (StepVideo). */
  onSteps?: (v: StepShared) => void;
}) {
  const me = useVillager();
  const data = useVideos(cardId, me?.id, related, waiting, size === 'big');
  const dock = useDock();
  // A picture of it (Copy as image) shows every video.
  const capturing = useCapturing();
  const [adding, setAdding] = useState(false);
  // The one picked here last: it stays up front after it's closed.
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { onSteps?.({ me, data }); }, [onSteps, me, data]);
  if ((!cardId && !waiting?.length) || data.state === 'missing' || data.state === 'offline') return null;
  const videos = inSteps?.length ? data.videos.filter((v) => !inSteps.includes(v.youtubeId)) : data.videos, heading = label ?? (size === 'big' ? 'Videos related to this guide' : 'Videos');
  // While loading, a card holds the place of "Add a video", so one without videos (most) never moves. A guide shows its part only
  // once it has a video, so nothing stands there until then.
  if (data.state === 'loading') return addTo !== undefined || !cardId ? null : (
    <div aria-hidden="true" data-capture-hide data-videos-loading className={'grid gap-2 ' + className}>
      <p className="text-xs font-bold uppercase tracking-wide text-muted" style={color ? { color: wordColor(color) } : undefined}>{heading}</p>
      <div className="flex"><span className="shimmer inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold text-transparent"><Plus size={14} /> Add a video</span></div>
    </div>
  );

  // The videos on this entry itself; the others come from what a guide links to.
  const here = data.videos.filter((v) => v.from === undefined);
  const adder = adding && (
    <AddVideo name={name} signedIn={Boolean(me)} already={here.map((v) => v.youtubeId)} onAdd={data.add} onClose={() => setAdding(false)}
      top={here.length >= BETTER_CHECK_AT ? here[0] : undefined} />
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

  // All of them play in a walkthrough's steps, and there's nowhere to add another (a preview).
  if (inSteps?.length && !videos.length) return null;

  // Moderators take any video down; whoever added it gets their first hour (VideoCard).
  const canRemove = (v: LiveVideo) => canModerate(me, v.gameId);
  const several = videos.length > 1;
  // A guide's order is set in its editor, so only other entries have a pin.
  const shared = { me, data, canRemove, canPin: (v: LiveVideo) => size === 'small' && canRemove(v) && (several || v.pinned !== null) };

  // Up front: the one playing here, else the one picked last, else the best.
  const playingHere = videos.find((v) => dock.now?.id === v.id);
  const front = playingHere ?? videos.find((v) => v.id === picked) ?? videos[0];
  const choose = (v: LiveVideo) => {
    if (v === playingHere) { setMode('inline'); return; }
    setPicked(v.id);
    data.countPlay(v.id);
    play({ id: v.id, youtubeId: v.youtubeId, start: v.start, title: v.info.title });
  };

  return (
    // With no videos yet it only offers "Add a video": a picture of the card (Copy as image) leaves it out.
    <section aria-label={heading} data-capture-hide={videos.length ? undefined : true} className={'grid gap-2 ' + className}>
      <h3 className="text-xs font-bold uppercase tracking-wide text-muted" style={color ? { color: wordColor(color) } : undefined}>{heading}</h3>
      {front && (several || size === 'big' || playingHere
        ? <VideoCard v={front} {...shared} onClose={size === 'small' && playingHere ? stop : undefined}
            row={several && !capturing ? <Thumbs videos={videos} front={front} playing={Boolean(playingHere)} onPick={choose} /> : undefined} />
        : <VideoRow v={front} {...shared} />)}
      {capturing && several && (
        <ul className="grid gap-2">{videos.filter((v) => v !== front).map((v) => <li key={v.id}><VideoRow v={v} {...shared} /></li>)}</ul>
      )}
      {cardId && <div data-capture-hide className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setAdding(true)}
          className={'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ' + (videos.length ? 'text-muted hover:text-ink' : 'btn-quiet')}>
          <Plus size={14} aria-hidden="true" /> Add a video
        </button>
      </div>}
      {adder}
    </section>
  );
}

/** All of a spot's videos, best first, to swipe through: a tap plays that one in the big player above. Every box has one
 *  height whatever its title, so nothing below moves. */
function Thumbs({ videos, front, playing, onPick }: { videos: LiveVideo[]; front: LiveVideo; playing: boolean; onPick: (v: LiveVideo) => void }) {
  return (
    <ScrollRow as="ol" label="Videos, best first" className="mt-1.5 flex gap-2.5 px-0.5 py-1">
      {videos.map((v) => {
        const on = v === front;
        return (
          <li key={v.id} className="w-36 shrink-0">
            <button type="button" onClick={() => onPick(v)} aria-label={`Play ${v.info.title}`} aria-current={on || undefined} className="group grid w-full gap-1 text-left">
              <span className={'relative block aspect-video overflow-hidden rounded-xl bg-ink ' + (on ? 'outline-3 outline-signal' : 'ring-1 ring-line group-hover:ring-ink')}>
                {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, shown as YouTube serves it */}
                <img src={smallThumb(v.info.thumb, v.youtubeId)} alt="" loading="lazy" decoding="async" draggable={false} className="size-full object-cover" />
                {on && playing && <span className="absolute left-1 top-1 rounded bg-signal px-1 text-[11px] font-bold text-ink">Playing</span>}
                <Length seconds={v.info.seconds} small />
              </span>
              <span className="block h-12 text-xs leading-4">
                <span className="line-clamp-2 font-bold">{v.info.title}</span>
                <span className="block truncate text-muted">{v.info.channel}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ScrollRow>
  );
}

type Shared = { me: ReturnType<typeof useVillager>; data: ReturnType<typeof useVideos>; canRemove: (v: LiveVideo) => boolean; canPin: (v: LiveVideo) => boolean };

/** The thumbnail with a play button. Once tapped, the site's one player (VideoDock) sits over
 *  this spot; while it's in the corner, the spot says so and can bring it back. */
export function Player({ v, title, thumb = null, seconds = null, underBar = false, onPlay }: { v: Pick<LiveVideo, 'id' | 'youtubeId' | 'start'>; title: string; /** The saved thumbnail's address. */ thumb?: string | null; seconds?: number | null; underBar?: boolean; onPlay?: () => void }) {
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
              <img src={thumb ?? thumbUrl(v.youtubeId)} alt="" loading="lazy" decoding="async" className="size-full object-cover opacity-30" />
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
          <img src={thumb ?? thumbUrl(v.youtubeId)} alt="" className="size-full object-cover" loading="lazy" />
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

/** What a walkthrough's steps get from the guide's videos: who's looking, and the videos themselves. */
export interface StepShared { me: ReturnType<typeof useVillager>; data: ReturnType<typeof useVideos> }

/**
 * A video in a walkthrough's step: who made it, the player, its title, and "⋯" to report it. The same video can be in two steps
 * from two moments, so each spot plays as its own (`spot`). Its place is held while it loads, so a jump past it lands right.
 * `known`: what YouTube says, for a video that isn't the guide's yet (an update being read). Null: it can't be shown.
 */
export function StepVideo({ id, start, spot, shared, known }: { id: string; start: number; spot: string; shared: StepShared | null; known: VideoDetails | null | undefined }) {
  const [managing, setManaging] = useState(false);
  const v = shared?.data.videos.find((x) => x.youtubeId === id && x.from === undefined), info = v?.info ?? known;
  if (info === null) return null;
  if (!info) return <div role="status" aria-label="Loading a video" data-step-video="loading" className="grid"><span className="shimmer h-12 rounded-t-2xl" /><span className="shimmer aspect-video rounded-b-2xl" /><span className="h-9" /></div>;
  return (
    <div data-step-video={id}>
      <CreatorBar info={info} />
      <Player v={{ id: `${v?.id ?? id}~${spot}`, youtubeId: id, start }} title={info.title} thumb={info.thumb} seconds={info.seconds} underBar onPlay={v?.gameId ? () => shared!.data.countPlay(v.id) : undefined} />
      {/* Level with the step's words, clear of the line down its numbers. */}
      <div className="flex h-9 items-center gap-2 pl-11">
        <p className="min-w-0 flex-1 truncate text-sm font-bold">{info.title}</p>
        {v?.gameId && shared && <Like v={v} {...shared} />}
        {v?.gameId && shared?.me && (
          <Tip bare text="Report or remove"><button data-capture-hide type="button" onClick={() => setManaging(!managing)} aria-label="Report or remove this video" aria-expanded={managing}
            className={'tap grid size-8 shrink-0 place-items-center rounded-full text-muted hover:text-ink ' + (managing ? 'bg-card-2 text-ink' : '')}><MoreHorizontal size={16} aria-hidden="true" /></button></Tip>
        )}
      </div>
      {v && shared && <LikeNote v={v} data={shared.data} />}
      {managing && v && shared && <Manage v={v} {...shared} canRemove={(x) => canModerate(shared.me, x.gameId)} canPin={() => false} />}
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
export function CreatorBar({ info, small = false, preview = false }: { info: VideoDetails; small?: boolean; preview?: boolean }) {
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

/** "5.2K views · Nov 3, 2026", then "from 0:43 · on Lantern": quieter than the credit. */
function Meta({ v, className = '' }: { v: LiveVideo; className?: string }) {
  const about = aboutText(v.info), where = [v.start > 0 ? `from ${formatTime(v.start)}` : '', v.from && `on ${v.from}`].filter(Boolean).join(' · ');
  return (
    <div className={'text-muted ' + className}>
      {about && <p>{about}</p>}
      {where && <p>{where}</p>}
    </div>
  );
}

const aboutText = (i: VideoDetails) => [
  countText(i.views, 'view'),
  i.publishedAt && new Date(i.publishedAt).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }),
].filter(Boolean).join(' · ');

/** A video as a big card: the player, the credit, the Like. `row`: the spot's other videos, right under the player. */
function VideoCard({ v, me, data, canRemove, canPin, onClose, row }: Shared & { v: LiveVideo; onClose?: () => void; row?: React.ReactNode }) {
  const dock = useDock();
  const inPlace = dock.now?.id === v.id && dock.host && dock.mode === 'inline';
  const { title } = v.info;

  return (
    <div className="grid grid-cols-1 gap-2">
      <div>
        <CreatorBar info={v.info} />
        <Player v={v} title={title} thumb={v.info.thumb} seconds={v.info.seconds} underBar onPlay={() => data.countPlay(v.id)} />
        {row}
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
      {/* A guide still being written has no likes yet. */}
      {v.gameId && <Manage key={v.id} v={v} me={me} data={data} canRemove={canRemove} canPin={canPin} lead={(
        <>
          <Like v={v} me={me} data={data} />
          <a data-capture-hide href={watchUrl(v.youtubeId, v.start)} target="_blank" rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1 rounded-full px-0.5 py-1 font-bold text-muted hover:text-ink sm:px-2.5">
            Watch on YouTube <ExternalLink size={13} aria-hidden="true" />
          </a>
        </>
      )} />}
      <LikeNote v={v} data={data} />
    </div>
  );
}

/** Reporting and taking a video down, on its card and behind "⋯" on its row: a report for
 *  anyone else's, the bin for moderators, Delete for whoever added it in its first hour, then
 *  Request removal. `lead` goes first in the same row (the Like on a card). */
function Manage({ v, me, data, canRemove, canPin, lead }: Shared & { v: LiveVideo; lead?: React.ReactNode }) {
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
        {lead}
        {me && !own && (data.reported.has(v.id)
          ? <span className="px-1 text-xs font-bold text-muted">Reported</span>
          : (
            <button type="button" onClick={() => setReporting(!reporting)} aria-label="Report this video" aria-expanded={reporting}
              className={iconBtn}><Flag size={14} aria-hidden="true" />{labelled && ' Report'}</button>
          ))}
        {canPin(v) && (
          <Tip bare text={v.pinned !== null ? 'Pinned: it shows first here. Tap to unpin' : 'Pin it: show it first here'}><button type="button" aria-pressed={v.pinned !== null} aria-label={v.pinned !== null ? 'Unpin this video' : 'Show this video first'}
            onClick={async () => setNote((await data.pin(v.id, v.pinned === null)) ?? (v.pinned === null ? 'Pinned. It shows first here.' : 'Unpinned. The ranking decides again.'))}
            className={iconBtn}>{v.pinned !== null ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}{labelled && (v.pinned !== null ? ' Unpin' : ' Show first')}</button></Tip>
        )}
        {v.from !== undefined ? null : canRemove(v) ? (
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

/** Like, with how many do: a tap likes, another takes it back. It shows at once (useVideos). A visitor signs in over the page, and
 *  their like lands after. On a video you added, only how many like it. */
function Like({ v, me, data }: Pick<Shared, 'me' | 'data'> & { v: LiveVideo }) {
  const [asking, setAsking] = useState(false);
  if (me && v.addedBy === me.id) {
    return <span className="shrink-0 px-1 text-xs font-bold text-muted">You added this{v.likes > 0 && ` · ${countText(v.likes, 'like')}`}</span>;
  }
  const tap = () => {
    if (me) { void data.like(v.id, !v.liked); return; }
    data.likeLater(v.id);
    setAsking(true);
  };
  return (
    <>
      <button data-capture-hide type="button" onClick={tap} aria-pressed={v.liked} aria-label={v.likes > 0 ? `Like, ${v.likes}` : 'Like'}
        className={'tap inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold ' + (v.liked ? 'bg-signal text-ink' : 'btn-quiet')}>
        <ThumbsUp size={14} fill={v.liked ? 'currentColor' : 'none'} aria-hidden="true" /> Like{v.likes > 0 && <span className="tabular-nums">{v.likes}</span>}
      </button>
      {/* Until this device knows who's signed in, the tap is only kept: it lands by itself, or this asks. */}
      {asking && me === null && (
        <SignInSheet next={window.location.pathname + window.location.search} forWhat="like this video" title="Sign in to like" kept="Your like is kept, and lands once you’re in."
          onClose={() => setAsking(false)} />
      )}
    </>
  );
}

/** Why a like came undone. */
function LikeNote({ v, data }: Pick<Shared, 'data'> & { v: LiveVideo }) {
  return data.likeNote?.id === v.id ? <p role="status" className="text-xs font-bold text-muted">{data.likeNote.text}</p> : null;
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
function VideoRow({ v, ...shared }: Shared & { v: LiveVideo }) {
  const [managing, setManaging] = useState(false);
  const { title } = v.info;
  const onPlay = () => {
    shared.data.countPlay(v.id);
    play({ id: v.id, youtubeId: v.youtubeId, start: v.start, title });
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
        <img src={v.info.thumb ?? thumbUrl(v.youtubeId)} alt="" className="size-full object-cover" loading="lazy" />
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
        <div className="mt-1.5 flex"><Like v={v} {...shared} /></div>
      </div>
      {canManage && (
        <Tip bare text="Report or remove"><button type="button" onClick={() => setManaging(!managing)} aria-label="Report or remove this video" aria-expanded={managing} className={'grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink ' + (managing ? 'bg-card-2 text-ink' : '')}>
          <MoreHorizontal size={16} aria-hidden="true" />
        </button></Tip>
      )}
      </div>
      </div>
    </div>
    <LikeNote v={v} data={shared.data} />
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
      <img src={info.thumb ?? thumbUrl(youtubeId)} alt="" loading="lazy" decoding="async" className="aspect-video w-full rounded-xl bg-ink object-cover" />
      <p className="truncate text-xs font-extrabold">{info.channel}</p>
      <p className="line-clamp-2 text-sm font-bold leading-snug">{info.title}</p>
    </figure>
  );
}
