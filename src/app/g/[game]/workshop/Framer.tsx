'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, RotateCcw, RotateCw } from 'lucide-react';
import { EntryPiece } from '@/components/EntryPiece';
import { Piece } from '@/components/Piece';
import { PIECE_VIEWBOX as V } from '@/lib/piece';
import { CENTERED, CONTAIN_ZOOM, cleanFrame, dragFrame, frameStyle, type Frame } from '@/lib/framing';
import { Overlay } from '@/components/Overlay';

// Framing a picture (docs/workshop.md, "Framing a picture"), from "Adjust framing". First the picture as lists and cards show it, whole,
// with its turn; under a fold, the hexagon that share pictures and map pins cut it to, in the page's skin, with the rest of it faint around
// the shape: drag to move it (one finger on a phone), pinch or scroll to zoom, or "Fit whole image" to show all of it inside. Nothing is
// cut: the framing is kept as settings beside the original (src/lib/framing.ts), so it can be changed again any time.

const ASPECT = V.width / V.height;

export function Framer({ src, frame, color, name, onDone, onCancel }: {
  src: string; frame?: Frame; color: string; name: string;
  onDone: (frame: Frame | undefined) => void;
  onCancel: () => void;
}) {
  const [f, setF] = useState<Frame | null>(frame ? { ...frame } : null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [size, setSize] = useState(260);

  // The picture's shape, for the framing math (and the first framing: centered).
  useEffect(() => {
    if (frame) return;
    const img = new Image();
    img.onload = () => setF({ ...CENTERED, ar: img.naturalWidth / Math.max(1, img.naturalHeight) });
    img.onerror = () => setFailed(true);
    img.src = src;
  }, [src, frame]);

  // As big as the screen allows, up to 300px.
  useEffect(() => {
    const fit = () => setSize(Math.max(180, Math.min(300, window.innerWidth - 64)));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // Escape cancels.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  // Scroll to zoom (the page doesn't scroll while the pointer is over the picture).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setF((cur) => (cur ? { ...cur, zoom: clampZoom(cur.zoom * Math.exp(-e.deltaY * 0.0015)) } : cur));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [f === null]); // eslint-disable-line react-hooks/exhaustive-deps -- attach once the picture is ready

  const down = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const move = (e: React.PointerEvent) => {
    const ps = pointers.current;
    const prev = ps.get(e.pointerId);
    if (!prev || !f) return;
    if (ps.size === 1) {
      setF(dragFrame(f, e.clientX - prev.x, e.clientY - prev.y, size, ASPECT));
    } else if (ps.size === 2) {
      // Pinch: the change in the distance between the two fingers is the change in zoom.
      const other = [...ps.entries()].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 0) setF({ ...f, zoom: clampZoom(f.zoom * (after / before)) });
    }
    ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); };

  const turn = (deg: number) => f && setF({ ...f, rotate: wrap(f.rotate + deg) });
  const fitWhole = (on: boolean) => f && setF({ ...f, fit: on ? 'contain' : 'cover', zoom: on ? CONTAIN_ZOOM : 1, x: 50, y: 50 });
  const reset = () => f && setF({ ...CENTERED, ar: f.ar });

  return (
    <Overlay onClose={onCancel} className="flex items-end justify-center bg-ink/40 backdrop-blur-sm sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-label={`Frame the picture for ${name || 'this entry'}`} onClick={(e) => e.stopPropagation()}
        className="rise grid max-h-[100dvh] w-full max-w-md gap-3 overflow-y-auto rounded-t-[2rem] bg-card p-4 shadow-soft sm:rounded-[2rem] sm:p-5">
        <h2 className="font-display text-xl">Frame the picture</h2>
        {failed ? (
          <p role="alert" className="rounded-xl bg-berry-soft px-3 py-2 text-sm text-berry">Couldn’t load the picture to frame it.</p>
        ) : !f ? (
          <div className="grid h-60 place-items-center text-sm text-muted">Loading the picture…</div>
        ) : (
          <>
            {/* As lists and cards show it: whole. Only its turn counts there. */}
            <div className="grid justify-items-center gap-1.5 rounded-2xl bg-card-2 p-4 text-xs text-muted">
              <EntryPiece size={136} color={color} image={src} frame={f} label={`${name || 'The entry'}, as lists and cards show it`} />
              In lists and on cards: the whole picture
            </div>
            <div className="grid gap-1 text-sm font-bold">
              <span className="flex justify-between">Turn <span className="font-normal text-muted">{f.rotate}°</span></span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => turn(-90)} aria-label="Turn 90 degrees left" className="grid size-9 shrink-0 place-items-center rounded-full ring-1 ring-line hover:ring-ink"><RotateCcw size={16} aria-hidden="true" /></button>
                <input type="range" min={-180} max={180} step={1} value={f.rotate} onChange={(e) => setF({ ...f, rotate: Number(e.target.value) })} aria-label="Turn" className="min-w-0 flex-1" />
                <button type="button" onClick={() => turn(90)} aria-label="Turn 90 degrees right" className="grid size-9 shrink-0 place-items-center rounded-full ring-1 ring-line hover:ring-ink"><RotateCw size={16} aria-hidden="true" /></button>
              </div>
            </div>
            <details className="group rounded-2xl ring-1 ring-line">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-bold [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">On share pictures and map pins <span className="block text-xs font-normal text-muted">There it&apos;s cut to the gem. Choose which part shows.</span></span>
                <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-muted transition group-open:rotate-180" />
              </summary>
              <div className="grid gap-3 px-3 pb-3">
                <p className="text-xs text-muted">Drag to move it, pinch or scroll to zoom.</p>
                {/* The picture in the shape, in this page's skin, with the rest of it faint around it. */}
                <div ref={box} data-framer-box onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
                  className="relative mx-auto cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-card-2 active:cursor-grabbing"
                  style={{ width: size + 48, height: size / ASPECT + 48 }}>
                  <span className="absolute" style={{ left: 24, top: 24, width: size, height: size / ASPECT }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- the picture being framed */}
                    <img src={src} alt="" draggable={false} className="pointer-events-none opacity-25" style={frameStyle(f, ASPECT)} />
                  </span>
                  <span className="pointer-events-none absolute" style={{ left: 24, top: 24 }}>
                    <Piece size={size} color={color} image={src} frame={f} label={`${name || 'The entry'}, framed`} />
                  </span>
                </div>
                <label className="grid gap-1 text-sm font-bold">
                  <span className="flex justify-between">Zoom <span className="font-normal text-muted">{Math.round(f.zoom * 100)}%</span></span>
                  <input type="range" min={0.2} max={4} step={0.01} value={f.zoom} onChange={(e) => setF({ ...f, zoom: Number(e.target.value) })} aria-label="Zoom" />
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-line has-[:checked]:bg-signal has-[:checked]:ring-ink">
                    <input type="checkbox" checked={f.fit === 'contain'} onChange={(e) => fitWhole(e.target.checked)} className="accent-ink" />
                    Fit whole image
                  </label>
                  <button type="button" onClick={reset} className="rounded-full px-3 py-1.5 text-sm font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">Reset</button>
                </div>
              </div>
            </details>
          </>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onCancel} className="rounded-full px-4 py-2 text-sm font-bold text-muted hover:text-ink">Cancel</button>
          <button type="button" disabled={!f} onClick={() => f && onDone(cleanFrame(f))} className="btn-primary rounded-full px-4 py-2 text-sm font-bold disabled:opacity-50">Use this framing</button>
        </div>
      </div>
    </Overlay>
  );
}

const clampZoom = (z: number) => Math.min(4, Math.max(0.2, z));
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
