import { ExternalLink, Play } from 'lucide-react';

/** A YouTube video under a message: its picture, a play mark, and where it starts. */
export function VideoCard({ url, id, start }: { url: string; id: string; start?: number }) {
  const at = start ? `${Math.floor(start / 60)}:${String(start % 60).padStart(2, '0')}` : null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow ugc"
      className="mt-2 block w-full max-w-72 overflow-hidden rounded-xl bg-card text-left ring-1 ring-line hover:ring-ink">
      <span className="relative block aspect-video bg-ink">
        {/* eslint-disable-next-line @next/next/no-img-element -- a thumbnail from YouTube's own servers */}
        <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" className="size-full object-cover" />
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-11 place-items-center rounded-full bg-ink/80 text-paper"><Play size={20} className="ml-0.5" aria-hidden="true" /></span>
        </span>
      </span>
      <span className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold">
        YouTube{at && <span className="font-normal text-muted">· starts at {at}</span>}
        <ExternalLink size={12} className="ml-auto text-muted" aria-hidden="true" />
      </span>
    </a>
  );
}
