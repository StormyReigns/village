'use client';

import { useEffect, useRef, useState } from 'react';
import { embedUrl } from '@/lib/videos';
import type { Playing } from './dock';

// YouTube's player, kept while the video changes (docs/blocks/videos.md, "Switching"). Opening a new player for each video takes
// about a second on a phone, and on an iPhone it may lose the tap's leave to play with sound. So the one that's open is told to
// play the next video, in the messages YouTube's own player script uses, without loading that script. If it doesn't answer, the
// next video gets a new player, as before.

const YOUTUBE = 'https://www.youtube-nocookie.com';
/** How long an open player has to say it's on the next video. */
const ANSWER_MS = 2500;

export function YouTubeFrame({ now }: { now: Playing }) {
  const box = useRef<HTMLIFrameElement>(null);
  // The video this player was opened on; a new one here opens a new player.
  const [opened, setOpened] = useState(now);
  const on = useRef(now.youtubeId), spot = useRef(now.id), listens = useRef(false), heard = useRef<string | null>(null);

  useEffect(() => {
    listens.current = false;
    heard.current = null;
    on.current = opened.youtubeId;
    const say = (m: object) => box.current?.contentWindow?.postMessage(JSON.stringify({ ...m, id: 1, channel: 'widget' }), YOUTUBE);
    const hear = (e: MessageEvent) => {
      if (e.origin !== YOUTUBE || e.source !== box.current?.contentWindow || typeof e.data !== 'string') return;
      try {
        const m = JSON.parse(e.data) as { event?: string; info?: { videoData?: { video_id?: string } } | null };
        if (m.event === 'onReady' || m.event === 'initialDelivery') listens.current = true;
        heard.current = m.info?.videoData?.video_id ?? heard.current;
      } catch { /* not one of the player's */ }
    };
    window.addEventListener('message', hear);
    // It only talks to a page that says it's listening, and only once it has loaded.
    let tries = 0;
    const hello = setInterval(() => { if (listens.current || ++tries > 60) clearInterval(hello); else say({ event: 'listening' }); }, 250);
    return () => { window.removeEventListener('message', hear); clearInterval(hello); };
  }, [opened]);

  useEffect(() => {
    // The same video from another spot (a walkthrough's step, say) starts where that one does.
    if (now.youtubeId === on.current && now.id === spot.current) return;
    on.current = now.youtubeId;
    spot.current = now.id;
    // A player that isn't up yet can't be told: open one on this video.
    if (!listens.current) { setOpened(now); return; }
    box.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'loadVideoById', args: [now.youtubeId, now.start], id: 1, channel: 'widget' }), YOUTUBE);
    const late = setTimeout(() => { if (heard.current !== now.youtubeId) setOpened(now); }, ANSWER_MS);
    return () => clearTimeout(late);
  }, [now]);

  return (
    <iframe key={`${opened.youtubeId} ${opened.id}`} ref={box} src={embedUrl(opened.youtubeId, opened.start, window.location.origin)} data-video={now.youtubeId} title={now.title} className="absolute inset-0 size-full"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
  );
}
