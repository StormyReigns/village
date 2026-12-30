'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { GripVertical, Play, X } from 'lucide-react';
import { mover } from '@/components/app/mover';
import { GESTURE } from '@/lib/home-gesture';
import { haptic } from '@/lib/haptic';
import { slotsOf, type PostVideo } from '@/lib/post-media';
import { smallThumb, type VideoDetails } from '@/lib/videos';
import type { Attachment } from '../useWorkshop';
import { useVideoDetails } from './video-details';

// A picture or a video in the box, while a message is being written (Build 65, docs/forums.md, "Media anywhere in a
// post"): a small row between the lines it was put between, with an × to take it out. To move it: drag it with a mouse,
// press and hold then drag on a phone, or the arrow keys on its handle. A line shows where it will land.

/** Something placed in a message being written. */
export type BoxItem =
  | { id: number; kind: 'picture'; preview: string; /** Picked just now. */ file?: File; /** Already on the message being changed: which of its pictures. */ sent?: number; shape?: Pick<Attachment, 'w' | 'h'> }
  | { id: number; kind: 'video'; video: PostVideo; /** The link as it was pasted, to put back if the video can't be shown. */ url: string; /** Null while it's being checked. */ info: VideoDetails | null; /** Already on the message being changed. */ sent?: boolean };

/** Where each line of a text box starts, and where its last one ends, from the box's own top (px). A long line that
 *  wraps is still one line: only the breaks someone typed are places to put something. */
function lineTops(el: HTMLTextAreaElement): number[] {
  const cs = getComputedStyle(el), m = document.createElement('div');
  m.style.cssText = `position:absolute;visibility:hidden;top:0;left:-9999px;box-sizing:border-box;white-space:pre-wrap;overflow-wrap:break-word;width:${el.clientWidth}px;`
    + `font:${cs.font};letter-spacing:${cs.letterSpacing};line-height:${cs.lineHeight};padding:${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`;
  for (const line of el.value.split('\n')) m.append(Object.assign(document.createElement('div'), { textContent: line || '\u200b' }));
  document.body.append(m);
  const tops = [...m.children].map((c) => (c as HTMLElement).offsetTop);
  m.remove();
  // The box's own edges, not its padding: the line sits in the seam.
  tops[0] = 0;
  tops.push(el.offsetHeight);
  return tops;
}

interface Slot { seg: number; line: number; y: number }

/**
 * Dragging a row to another place. `area` holds the runs of words (each a textarea marked `data-seg`) and the rows;
 * `drop` is told which row went above which line. Gives each row its handlers, and the line to draw while one moves
 * (`at`: px from the area's top, with what it has scrolled; null when nothing is being dragged).
 */
export function useMediaDrag(area: RefObject<HTMLElement | null>, texts: string[], drop: (from: number, seg: number, line: number) => void) {
  const [drag, setDrag] = useState<{ from: number; at: number } | null>(null);
  const now = useRef({ texts, drop });
  useEffect(() => { now.current = { texts, drop }; });
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  /** Lifts row `from` under a pointer at `x`, `y`; gives back how to follow it and how to let go. */
  const lift = useCallback((from: number, row: HTMLElement, x: number, y: number) => {
    const box = area.current;
    if (!box) return null;
    const top = () => box.getBoundingClientRect().top - box.scrollTop;
    // Every place it can go, measured once: nothing in the box moves until it's dropped.
    const fields = new Map([...box.querySelectorAll<HTMLTextAreaElement>('textarea[data-seg]')].map((el) => [Number(el.dataset.seg), el]));
    const slots: Slot[] = slotsOf(now.current.texts).flatMap(([seg, line]) => {
      const el = fields.get(seg);
      if (!el) return [];
      const tops = lineTops(el);
      return [{ seg, line, y: el.getBoundingClientRect().top - top() + (tops[line] ?? tops[tops.length - 1]) }];
    });
    // What follows the pointer: a copy of the row, so the row itself keeps its place.
    const r = row.getBoundingClientRect();
    const ghost = row.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('data-box-media');
    ghost.setAttribute('aria-hidden', 'true');
    Object.assign(ghost.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, margin: '0', pointerEvents: 'none', zIndex: 'var(--z-pop)', opacity: '0.92', boxShadow: '0 8px 24px rgb(0 0 0 / 0.25)' });
    (row.closest('.skin-portal, [data-forum-shell], body') ?? document.body).append(ghost);
    const move = mover(ghost);
    let best: Slot | null = null;
    const follow = (px: number, py: number) => {
      move({ transform: `translate(${(px - x).toFixed(1)}px, ${(py - y).toFixed(1)}px)`, opacity: '0.92' });
      // Near an edge of a box that scrolls, it scrolls.
      const b = box.getBoundingClientRect();
      if (py < b.top + 20) box.scrollBy(0, -10); else if (py > b.bottom - 20) box.scrollBy(0, 10);
      const at = py - top();
      best = slots.reduce<Slot | null>((a, s) => (!a || Math.abs(s.y - at) < Math.abs(a.y - at) ? s : a), null);
      if (best) setDrag({ from, at: best.y });
    };
    const end = (done: boolean) => {
      move(null);
      ghost.remove();
      setDrag(null);
      stop.current = null;
      if (done && best) now.current.drop(from, best.seg, best.line);
    };
    stop.current = () => end(false);
    setDrag({ from, at: r.top - top() });
    follow(x, y);
    return { follow, end };
  }, [area]);

  /** A row's own handlers: a mouse drags at once, a finger after a hold. Never from its buttons. */
  const rowProps = (from: number) => ({
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch' || e.button !== 0 || (e.target as Element).closest('[data-no-drag]')) return;
      // The words keep the cursor.
      e.preventDefault();
      const row = e.currentTarget, x0 = e.clientX, y0 = e.clientY;
      let held: ReturnType<typeof lift> = null;
      const over = (m: PointerEvent) => {
        if (!held && Math.hypot(m.clientX - x0, m.clientY - y0) < 5) return;
        held ??= lift(from, row, x0, y0);
        held?.follow(m.clientX, m.clientY);
      };
      const up = () => { window.removeEventListener('pointermove', over); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); held?.end(true); };
      window.addEventListener('pointermove', over);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      if (e.touches.length !== 1 || (e.target as Element).closest('[data-no-drag]')) return;
      const row = e.currentTarget, x0 = e.touches[0].clientX, y0 = e.touches[0].clientY;
      let held: ReturnType<typeof lift> = null;
      // Resting on it is the hold; a finger that moves first is scrolling the box.
      const wait = window.setTimeout(() => { held = lift(from, row, x0, y0); if (held) haptic(); }, GESTURE.holdMs);
      const over = (m: TouchEvent) => {
        const t = m.touches[0];
        if (!held) { if (Math.hypot(t.clientX - x0, t.clientY - y0) > GESTURE.slopPx) done(false); return; }
        if (m.cancelable) m.preventDefault();
        held.follow(t.clientX, t.clientY);
      };
      const done = (dropped: boolean) => {
        clearTimeout(wait);
        row.removeEventListener('touchmove', over); row.removeEventListener('touchend', lifted); row.removeEventListener('touchcancel', gone);
        held?.end(dropped);
      };
      const lifted = (m: TouchEvent) => { if (held && m.cancelable) m.preventDefault(); done(true); };
      const gone = () => done(false);
      // Its own listeners: React's can't stop the page scrolling under a drag.
      row.addEventListener('touchmove', over, { passive: false });
      row.addEventListener('touchend', lifted);
      row.addEventListener('touchcancel', gone);
    },
  });
  return { drag, rowProps };
}

function VideoWords({ info }: { info: VideoDetails }) {
  return <><b className="line-clamp-2 break-words">{info.title}</b><span className="block truncate text-muted">{info.channel} · plays in the post</span></>;
}
/** A video the message already has: what the village saved about it. */
function SentVideoWords({ id }: { id: string }) {
  const info = useVideoDetails(id);
  return info ? <VideoWords info={info} /> : <b>A video</b>;
}

/** One row. `blur`: the message is a spoiler. */
export function BoxMediaRow({ item, blur, dragging, onRemove, onStep, ...row }: {
  item: BoxItem; blur: boolean; dragging: boolean;
  /** None where it can't be taken out (a picture already on a sent message). */
  onRemove?: () => void;
  onStep: (dir: -1 | 1) => void;
} & ReturnType<ReturnType<typeof useMediaDrag>['rowProps']>) {
  const video = item.kind === 'video', what = video ? 'video' : 'picture';
  return (
    <div {...row} data-box-media={what} data-dragging={dragging ? '' : undefined}
      className={'box-media mx-2 flex cursor-grab touch-pan-y select-none items-center gap-2 rounded-xl bg-card-2 p-1 ring-1 ring-line ' + (dragging ? 'opacity-40' : '')}>
      <button type="button" aria-label={`Move this ${what}: press the up or down arrow`}
        onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); onStep(e.key === 'ArrowUp' ? -1 : 1); } }}
        className="tap grid h-12 w-5 shrink-0 cursor-grab place-items-center rounded-md text-muted hover:text-ink"><GripVertical size={16} aria-hidden="true" /></button>
      {video ? (
        <>
          <span className="relative block h-12 w-[5.35rem] shrink-0 overflow-hidden rounded-lg bg-ink">
            {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail */}
            <img src={smallThumb(item.info?.thumb ?? null, item.video.id)} alt="" draggable={false} className={'size-full object-cover ' + (blur ? 'blur-sm' : '')} />
            <span className="absolute inset-0 grid place-items-center"><span className="grid size-6 place-items-center rounded-full bg-signal text-ink"><Play size={12} fill="currentColor" className="translate-x-px" aria-hidden="true" /></span></span>
          </span>
          <span className="min-w-0 flex-1 text-xs leading-tight">
            {item.info ? <VideoWords info={item.info} /> : item.sent ? <SentVideoWords id={item.video.id} /> : <b>Checking the video…</b>}
          </span>
        </>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a picture from your own device, before it's sent */}
          <img src={item.preview} alt="A picture in your message" draggable={false} className={'h-12 w-auto max-w-32 shrink-0 rounded-lg object-cover ring-1 ring-line ' + (blur ? 'blur-sm' : '')} />
          <span className="min-w-0 flex-1 truncate text-xs text-muted">Picture · shows here</span>
        </>
      )}
      {onRemove && (
        <button type="button" data-no-drag onClick={onRemove} aria-label={`Remove this ${what}`} className="tap grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-card hover:text-ink">
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
