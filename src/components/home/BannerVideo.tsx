import { Play } from 'lucide-react';
import { Player } from '@/components/videos/Videos';
import { HIGHLIGHTS_VIDEO_ID } from '@/lib/banner';
import type { Peek } from '@/lib/home';
import { PeekPiece } from './Square';

// The banner's video card (Build 19, docs/home.md): the site's highlights video, "What Village does", through the
// same tap-to-load player as entries' videos (nothing from YouTube loads until it's tapped). Until the video exists
// (HIGHLIGHTS_VIDEO_ID in src/lib/banner.ts), a framed still of real Blocks: a few real pieces on their Page's color,
// and "coming soon". Never an empty or broken box.

export function BannerVideo({ still, color }: {
  /** Real entries, as pieces, for the still. */
  still: Peek[];
  /** The tint behind them: their Page's color. */
  color?: string;
}) {
  const title = 'What Village does';
  if (HIGHLIGHTS_VIDEO_ID) {
    return (
      <figure className="w-full">
        <Player v={{ id: 'village-highlights', youtubeId: HIGHLIGHTS_VIDEO_ID, start: 0 }} title={title} />
        <figcaption className="mt-1 truncate text-xs font-bold text-muted">{title}</figcaption>
      </figure>
    );
  }
  return (
    <figure data-video-placeholder className="w-full">
      <div className="relative aspect-video overflow-hidden rounded-2xl ring-1 ring-line"
        style={{ background: `color-mix(in srgb, ${color ?? 'var(--sky)'} 14%, var(--card))` }}>
        {/* A still from real Blocks: a white panel with a few real pieces, like a Block in the app. */}
        <div aria-hidden="true" className="absolute inset-x-3 top-3 rounded-xl bg-card p-2 shadow-[var(--shadow)] ring-1 ring-line">
          <span className="mb-1.5 block h-1.5 w-12 rounded-full" style={{ background: color ?? 'var(--sky)' }} />
          <span className="flex justify-between gap-2">
            {still.slice(0, 4).map((p) => <PeekPiece key={p.key} look={p} size={30} />)}
          </span>
        </div>
        {/* A player's bar: the brand ink and white in every skin, like the ghost bar. */}
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-[#15171c]/85 px-3 py-1.5 text-white">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white/20" aria-hidden="true"><Play size={12} fill="currentColor" className="translate-x-px" /></span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-xs font-bold">{title}</span>
            <span className="block text-[11px] text-white/75">Coming soon</span>
          </span>
        </span>
      </div>
    </figure>
  );
}
