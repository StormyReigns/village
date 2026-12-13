'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw, RotateCw } from 'lucide-react';
import type { MapCrop } from '@/data/pages';
import { CROP_MIN, cleanCrop, shownSize, toShown, turnRect } from '@/lib/world-map';

// Framing a map picture (docs/blocks/world.md, "Framing the map"): after an upload, or from "Adjust
// framing", the whole picture shows with a box over it. Drag the box to move it, its edges and corners
// to trim the picture, and turn the picture a quarter at a time. Nothing is cut: the framing is kept
// beside the picture, and pins stay where they are on it, so the map can be reframed any time. Pins
// already placed show as dots, so a Builder sees any that would fall outside.

type Rect = Omit<MapCrop, 'turn'>;
type Turn = 0 | 90 | 180 | 270;
const WHOLE: Rect = { x: 0, y: 0, w: 100, h: 100 };
/** Which edges a handle moves. */
const HANDLES: { key: string; l?: 1; r?: 1; t?: 1; b?: 1; at: string; cursor: string }[] = [
  { key: 'nw', l: 1, t: 1, at: 'left-0 top-0', cursor: 'nwse-resize' },
  { key: 'n', t: 1, at: 'left-1/2 top-0', cursor: 'ns-resize' },
  { key: 'ne', r: 1, t: 1, at: 'left-full top-0', cursor: 'nesw-resize' },
  { key: 'e', r: 1, at: 'left-full top-1/2', cursor: 'ew-resize' },
  { key: 'se', r: 1, b: 1, at: 'left-full top-full', cursor: 'nwse-resize' },
  { key: 's', b: 1, at: 'left-1/2 top-full', cursor: 'ns-resize' },
  { key: 'sw', l: 1, b: 1, at: 'left-0 top-full', cursor: 'nesw-resize' },
  { key: 'w', l: 1, at: 'left-0 top-1/2', cursor: 'ew-resize' },
];

export function MapFramer({ src, pic, crop, pins, onDone, onCancel }: {
  src: string;
  pic: { w: number; h: number };
  crop?: MapCrop;
  /** Pins placed so far, in percent of the picture. */
  pins: { x: number; y: number }[];
  onDone: (crop: MapCrop | undefined) => void;
  onCancel: () => void;
}) {
  // Kept in percent of the picture as it was uploaded; drawn and dragged on the turned picture.
  const [rect, setRect] = useState<Rect>(crop ? { x: crop.x, y: crop.y, w: crop.w, h: crop.h } : WHOLE);
  const [turn, setTurn] = useState<Turn>(crop?.turn ?? 0);
  const [failed, setFailed] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 320, h: 320 });
  const drag = useRef<{ id: number; x: number; y: number; from: Rect; l?: 1; r?: 1; t?: 1; b?: 1; all?: true } | null>(null);

  // As big as the dialog and screen allow.
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    // Less the room around the picture, where the handles stick out past its edges.
    const fit = () => setRoom({ w: el.clientWidth - 32, h: Math.max(200, Math.min(560, window.innerHeight * 0.55)) });
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Escape cancels.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const sideways = turn === 90 || turn === 270;
  const tw = sideways ? pic.h : pic.w, th = sideways ? pic.w : pic.h;
  const scale = Math.min(room.w / tw, room.h / th);
  const sw = tw * scale, sh = th * scale;
  const shown = turnRect(rect, turn);
  const back = (r: Rect) => turnRect(r, (360 - turn) % 360);

  const start = (e: React.PointerEvent, edges: { l?: 1; r?: 1; t?: 1; b?: 1; all?: true }) => {
    e.stopPropagation();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer tracks */ }
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: shown, ...edges };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = ((e.clientX - d.x) / sw) * 100, dy = ((e.clientY - d.y) / sh) * 100;
    setRect(back(moveRect(d.from, dx, dy, d)));
  };
  const end = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) drag.current = null; };
  // Arrow keys move the box (Shift: further), for a keyboard.
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 1;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!by) return;
    e.preventDefault();
    setRect(back(moveRect(shown, by[0], by[1], { all: true })));
  };

  const result = cleanCrop({ ...rect, turn });
  const size = shownSize({ ...pic, crop: result });
  const whole = asCrop(WHOLE, turn);
  const outside = pins.filter((p) => !toShown(p, asCrop(rect, turn))).length;

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/40 backdrop-blur-sm sm:items-center sm:p-6" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="Frame the map" onClick={(e) => e.stopPropagation()}
        className="rise grid max-h-[100dvh] w-full max-w-2xl gap-3 overflow-y-auto rounded-t-[2rem] bg-card p-4 shadow-soft sm:rounded-[2rem] sm:p-5">
        <div>
          <h2 className="font-display text-xl">Frame the map</h2>
          <p className="text-sm text-muted">Drag the box&apos;s edges or corners to trim the picture, drag inside it to move it, and turn the map if it&apos;s on its side. Nothing is cut: you can change it again later.</p>
        </div>
        <div ref={wrap} className="w-full p-4">
          {failed ? (
            <p role="alert" className="rounded-xl bg-berry-soft px-3 py-2 text-sm text-berry">Couldn’t load the picture to frame it.</p>
          ) : (
            <div data-map-framer className="relative mx-auto touch-none select-none" style={{ width: sw, height: sh }}
              onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
              {/* The picture, with everything outside the box dimmed. Clipped to the picture; the box and its
                  handles sit over it unclipped, so a corner is as easy to grab at the edge as anywhere. */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl bg-ink">
                {/* eslint-disable-next-line @next/next/no-img-element -- the map being framed */}
                <img src={src} alt="" draggable={false} onError={() => setFailed(true)} className="absolute max-w-none"
                  style={{ left: (sw - pic.w * scale) / 2, top: (sh - pic.h * scale) / 2, width: pic.w * scale, height: pic.h * scale,
                    transform: turn ? `rotate(${turn}deg)` : undefined }} />
                <div className="absolute" style={{ left: `${shown.x}%`, top: `${shown.y}%`, width: `${shown.w}%`, height: `${shown.h}%`, boxShadow: '0 0 0 9999px rgb(21 23 28 / .62)' }} />
              </div>
              {/* The box: what shows. */}
              <div role="group" aria-roledescription="framing box" tabIndex={0} aria-label={`The part of the map that shows, ${Math.round(shown.w)}% wide and ${Math.round(shown.h)}% tall. Arrow keys move it.`}
                onPointerDown={(e) => start(e, { all: true })} onKeyDown={onKey}
                className="absolute cursor-move outline-none ring-2 ring-signal focus-visible:ring-4"
                style={{ left: `${shown.x}%`, top: `${shown.y}%`, width: `${shown.w}%`, height: `${shown.h}%` }}>
                {/* Thirds, to line things up. */}
                <span className="pointer-events-none absolute inset-y-0 left-1/3 right-1/3 border-x border-white/30" />
                <span className="pointer-events-none absolute inset-x-0 top-1/3 bottom-1/3 border-y border-white/30" />
                {HANDLES.map(({ key, at, cursor, ...edges }) => (
                  <span key={key} data-handle={key} onPointerDown={(e) => start(e, edges)} style={{ cursor }}
                    className={`absolute ${at} grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center`}>
                    <span className="size-3.5 rounded-sm bg-signal ring-2 ring-ink" />
                  </span>
                ))}
              </div>
              {/* Pins placed so far: solid inside the box, hollow where they'd be hidden. */}
              {pins.map((p, i) => {
                const at = toShown(p, whole);
                if (!at) return null;
                const inside = Boolean(toShown(p, asCrop(rect, turn)));
                return <span key={i} className={'pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ' + (inside ? 'bg-signal ring-ink' : 'bg-transparent ring-white/70')}
                  style={{ left: `${at.x}%`, top: `${at.y}%` }} />;
              })}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setTurn((((turn + 270) % 360) as Turn))} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
            <RotateCcw size={15} aria-hidden="true" /> Turn left
          </button>
          <button type="button" onClick={() => setTurn((((turn + 90) % 360) as Turn))} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
            <RotateCw size={15} aria-hidden="true" /> Turn right
          </button>
          <button type="button" onClick={() => { setRect(WHOLE); setTurn(0); }} disabled={!result}
            className="rounded-full px-3 py-1.5 text-sm font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink disabled:opacity-50">Reset</button>
          <span className="ml-auto text-xs text-muted">Shows {size.w} × {size.h}{turn ? ` · turned ${turn}°` : ''}</span>
        </div>
        {outside > 0 && (
          <p role="status" className="rounded-xl bg-card-2 px-3 py-2 text-sm">
            {outside} pin{outside === 1 ? ' is' : 's are'} outside the box. {outside === 1 ? 'It stays' : 'They stay'} where {outside === 1 ? 'it is' : 'they are'} on the picture, just hidden until the box takes {outside === 1 ? 'it' : 'them'} in again.
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onCancel} className="rounded-full px-4 py-2 text-sm font-bold text-muted hover:text-ink">Cancel</button>
          <button type="button" onClick={() => onDone(result)} className="btn-primary rounded-full px-4 py-2 text-sm font-bold">Use this framing</button>
        </div>
      </div>
    </div>
  );
}

/** The box moved (all) or with some edges moved, by dx, dy percent, kept inside the picture and at least CROP_MIN. */
function moveRect(r: Rect, dx: number, dy: number, e: { l?: 1; r?: 1; t?: 1; b?: 1; all?: true }): Rect {
  if (e.all) return { ...r, x: clamp(r.x + dx, 0, 100 - r.w), y: clamp(r.y + dy, 0, 100 - r.h) };
  let { x, y, w, h } = r;
  if (e.l) { const nx = clamp(r.x + dx, 0, r.x + r.w - CROP_MIN); w = r.x + r.w - nx; x = nx; }
  if (e.r) w = clamp(r.w + dx, CROP_MIN, 100 - r.x);
  if (e.t) { const ny = clamp(r.y + dy, 0, r.y + r.h - CROP_MIN); h = r.y + r.h - ny; y = ny; }
  if (e.b) h = clamp(r.h + dy, CROP_MIN, 100 - r.y);
  return { x, y, w, h };
}
const asCrop = (r: Rect, t: Turn): MapCrop => ({ ...r, ...(t ? { turn: t } : {}) });
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
