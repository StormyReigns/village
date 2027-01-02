'use client';

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Block, Entry } from '@/data/pages';
import { BlockIcon } from '@/components/Icon';
import { EntryPiece } from '@/components/EntryPiece';
import { Piece } from '@/components/Piece';
import type { LetterStep } from '@/lib/letters';
import { stopGlide } from '@/lib/scroll-lock';
import { initials } from './entries';
import { EntryAnchor } from './EntryAnchor';
import { entryMark } from './find-entry';
import type { Marks } from '@/lib/my-play';
import { cutOf, holdMark, IconMarks, usePlay } from './MyPlay';
import { symbolFor } from './symbols';
import { useOffsets } from './useOffsets';
import { wordColor } from '@/lib/skins';

// A Block with many entries (Build 72, docs/blocks/characters.md, "A long cast"): a wall of pictures, four across on a phone, and
// the letters down its side while it's in name order. Neither knows which Block it's in.

// ------------------------------------------------------------------ The pictures

/** What a player does first, just before the page moves. The scroll itself is there for what moves it without them (a search's find). */
const FIRST_MOVE = ['pointerdown', 'wheel', 'keydown', 'scroll'] as const;
/** Heard first, whatever a part of the page does with it. Not the scroll: that would be every row's that slides sideways, not only the page's. */
const early = (e: typeof FIRST_MOVE[number]) => e !== 'scroll';

/**
 * A browser's own lazy pictures start from more than a screen away: 84 at once in a grid of 394. Here only the first rows' start with the
 * page, by a rule in globals.css (`data-pictures-wait`), so they never wait for a script, and what else is on a big screen. From the first
 * touch the rule is off for the whole grid and the browser's own waiting does the rest. Not tile by tile as they near: each picture coming
 * to be as the page moved, a flick carried about half as far (2027-01-02). A picture's place is its tile's, so nothing moves.
 */
function useFirstPictures(list: Entry[]) {
  const box = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el?.hasAttribute('data-pictures-wait')) return;
    const io = new IntersectionObserver((seen) => { for (const s of seen) if (s.isIntersecting) s.target.setAttribute('data-near', ''); });
    const stop = () => { io.disconnect(); for (const e of FIRST_MOVE) window.removeEventListener(e, start, early(e)); };
    const start = () => { stop(); el.removeAttribute('data-pictures-wait'); };
    if (window.scrollY > 0) { start(); return; }
    el.querySelectorAll(':scope > li').forEach((li) => io.observe(li));
    for (const e of FIRST_MOVE) window.addEventListener(e, start, { capture: early(e), passive: true });
    return stop;
  }, [list]);
  return box;
}

/** One entry: its picture whole (or its piece), and its name. Drawn again only when something of its own changes. */
const Tile = memo(function Tile({ e, pictured, block, color, letter, note, waiting, marks, onOpen }: {
  e: Entry; pictured: boolean; block: Block; color: string; letter?: string; note?: string; waiting?: boolean; marks?: Marks | null; onOpen: (e: Entry) => void;
}) {
  const symbol = e.icon ? undefined : symbolFor(e, block);
  return (
    <li {...entryMark(block.id, e.id)} {...holdMark(marks)} className="min-w-0">
      <EntryAnchor block={block} entry={e} onOpen={() => onOpen(e)} className="group relative grid w-full content-start gap-0.5 text-center">
        <span className="relative block">
          <EntryPiece size="fill" cut={cutOf(marks)} tile={pictured} color={color} image={e.icon} frame={e.iconFrame} className="transition-transform group-hover:-translate-y-0.5">
            {e.icon ? null : symbol ? <BlockIcon name={symbol} size="1.7em" strokeWidth={2.4} /> : initials(e.name)}
          </EntryPiece>
          {/* Where a letter starts, for the eye that follows the rail. */}
          {letter && <span aria-hidden="true" data-letter-mark={letter} className="absolute -left-1 -top-1"><Piece size={23} color={color}><span className="text-[11px]">{letter}</span></Piece></span>}
          {waiting && <span data-waiting className="ghost-dot absolute right-1 top-1 bg-card" role="img" aria-label="Updates waiting" />}
          <IconMarks marks={marks} className="bottom-0.5 right-0" />
        </span>
        {/* One line, or two where the name has words to break between: a single long word is cut short, never split. */}
        <span className={'min-w-0 text-xs font-bold leading-[1.2] ' + (/\s/.test(e.name.trim()) ? 'line-clamp-2' : 'truncate')}>{e.name}</span>
        {note && <span className="truncate text-[11px] leading-tight text-muted">{note}</span>}
      </EntryAnchor>
    </li>
  );
}, (a, b) => (Object.keys(b) as (keyof typeof b)[]).every((k) => k === 'marks' ? JSON.stringify(a.marks) === JSON.stringify(b.marks) : a[k] === b[k]));

/** `pictured`: most have a picture, so a piece sits on the same tile. `marks`: say where each letter starts. `note`: a line under the name (what the list is sorted by). */
export function PictureGrid({ list, pictured, block, color, marks, note, waiting, onOpen }: {
  list: Entry[]; pictured: boolean; block: Block; color: string; marks: LetterStep[]; note?: (e: Entry) => string | undefined; waiting: Map<string, number>; onOpen: (e: Entry) => void;
}) {
  const play = usePlay();
  const box = useFirstPictures(list);
  const starts = useMemo(() => new Map(marks.map((s) => [s.first, s.letter])), [marks]);
  return (
    <ul ref={box} data-picture-grid data-pictures-wait className="grid grid-cols-4 gap-x-1.5 gap-y-2 pt-1 sm:mt-3 sm:grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] sm:gap-x-2.5 sm:gap-y-3">
      {list.map((e) => <Tile key={e.id} e={e} pictured={pictured} block={block} color={color} letter={pictured ? starts.get(e.id) : undefined} note={note?.(e)} waiting={waiting.has(e.id)} marks={play?.of(block, e)} onOpen={onOpen} />)}
    </ul>
  );
}

// ------------------------------------------------------------------ The letters

/** The marker stays a moment after a tap, or a tap would only flash it. */
const LINGER = 700;
/** And never longer than this on one letter: a finger resting there, or a lift the phone never told of, doesn't leave it over the page. */
const AT_MOST = 1600;
/** Its fading out (`.letter-now` in globals.css). */
const FADE = 200;

/**
 * The letters of a list in name order, down its right edge: tap one or slide along them, and the page is there at once. A marker beside
 * the finger says the letter and how many it has. One slider to a keyboard and a screen reader (the arrows step through the letters).
 * It stands still just above the phone's bottom bar, near the thumb; while the page scrolls the letter in view wears a piece.
 */
export function LetterRail({ steps, blockId, color, children }: { steps: LetterStep[]; blockId: string; color: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { top, bottom } = useOffsets();
  const [{ height, from }, setPlace] = useState({ height: 0, from: 0 });
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState<'on' | 'going' | null>(null);
  const linger = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The letter picked, and where the page came to rest for it: it's the one in view until the page moves on, even at the list's end or
  // where two letters share a row.
  const went = useRef<{ i: number; y: number } | null>(null);
  const on = steps.length > 1, here = Math.min(at, steps.length - 1);

  // As tall as what's under the list's start on the first screen, so every letter is there before any scrolling, and the rail never moves
  // under the finger as the page jumps. A Block further down the Page takes the whole screen. A phone's own bars coming and going isn't a
  // new size; something above the list still settling is (the page's height says so).
  useLayoutEffect(() => {
    if (!on) return;
    let w = 0, h = 0, y = -1;
    const size = () => {
      // Under an open sheet the page is held still, and doesn't say where it is.
      if (document.documentElement.hasAttribute('data-scroll-locked')) return;
      const starts = Math.round((box.current?.getBoundingClientRect().top ?? 0) + window.scrollY);
      if (window.innerWidth === w && Math.abs(window.innerHeight - h) < 130 && Math.abs(starts - y) < 2) return;
      if (window.innerWidth !== w || Math.abs(window.innerHeight - h) >= 130) { w = window.innerWidth; h = window.innerHeight; }
      y = starts;
      const full = h - top - bottom - 16, first = h - bottom - 8 - starts;
      const tall = Math.max(160, Math.min(first >= steps.length * 14 ? Math.min(first, full) : full, steps.length * 30));
      setPlace({ height: tall, from: Math.max(top + 8, h - bottom - 8 - tall) });
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(document.body);
    window.addEventListener('resize', size);
    return () => { ro.disconnect(); window.removeEventListener('resize', size); };
  }, [on, top, bottom, steps.length]);

  // The letter in view. Where each one starts is measured when the list changes, never while it scrolls.
  useEffect(() => {
    const el = box.current;
    if (!el || !on) return;
    let tops: number[] = [], frame = 0;
    went.current = null; // a letter of the list as it was
    const measure = () => {
      const from = el.getBoundingClientRect().top;
      tops = steps.map((s) => (el.querySelector(`[data-entry="${CSS.escape(`${blockId}.${s.first}`)}"]`)?.getBoundingClientRect().top ?? Infinity) - from);
      later();
    };
    const read = () => {
      frame = 0;
      if (document.documentElement.hasAttribute('data-scroll-locked')) return;
      const to = went.current;
      if (to) {
        if (Math.abs(window.scrollY - to.y) <= 4) { setAt(to.i); return; }
        went.current = null;
      }
      const line = top + 24 - el.getBoundingClientRect().top;
      setAt(Math.max(0, tops.findLastIndex((t) => t <= line)));
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(read); };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('scroll', later, { passive: true });
    return () => { cancelAnimationFrame(frame); ro.disconnect(); window.removeEventListener('scroll', later); };
  }, [steps, blockId, on, top]);
  // Left mid-tap, Next keeps the page as it was: it doesn't come back with the marker still up.
  useEffect(() => () => { clearTimeout(linger.current); setHeld(null); }, []);

  const go = (i: number) => {
    const to = Math.min(steps.length - 1, Math.max(0, i));
    if (went.current?.i === to) return;
    setAt(to);
    // At once, in the touch itself: every row's height is known, so there's nothing to put right after.
    const el = box.current?.querySelector<HTMLElement>(`[data-entry="${CSS.escape(`${blockId}.${steps[to].first}`)}"]`);
    if (el) window.scrollBy({ top: el.getBoundingClientRect().top - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0), behavior: 'instant' });
    went.current = { i: to, y: window.scrollY };
  };
  // Where a touch began, and on which letter: a slide counts from there, so nothing jumps if the rail itself moved (at the list's end).
  const began = useRef({ y: 0, i: 0 });
  const slide = (y: number) => Math.min(steps.length - 1, Math.max(0, began.current.i + Math.round((y - began.current.y) / (height / steps.length))));
  const hide = (after = LINGER) => {
    clearTimeout(linger.current);
    linger.current = setTimeout(() => { setHeld((h) => h && 'going'); linger.current = setTimeout(() => setHeld(null), FADE); }, after);
  };
  const show = () => { setHeld('on'); hide(AT_MOST); };

  // The list stays the same one as the letters come and go, so nothing in it is drawn again.
  const now = steps[here] ?? { letter: '', n: 0 }, y = height * ((here + 0.5) / steps.length);
  return (
    <div ref={box} className={on ? 'relative pr-4 sm:pr-7' : undefined}>
      {children}
      {on && <div data-capture-hide className="pointer-events-none absolute inset-y-0 -right-3 w-8 sm:-right-2 sm:w-9">
        <div role="slider" tabIndex={0} aria-label="Jump to a letter" aria-orientation="vertical" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={here + 1} aria-valuetext={`${now.letter}, ${now.n}`}
          data-letters className="letter-rail pointer-events-auto sticky flex cursor-pointer touch-none select-none flex-col rounded-full" style={{ top: from, height, visibility: height ? undefined : 'hidden', color: wordColor(color) }}
          onPointerDown={(p) => {
            if (p.button) return;
            try { p.currentTarget.setPointerCapture(p.pointerId); } catch { /* the pointer already ended */ }
            stopGlide();
            const r = p.currentTarget.getBoundingClientRect(), row = r.height / steps.length, i = Math.min(steps.length - 1, Math.max(0, Math.floor((p.clientY - r.top) / row)));
            began.current = { y: r.top + (i + 0.5) * row, i };
            show(); went.current = null; go(i);
          }}
          onPointerMove={(p) => {
            if (!p.currentTarget.hasPointerCapture(p.pointerId)) return;
            const i = slide(p.clientY);
            if (went.current?.i !== i) show();
            go(i);
          }}
          onPointerUp={() => hide()} onPointerCancel={() => hide(0)}
          onContextMenu={(p) => p.preventDefault()}
          onKeyDown={(k) => {
            const to = { ArrowDown: here + 1, ArrowRight: here + 1, ArrowUp: here - 1, ArrowLeft: here - 1, Home: 0, End: steps.length - 1 }[k.key];
            if (to === undefined) return;
            k.preventDefault(); show(); hide(1200); go(to);
          }}>
          {steps.map((s, i) => (
            <span key={s.letter} data-letter={s.letter} aria-hidden="true" className="relative grid min-h-0 flex-1 place-items-center text-[11px] font-bold leading-none">
              {i === here ? <Piece size={21} color={color}><span className="text-[11px]">{s.letter}</span></Piece> : s.letter}
            </span>
          ))}
          {held && (
            <span data-letter-now data-going={held === 'going' || undefined} aria-hidden="true" className="letter-now pointer-events-none absolute right-full mr-3" style={{ top: Math.min(height - 56, Math.max(56, y)) }}>
              <Piece size={116} color={color}>
                <span className="grid justify-items-center gap-1"><span className="text-[44px]">{now.letter}</span><span className="text-sm font-bold">{now.n}</span></span>
              </Piece>
            </span>
          )}
        </div>
      </div>}
    </div>
  );
}
