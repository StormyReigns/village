'use client';

import { useId } from 'react';
import { BubbleArt } from '@/components/chat/BubbleArt';
import { LiveDot } from '@/components/forum/LiveDot';
import { Piece } from '@/components/Piece';
import { SoonLink } from '@/components/SoonLink';
import { Tip } from '@/components/Tip';
import { LIVE } from '@/lib/forum-live';
import { CHAT_GREEN } from '@/lib/nav-tabs';
import { toPageTop } from '@/lib/page-top';
import { ForumCount, forumName, type ForumNews } from './forum-count';

// The way to the forum on a phone (Build 89, docs/home-button.md, "The Forum bubble"): the header's green chat bubble in a
// lobe of the Home section's own outline, in the same place on every Page. Clean and Fantasy draw that outline here; Pixel
// has a parchment tile instead (`.home-lobe` and `.home-forum` in globals.css, which also turn it round for Home on the left).

// Drawn for Home on the right, in px from the screen's right edge (x = 390) and the bar's top line (y = 0). The head is 20
// round about (297, 1), the edge runs 13 px off the stick, and eases back into the top line over 40 px. Under the bar's own
// 76 px it goes on down, for a phone that keeps its foot clear for the home swipe.
const TOP = 'C299 38.3 295.7 23.3 287 18.3 A20 20 0 1 1 309.9 -14.3 C318 -6 322 0 340 0 H390';
const EDGE = `M331 160 V98 C331 88 327.5 80.7 320.6 76 A46 46 0 0 1 302.1 49.9 ${TOP}`;

/** Which way the bubble's tail points: to `home`'s stick, or `left` as in the header. The header's own isn't touched. */
const TAIL: 'home' | 'left' = 'home';

export function ForumLobe({ href, news, on, onTap }: { href: string; news: ForumNews; /** You're on the forum. */ on: boolean; onTap: () => void }) {
  const fill = useId();
  return (
    <>
      <svg className="home-lobe" viewBox="270 -34 120 194" width="120" height="194" aria-hidden="true">
        <defs><linearGradient id={fill} gradientUnits="userSpaceOnUse" x1="0" y1="-19" x2="0" y2="76"><stop offset="0" /><stop offset="1" /></linearGradient></defs>
        <path className="home-lobe-fill" d={`${EDGE} V160 Z`} fill={`url(#${fill})`} />
        <path className="home-lobe-glow" d={EDGE} />
        <path className="home-lobe-edge" d={EDGE} />
      </svg>
      <Tip text="Forum" bare>
        <SoonLink href={href} data-forum-tab aria-label={forumName(news) ?? 'Forum'} aria-current={on ? 'page' : undefined} data-on={on || undefined} data-tail={TAIL} className="home-forum"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            // On the forum already: its top, as with a tab.
            if (window.location.pathname + window.location.search === href) { e.preventDefault(); toPageTop(); return; }
            onTap();
          }}>
          <span className="home-forum-tile">
            {on ? <Piece size={31} color={CHAT_GREEN}><span className="forum-bubble" data-on><BubbleArt width={17} /></span></Piece>
              : <span className="forum-bubble"><BubbleArt width={29} /></span>}
            {news.news && <LiveDot at={news.news} ms={LIVE.tabMs} />}
            <ForumCount forum={news} />
          </span>
        </SoonLink>
      </Tip>
    </>
  );
}
