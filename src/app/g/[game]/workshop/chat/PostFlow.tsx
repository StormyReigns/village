'use client';

import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { PictureNote } from '@/components/concern/PictureNote';
import { useConcerns } from '@/components/concern/store';
import { useHistorySheet } from '@/components/useHistorySheet';
import type { MediaBlock } from '@/lib/post-media';
import { imageUrl, type Attachment, type ChatMessage } from '../useWorkshop';
import { Picture } from './Picture';

// A message with pictures and videos placed among its words (Build 65, docs/forums.md, "Media anywhere in a post"): each
// where its author put it, in the order it reads. A picture is whole, at its own shape, as wide as the words when it's
// that big; a tap opens it over the screen, where it can be pinched (the entries' own viewer). A video plays right
// there, in the site's one player. The viewer and the video card are loaded when a message needs them.

const Fullscreen = lazy(() => import('@/components/app/Pictures').then((m) => ({ default: m.Fullscreen })));
const PictureOf = lazy(() => import('@/components/app/Pictures').then((m) => ({ default: m.PictureOf.Provider })));
const PostVideo = lazy(() => import('./PostVideo'));

/** The widest a placed picture is drawn (the words' own 56rem), so the copy asked for is that size and no bigger. */
const widest = () => (typeof window !== 'undefined' && window.innerWidth < 640 ? 400 : 896);

/** A video's place while its card is on the way: exactly as big as the card (PostVideo.tsx). */
export function VideoPlace() {
  return <div role="status" aria-label="Loading a video" className="post-video grid"><span className="shimmer h-11 rounded-t-xl" /><span className="shimmer aspect-video rounded-b-2xl" /><span className="h-7" /></div>;
}

export function PostFlow({ m, blocks, words }: {
  m: ChatMessage; blocks: MediaBlock[];
  /** Draws a run of words, as the chat does. */
  words: (text: string) => ReactNode;
}) {
  // A picture deleted with its removed message (and the message restored since) says so; one under review, or taken down,
  // doesn't open (docs/staff.md, "Concerns").
  const [gone, setGone] = useState<string[]>([]);
  const { out, mine } = useConcerns();
  const [viewing, setViewing] = useState<{ a: Attachment; low: string } | null>(null);
  // Back closes the picture before it leaves the chat.
  const step = useHistorySheet(viewing !== null, useCallback(() => setViewing(null), []));
  const by = m.author.name, px = widest();
  return (
    <div data-post-flow className="post-flow">
      {blocks.map((b, i) => {
        if ('text' in b) return <div key={i} className="max-w-[56rem] whitespace-pre-wrap break-words text-[15px] leading-snug">{words(b.text)}</div>;
        if ('video' in b) return <Suspense key={i} fallback={<VideoPlace />}><PostVideo video={b.video} spot={`${m.id}.${i}`} /></Suspense>;
        const a = m.attachments[b.picture];
        // A code for a picture the message doesn't have draws nothing.
        if (!a) return null;
        const ref = `chat-images/${a.path}`;
        if (gone.includes(a.path) || out.get(ref) === 'removed') return <p key={i} className="w-fit rounded-xl bg-card-2 px-3 py-2 text-xs text-muted">Picture removed</p>;
        const held = out.has(ref) || mine.some((c) => c.ref === ref);
        const shape = a.w && a.h ? { '--pic-w': `${a.w}px`, '--pic-ratio': a.w / a.h } as React.CSSProperties : undefined;
        return (
          <div key={i} data-inline-picture={b.picture + 1} className="chat-picture post-picture" data-shaped={shape ? '' : undefined} style={shape}>
            {held ? (
              <div className="chat-picture-open cursor-default!">
                <Picture a={a} px={px} alt={`A picture shared by ${by}, not shown`} />
                <PictureNote src={imageUrl(a.path)} />
              </div>
            ) : (
              <button type="button" aria-label={`Open the picture shared by ${by}`} className="chat-picture-open"
                onClick={(e) => { setViewing({ a, low: e.currentTarget.querySelector('img')?.currentSrc ?? '' }); step.push(); }}>
                <Picture a={a} px={px} alt={`Picture shared by ${by}`} onGone={() => setGone((g) => [...g, a.path])} />
              </button>
            )}
          </div>
        );
      })}
      {viewing && (
        <Suspense fallback={null}>
          <PictureOf value={{ message: m.id, where: `A message by ${by}` }}>
            <Fullscreen src={imageUrl(viewing.a.path)} low={viewing.low} size={viewing.a.w && viewing.a.h ? { w: viewing.a.w, h: viewing.a.h } : undefined}
              alt={`Picture shared by ${by}`} onClose={step.close} />
          </PictureOf>
        </Suspense>
      )}
    </div>
  );
}
