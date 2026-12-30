'use client';

import { CreatorBar, Player } from '@/components/videos/Videos';
import type { PostVideo as Video } from '@/lib/post-media';
import { watchUrl } from '@/lib/videos';
import { VideoPlace } from './PostFlow';
import { useVideoDetails } from './video-details';

/**
 * A video placed in a post (Build 65): who made it, with Subscribe, and the site's one player over its picture, so a
 * second video anywhere stops the first (docs/blocks/videos.md). What YouTube says about it was saved when its link was
 * pasted, so showing it asks YouTube nothing. One that has gone private or been deleted since says so, in a line.
 */
export default function PostVideo({ video, spot }: { video: Video; /** Which place in which message: the same video twice plays as two. */ spot: string }) {
  const info = useVideoDetails(video.id);
  if (info === undefined) return <VideoPlace />;
  if (!info) {
    return (
      <p data-post-video="gone" className="w-fit rounded-xl bg-card-2 px-3 py-2 text-xs text-muted">
        This video can’t be played here any more. <a href={watchUrl(video.id, video.start)} target="_blank" rel="noopener noreferrer nofollow ugc" className="font-bold underline underline-offset-2">Try it on YouTube</a>
      </p>
    );
  }
  return (
    <div data-post-video={video.id} className="post-video">
      <CreatorBar info={info} small />
      <Player v={{ id: `post:${spot}`, youtubeId: video.id, start: video.start }} title={info.title} thumb={info.thumb} seconds={info.seconds} underBar />
      <p className="flex h-7 items-center truncate text-sm font-bold"><span className="truncate">{info.title}</span></p>
    </div>
  );
}
