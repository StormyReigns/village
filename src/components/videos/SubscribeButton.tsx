'use client';

import { useEffect, useRef } from 'react';

// YouTube's own Subscribe button (docs/blocks/videos.md, "The Subscribe button"). It's drawn by Google's script, the only
// thing of Google's on a card before a tap, so it's fetched only when a card is about to come on screen. Where it can't
// load (an ad blocker, no connection) its spot stays empty: the creator's name above still leads to their channel.

declare global {
  interface Window { gapi?: { load?: (what: string, then: () => void) => void; ytsubscribe?: { render: (el: HTMLElement, how: Record<string, string>) => void } } }
}

let script: Promise<void> | null = null;
function load(): Promise<void> {
  return script ??= new Promise<void>((done, failed) => {
    const s = document.createElement('script');
    s.src = 'https://apis.google.com/js/platform.js';
    s.async = true;
    s.onload = () => {
      if (window.gapi?.ytsubscribe) done();
      else if (window.gapi?.load) window.gapi.load('ytsubscribe', done);
      else failed(new Error('no button'));
    };
    // Tried again by the next card.
    s.onerror = () => { script = null; s.remove(); failed(new Error('no script')); };
    document.head.appendChild(s);
  });
}

export function SubscribeButton({ channelId, channel }: { channelId: string; channel: string }) {
  const spot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = spot.current;
    if (!el) return;
    let here = true;
    const near = new IntersectionObserver((seen) => {
      if (!seen.some((s) => s.isIntersecting)) return;
      near.disconnect();
      load().then(() => {
        if (!here || !window.gapi?.ytsubscribe) return;
        // YouTube swaps what it's given for its button, so it gets an element React doesn't know.
        const mine = document.createElement('div');
        el.replaceChildren(mine);
        window.gapi.ytsubscribe.render(mine, { channelid: channelId, layout: 'default', count: 'default' });
      }).catch(() => {});
    }, { rootMargin: '200px' });
    near.observe(el);
    return () => { here = false; near.disconnect(); el.replaceChildren(); };
  }, [channelId]);
  // Its height is held (24px, YouTube's), so nothing moves when it arrives.
  return <div ref={spot} role="group" aria-label={`Subscribe to ${channel} on YouTube`} className="h-6 min-w-[120px]" />;
}
