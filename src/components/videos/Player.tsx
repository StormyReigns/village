'use client';

import { useCallback } from 'react';
import { PictureInPicture2, Play } from 'lucide-react';
import { Tip } from '@/components/Tip';
import { countText, embedUrl, formatTime, subscribeUrl, thumbUrl, type VideoDetails } from '@/lib/videos';
import { addSlot, play, removeSlot, setMode, useDock } from './dock';

// One video's spot and who made it, apart from the rest of an entry's videos (Videos.tsx): a post's video is only this, and the front
// page shows posts. Nothing of YouTube's player is here or loaded until the picture is tapped.

/** The thumbnail with a play button. Once tapped, the site's one player (VideoDock) sits over
 *  this spot; while it's in the corner, the spot says so and can bring it back. */
export function Player({ v, title, thumb = null, seconds = null, underBar = false, onPlay }: { v: { id: string; youtubeId: string; start: number }; title: string; /** The saved thumbnail's address. */ thumb?: string | null; seconds?: number | null; underBar?: boolean; onPlay?: () => void }) {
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

/** How long it is, in the thumbnail's corner, where YouTube puts it. */
export function Length({ seconds, small = false }: { seconds: number | null; small?: boolean }) {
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
