'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw, RotateCw, Wand2 } from 'lucide-react';
import type { MapCrop, MapSpot } from '@/data/pages';
import {
  CROP_MIN, MAP_MAX_SIDE, RATIO_MAX, RATIO_MIN, WHOLE_CORNERS, clampRatio, cleanCrop, flatSize, goodQuad, guessRatio, shownSize,
  straightener, toShown, turnRect,
} from '@/lib/world-map';
import { loadSource, warp, type Source } from '@/lib/straighten';
import { Overlay } from '@/components/Overlay';

// Framing a map picture (docs/blocks/world.md, "Framing the map" and "Straightening, labels and zones"), in
// two steps, in this order:
//   1. Straighten: for a map photographed at a slant (lying on a table, going away from the camera), drag a
//      handle onto each of the map's own four corners, with a magnifier by the finger. The shape between them
//      is made flat, at a width-to-height the corners suggest and the Builder can adjust. A straight scan
//      leaves the corners where they are.
//   2. Trim and turn: drag the box's edges or corners to trim the (flat) picture, drag inside it to move it,
//      and turn the picture a quarter at a time.
// Nothing is cut: the corners and the framing are kept beside the original, and pins stay where they are on
// it, so the map can be reframed any time. Pins already placed show as dots, so a Builder sees any that would
// fall outside.

type Rect = Omit<MapCrop, 'turn'>;
type Turn = 0 | 90 | 180 | 270;
type Corners = [MapSpot, MapSpot, MapSpot, MapSpot];
export interface StraightSetting { corners: Corners; ratio: number }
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
const CORNER_NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
/** The magnifier: its size, and how much closer it looks than the picture in the view. */
const LOUPE = 116, ZOOM = 4;

const isWhole = (c: readonly MapSpot[]) => c.every((p, i) => Math.abs(p.x - WHOLE_CORNERS[i].x) < 0.05 && Math.abs(p.y - WHOLE_CORNERS[i].y) < 0.05);
const keyOf = (c: readonly MapSpot[], r: number) => isWhole(c) ? 'whole' : `${c.map((p) => `${p.x},${p.y}`).join(';')}@${r}`;

export function MapFramer({ src, pic, crop, straight, pins, onDone, onCancel }: {
  /** The original upload, never the flat copy. */
  src: string;
  pic: { w: number; h: number };
  crop?: MapCrop;
  /** The straightening so far, if any. */
  straight?: StraightSetting;
  /** Pins placed so far, in percent of the original upload. */
  pins: MapSpot[];
  onDone: (r: { crop: MapCrop | undefined; straight: StraightSetting | undefined }) => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<'straighten' | 'frame'>('straighten');
  const [corners, setCorners] = useState<Corners>(straight ? straight.corners : [...WHOLE_CORNERS] as Corners);
  const [ratio, setRatio] = useState(straight ? straight.ratio : clampRatio(pic.w / pic.h));
  // The width-to-height follows the corners until the Builder sets it.
  const [ratioSet, setRatioSet] = useState(Boolean(straight));
  // Kept in percent of the picture the framing is for (the flat copy, when straightened); drawn and dragged on
  // the turned picture.
  const [rect, setRect] = useState<Rect>(crop ? { x: crop.x, y: crop.y, w: crop.w, h: crop.h } : WHOLE);
  const [turn, setTurn] = useState<Turn>(crop?.turn ?? 0);
  // Which straightening the box belongs to: a new one starts the box over, since its percent would mean
  // somewhere else.
  const [rectFor, setRectFor] = useState(() => keyOf(straight?.corners ?? WHOLE_CORNERS, straight?.ratio ?? 0));
  const [failed, setFailed] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 320, h: 320 });

  // As big as the dialog and screen allow.
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    // Less the room around the picture, where the handles stick out past its edges.
    const fit = () => setRoom({ w: el.clientWidth - 32, h: Math.max(200, Math.min(560, window.innerHeight * 0.5)) });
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

  const straightened = !isWhole(corners) && goodQuad(corners);
  const key = keyOf(corners, ratio);

  // The flat copy, small, for the preview and the trim step. The real one is made when the map is saved.
  const [source, setSource] = useState<Source | null>(null);
  const [noSource, setNoSource] = useState(false);
  const [preview, setPreview] = useState<{ key: string; url: string } | null>(null);
  useEffect(() => {
    let live = true;
    loadSource(src, 1400).then((s) => { if (live) setSource(s); }).catch(() => { if (live) setNoSource(true); });
    return () => { live = false; };
  }, [src]);
  useEffect(() => {
    if (!source || !straightened) return;
    let live = true;
    const t = setTimeout(async () => {
      const size = flatSize(corners, source.w, source.h, ratio, 1000);
      const canvas = await warp(source, corners, size.w, size.h);
      if (!live) return;
      canvas.toBlob((b) => {
        if (!live || !b) return;
        const url = URL.createObjectURL(b);
        setPreview((was) => { if (was) URL.revokeObjectURL(was.url); return { key, url }; });
      }, 'image/webp', 0.85);
    }, 140);
    return () => { live = false; clearTimeout(t); };
    // `key` covers the corners and the ratio.
  }, [source, key, straightened]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { setPreview((was) => { if (was) URL.revokeObjectURL(was.url); return null; }); }, []);

  const goFrame = () => {
    if (key !== rectFor) { setRect(WHOLE); setRectFor(key); }
    setStep('frame');
  };
  const result = () => ({ crop: cleanCrop({ ...(key === rectFor ? rect : WHOLE), turn }), straight: straightened ? { corners, ratio } : undefined });

  return (
    <Overlay onClose={onCancel} className="flex items-end justify-center bg-ink/40 backdrop-blur-sm sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-label="Frame the map" onClick={(e) => e.stopPropagation()}
        className="rise grid max-h-[100dvh] w-full max-w-2xl gap-3 overflow-y-auto rounded-t-[2rem] bg-card p-4 shadow-soft sm:rounded-[2rem] sm:p-5">
        <div>
          <h2 className="font-display text-xl">Frame the map</h2>
          <div role="tablist" aria-label="Steps" className="mt-2 flex gap-1.5">
            {([['straighten', '1 · Straighten'], ['frame', '2 · Trim and turn']] as const).map(([s, name]) => (
              <button key={s} type="button" role="tab" aria-selected={step === s} onClick={() => (s === 'frame' ? goFrame() : setStep(s))}
                className={'rounded-full px-3 py-1 text-sm font-bold ring-1 ' + (step === s ? 'bg-ink text-white ring-ink' : 'bg-card text-muted ring-line hover:text-ink')}>{name}</button>
            ))}
          </div>
        </div>
        <div ref={wrap} className="w-full p-4">
          {failed ? (
            <p role="alert" className="rounded-xl bg-berry-soft px-3 py-2 text-sm text-berry">Couldn’t load the picture to frame it.</p>
          ) : step === 'straighten' ? (
            <Straighten src={src} pic={pic} room={room} corners={corners} pins={pins} onFail={() => setFailed(true)}
              onCorners={(c) => { setCorners(c); if (!ratioSet && !isWhole(c) && goodQuad(c)) setRatio(guessRatio(c, pic.w, pic.h)); }} />
          ) : (
            <Trim src={straightened && preview?.key === key ? preview.url : straightened ? '' : src}
              pic={straightened ? flatSize(corners, pic.w, pic.h, ratio, MAP_MAX_SIDE) : pic} room={room} rect={rect} turn={turn} onRect={setRect} onFail={() => setFailed(true)}
              pins={straightened ? pins.flatMap((p) => { const f = straightener(corners).toFlat(p); return f ? [f] : []; }) : pins} />
          )}
        </div>

        {step === 'straighten' ? (
          <>
            <p className="text-sm text-muted">Photographed at a slant, like a map lying on a table? Drag each yellow corner onto the map&apos;s own corner, and it&apos;s made flat. A straight scan needs nothing here.</p>
            {noSource && <p role="status" className="rounded-xl bg-card-2 px-3 py-2 text-sm">This picture can&apos;t be straightened here, but it can still be trimmed and turned.</p>}
            {/* Always there, the same size, so nothing moves under the finger while a corner is dragged (on a phone
                the view sits at the bottom of the screen and would grow upward). */}
            <div className="grid grid-cols-[1fr_auto] gap-3 rounded-2xl bg-card-2 p-3 ring-1 ring-line">
              <div className="grid content-start gap-1.5">
                <label className="flex flex-wrap items-center justify-between gap-x-2 text-sm font-bold" htmlFor="map-ratio">
                  Shape <span className="font-normal text-muted">{straightened ? ratioWords(ratio) : 'from the corners'}</span>
                </label>
                <input id="map-ratio" type="range" min={Math.log(RATIO_MIN)} max={Math.log(RATIO_MAX)} step={0.005} value={Math.log(ratio)} disabled={!straightened}
                  onChange={(e) => { setRatio(clampRatio(Math.exp(Number(e.target.value)))); setRatioSet(true); }} className="w-full accent-[var(--signal)] disabled:opacity-40"
                  aria-valuetext={ratioWords(ratio)} />
                <div className="flex justify-between text-xs text-muted"><span>Taller</span><span>Wider</span></div>
                <button type="button" onClick={() => { setRatio(guessRatio(corners, pic.w, pic.h)); setRatioSet(false); }} disabled={!ratioSet || !straightened}
                  className="inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-line hover:ring-ink disabled:opacity-50">
                  <Wand2 size={12} aria-hidden="true" /> Shape from the corners
                </button>
              </div>
              <figure className="grid justify-items-center gap-1">
                <span className="grid size-24 place-items-center overflow-hidden rounded-xl bg-ink/80 p-1 text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a preview made here */}
                  {straightened && preview?.key === key ? <img src={preview.url} alt="The map made flat" className="max-h-full max-w-full" />
                    : <span className="text-[11px] leading-tight text-white/75">{straightened ? 'Flattening…' : isWhole(corners) ? 'Drag a corner to start' : 'Corners cross'}</span>}
                </span>
                <figcaption className="text-xs text-muted">Made flat</figcaption>
              </figure>
              <p role="status" className={'col-span-2 text-xs font-bold ' + (!straightened && !isWhole(corners) ? 'text-berry' : 'text-transparent select-none')}>
                The corners cross or are too close together. Put each on its own corner of the map.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => { setCorners([...WHOLE_CORNERS] as Corners); setRatio(clampRatio(pic.w / pic.h)); setRatioSet(false); }} disabled={isWhole(corners)}
                className="rounded-full px-3 py-1.5 text-sm font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink disabled:opacity-50">It&apos;s straight: reset corners</button>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onCancel} className="rounded-full px-4 py-2 text-sm font-bold text-muted hover:text-ink">Cancel</button>
              <button type="button" onClick={goFrame} disabled={!isWhole(corners) && !straightened} className="btn-primary rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">Next: trim and turn</button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">Drag the box&apos;s edges or corners to trim the picture, drag inside it to move it, and turn the map if it&apos;s on its side. Nothing is cut: you can change it again later.</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setTurn((((turn + 270) % 360) as Turn))} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
                <RotateCcw size={15} aria-hidden="true" /> Turn left
              </button>
              <button type="button" onClick={() => setTurn((((turn + 90) % 360) as Turn))} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
                <RotateCw size={15} aria-hidden="true" /> Turn right
              </button>
              <button type="button" onClick={() => { setRect(WHOLE); setTurn(0); }} disabled={!cleanCrop({ ...rect, turn })}
                className="rounded-full px-3 py-1.5 text-sm font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink disabled:opacity-50">Reset</button>
              <span className="ml-auto text-xs text-muted">
                {(() => { const base = straightened ? flatSize(corners, pic.w, pic.h, ratio, MAP_MAX_SIDE) : pic; const s = shownSize({ ...base, crop: cleanCrop({ ...rect, turn }) }); return `Shows ${s.w} × ${s.h}`; })()}
                {straightened ? ' · straightened' : ''}{turn ? ` · turned ${turn}°` : ''}
              </span>
            </div>
            <OutsideNote pins={straightened ? pins.flatMap((p) => { const f = straightener(corners).toFlat(p); return f ? [f] : []; }) : pins} rect={rect} turn={turn} lost={straightened ? pins.length - pins.filter((p) => straightener(corners).toFlat(p) && inside01(straightener(corners).toFlat(p)!)).length : 0} />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setStep('straighten')} className="mr-auto rounded-full px-4 py-2 text-sm font-bold text-muted hover:text-ink">Back</button>
              <button type="button" onClick={onCancel} className="rounded-full px-4 py-2 text-sm font-bold text-muted hover:text-ink">Cancel</button>
              <button type="button" onClick={() => onDone(result())} className="btn-primary rounded-full px-4 py-2 text-sm font-bold">Use this framing</button>
            </div>
          </>
        )}
      </div>
    </Overlay>
  );
}

const inside01 = (p: MapSpot) => p.x >= -0.05 && p.x <= 100.05 && p.y >= -0.05 && p.y <= 100.05;
const ratioWords = (r: number) => (Math.abs(r - 1) < 0.02 ? 'Square' : r > 1 ? `${r.toFixed(2)} times as wide as tall` : `${(1 / r).toFixed(2)} times as tall as wide`);

/** Step 1: the original upload with a handle on each of the map's corners, the outside dimmed. */
function Straighten({ src, pic, room, corners, pins, onCorners, onFail }: {
  src: string; pic: { w: number; h: number }; room: { w: number; h: number }; corners: Corners; pins: MapSpot[];
  onCorners: (c: Corners) => void; onFail: () => void;
}) {
  const scale = Math.min(room.w / pic.w, room.h / pic.h);
  const sw = pic.w * scale, sh = pic.h * scale;
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; i: number; dx: number; dy: number } | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const px = (p: MapSpot) => ({ x: (p.x / 100) * sw, y: (p.y / 100) * sh });
  const set = useCallback((i: number, p: MapSpot) => {
    const next = [...corners] as Corners;
    next[i] = { x: Math.round(Math.min(100, Math.max(0, p.x)) * 10) / 10, y: Math.round(Math.min(100, Math.max(0, p.y)) * 10) / 10 };
    onCorners(next);
  }, [corners, onCorners]);

  const start = (e: React.PointerEvent, i: number) => {
    e.stopPropagation();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer tracks */ }
    const r = box.current!.getBoundingClientRect(), at = px(corners[i]);
    // The handle keeps its distance from the finger, so it doesn't jump.
    drag.current = { id: e.pointerId, i, dx: at.x - (e.clientX - r.left), dy: at.y - (e.clientY - r.top) };
    setHeld(i);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const r = box.current!.getBoundingClientRect();
    set(d.i, { x: ((e.clientX - r.left + d.dx) / sw) * 100, y: ((e.clientY - r.top + d.dy) / sh) * 100 });
  };
  const end = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) { drag.current = null; setHeld(null); } };
  // Arrow keys nudge a corner (Shift: further), for a keyboard.
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const step = e.shiftKey ? 1 : 0.2;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!by) return;
    e.preventDefault();
    set(i, { x: corners[i].x + by[0], y: corners[i].y + by[1] });
  };

  const pts = corners.map(px);
  const quad = pts.map((p) => `${p.x},${p.y}`).join(' ');
  // (The straightener is kept for the same corners, so this is cheap.)
  const good = goodQuad(corners);
  const inQuad = (p: MapSpot) => { if (!good) return true; const f = straightener(corners).toFlat(p); return Boolean(f && inside01(f)); };
  const outside = pins.filter((p) => !inQuad(p)).length;
  const h = held != null ? pts[held] : null;

  return (
    <>
      <div ref={box} data-map-straighten className="relative mx-auto touch-none select-none" style={{ width: sw, height: sh }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl bg-ink">
          {/* eslint-disable-next-line @next/next/no-img-element -- the map being straightened */}
          <img src={src} alt="" draggable={false} onError={onFail} className="absolute inset-0 size-full max-w-none" />
          <svg className="absolute inset-0 size-full" aria-hidden="true">
            <path d={`M0 0H${sw}V${sh}H0Z M${pts.map((p) => `${p.x} ${p.y}`).join(' L')}Z`} fill="rgb(21 23 28 / .55)" fillRule="evenodd" />
            <polygon points={quad} fill="none" stroke="#fff" strokeWidth={3.5} strokeOpacity={0.55} />
            <polygon points={quad} fill="none" stroke="var(--signal)" strokeWidth={2} />
          </svg>
        </div>
        {pins.map((p, i) => {
          const at = px(p);
          const ok = inQuad(p);
          return <span key={i} className={'pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ' + (ok ? 'bg-signal ring-ink' : 'bg-transparent ring-white/70')} style={{ left: at.x, top: at.y }} />;
        })}
        {pts.map((p, i) => (
          <span key={i} role="button" tabIndex={0} aria-roledescription="draggable corner" aria-label={`${CORNER_NAMES[i]} corner of the map, ${Math.round(corners[i].x)}% across, ${Math.round(corners[i].y)}% down. Arrow keys move it.`}
            data-corner={i} onPointerDown={(e) => start(e, i)} onKeyDown={(e) => onKey(e, i)}
            className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center outline-none active:cursor-grabbing [&:focus-visible>span]:ring-4"
            style={{ left: p.x, top: p.y }}>
            <span className={'grid size-5 place-items-center rounded-full bg-signal ring-2 ring-ink shadow-[0_1px_4px_rgb(0_0_0/.5)] ' + (held === i ? 'scale-75 opacity-70' : '')}>
              <span className="size-1 rounded-full bg-ink" />
            </span>
          </span>
        ))}
        {/* The magnifier: above the finger (below it near the top), the picture four times closer, the handle's
            exact spot under the cross. */}
        {h && (
          <div aria-hidden="true" className="pointer-events-none absolute z-10 overflow-hidden rounded-full bg-ink shadow-[0_4px_16px_rgb(0_0_0/.45)] ring-[3px] ring-white"
            style={{
              width: LOUPE, height: LOUPE,
              left: Math.min(sw - LOUPE / 2, Math.max(-LOUPE / 2, h.x - LOUPE / 2)),
              top: h.y - LOUPE - 36 >= -LOUPE / 2 ? h.y - LOUPE - 36 : h.y + 36,
              backgroundImage: `url("${src}")`, backgroundRepeat: 'no-repeat',
              backgroundSize: `${sw * ZOOM}px ${sh * ZOOM}px`, backgroundPosition: `${LOUPE / 2 - h.x * ZOOM}px ${LOUPE / 2 - h.y * ZOOM}px`,
            }}>
            <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-signal shadow-[0_0_0_1px_rgb(21_23_28/.6)]" />
            <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-signal shadow-[0_0_0_1px_rgb(21_23_28/.6)]" />
          </div>
        )}
      </div>
      {outside > 0 && (
        <p role="status" className="mt-3 rounded-xl bg-card-2 px-3 py-2 text-sm">
          {outside} pin{outside === 1 ? ' is' : 's are'} outside the corners, so {outside === 1 ? 'it' : 'they'} won&apos;t show on the straightened map. {outside === 1 ? 'It stays' : 'They stay'} where {outside === 1 ? 'it is' : 'they are'} on the picture.
        </p>
      )}
    </>
  );
}

/** Step 2: the picture (made flat, when straightened) with the framing box over it. */
function Trim({ src, pic, room, rect, turn, pins, onRect, onFail }: {
  src: string; pic: { w: number; h: number }; room: { w: number; h: number }; rect: Rect; turn: Turn; pins: MapSpot[];
  onRect: (r: Rect) => void; onFail: () => void;
}) {
  const drag = useRef<{ id: number; x: number; y: number; from: Rect; l?: 1; r?: 1; t?: 1; b?: 1; all?: true } | null>(null);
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
    onRect(back(moveRect(d.from, dx, dy, d)));
  };
  const end = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) drag.current = null; };
  // Arrow keys move the box (Shift: further), for a keyboard.
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 1;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!by) return;
    e.preventDefault();
    onRect(back(moveRect(shown, by[0], by[1], { all: true })));
  };
  const whole = asCrop(WHOLE, turn);

  return (
    <div data-map-framer className="relative mx-auto touch-none select-none" style={{ width: sw, height: sh }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      {/* The picture, with everything outside the box dimmed. Clipped to the picture; the box and its
          handles sit over it unclipped, so a corner is as easy to grab at the edge as anywhere. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl bg-ink">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- the map being framed
          <img src={src} alt="" draggable={false} onError={onFail} className="absolute max-w-none"
            style={{ left: (sw - pic.w * scale) / 2, top: (sh - pic.h * scale) / 2, width: pic.w * scale, height: pic.h * scale,
              transform: turn ? `rotate(${turn}deg)` : undefined }} />
        ) : <span className="absolute inset-0 grid place-items-center text-sm text-white/70">Flattening…</span>}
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
  );
}

function OutsideNote({ pins, rect, turn, lost }: { pins: MapSpot[]; rect: Rect; turn: Turn; lost: number }) {
  const outside = lost + pins.filter((p) => inside01(p) && !toShown(p, asCrop(rect, turn))).length;
  if (!outside) return null;
  return (
    <p role="status" className="rounded-xl bg-card-2 px-3 py-2 text-sm">
      {outside} pin{outside === 1 ? ' is' : 's are'} outside the box. {outside === 1 ? 'It stays' : 'They stay'} where {outside === 1 ? 'it is' : 'they are'} on the picture, just hidden until the box takes {outside === 1 ? 'it' : 'them'} in again.
    </p>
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
