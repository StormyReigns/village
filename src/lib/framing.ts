// How an entry's picture sits in its shape (docs/workshop.md, "Framing a picture"): kept as settings
// beside the original upload, never as a recropped file, so it can be changed any time and suits any
// skin's shape. The picture's focal point (x, y: percent across and down the picture) sits at the
// middle of the shape, at a zoom and turned by `rotate` degrees around that point. `cover` fills the
// shape; `contain` shows the whole picture inside it with room around. `ar` is the picture's width
// over its height, so the size can be worked out before the picture loads.
// An entry with no framing shows its picture centered and filling the shape, as before.

export type Fit = 'cover' | 'contain';
export interface Frame { x: number; y: number; zoom: number; rotate: number; fit: Fit; ar: number }

/** Centered, filling the shape: what every picture without framing shows. */
export const CENTERED = { x: 50, y: 50, zoom: 1, rotate: 0, fit: 'cover' as Fit };
/** "Fit whole image" starts a little inside the shape, so its notched edge doesn't clip the corners. */
export const CONTAIN_ZOOM = 0.82;

const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);

/** Framing as saved: numbers kept to sensible ranges, or undefined for "centered" (nothing to keep). */
export function cleanFrame(f: unknown): Frame | undefined {
  if (!f || typeof f !== 'object') return undefined;
  const o = f as Record<string, unknown>;
  const ar = num(o.ar, 0.05, 20);
  if (ar === null) return undefined;
  const frame: Frame = {
    x: Math.round((num(o.x, 0, 100) ?? 50) * 10) / 10,
    y: Math.round((num(o.y, 0, 100) ?? 50) * 10) / 10,
    zoom: Math.round((num(o.zoom, 0.2, 5) ?? 1) * 100) / 100,
    rotate: Math.round(num(o.rotate, -180, 180) ?? 0),
    fit: o.fit === 'contain' ? 'contain' : 'cover',
    ar: Math.round(ar * 1000) / 1000,
  };
  const centered = frame.x === 50 && frame.y === 50 && frame.zoom === 1 && frame.rotate === 0 && frame.fit === 'cover';
  return centered ? undefined : frame;
}

/** Where the picture goes in a box of this width over height, in percent of the box. */
export function frameBox(f: Frame, boxAspect: number) {
  const wider = f.ar > boxAspect;
  const fillWidth = f.fit === 'cover' ? !wider : wider;
  const w = (fillWidth ? 100 : (100 * f.ar) / boxAspect) * f.zoom;
  const h = (fillWidth ? (100 * boxAspect) / f.ar : 100) * f.zoom;
  return { left: 50 - (w * f.x) / 100, top: 50 - (h * f.y) / 100, width: w, height: h };
}

/** The picture's style inside its box (the box clips it to the shape). */
export function frameStyle(f: Frame, boxAspect: number) {
  const b = frameBox(f, boxAspect);
  return {
    position: 'absolute' as const,
    left: `${b.left}%`, top: `${b.top}%`, width: `${b.width}%`, height: `${b.height}%`,
    maxWidth: 'none', objectFit: 'fill' as const,
    transform: f.rotate ? `rotate(${f.rotate}deg)` : undefined,
    transformOrigin: `${f.x}% ${f.y}%`,
  };
}

/**
 * How much a picture shown whole shrinks so that, turned the way its framing turns it, no corner leaves its box (Build 72: lists and
 * cards show it whole, so of the framing only the turn counts there). The picture is already fitted in the box (object-contain).
 */
export function turnedScale(rotate: number, ar: number, boxAspect: number): number {
  const w = Math.min(boxAspect, ar), h = w / ar; // the fitted picture, in box heights
  const r = (rotate * Math.PI) / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  return Math.min(boxAspect / (w * c + h * s), 1 / (w * s + h * c));
}

/**
 * Moves the focal point for a drag of (dx, dy) pixels on a box `boxWidth` pixels wide: the picture
 * follows the finger, also when it's turned.
 */
export function dragFrame(f: Frame, dx: number, dy: number, boxWidth: number, boxAspect: number): Frame {
  const b = frameBox(f, boxAspect);
  const wPx = (b.width / 100) * boxWidth;
  const hPx = (b.height / 100) * (boxWidth / boxAspect);
  const r = (-f.rotate * Math.PI) / 180;
  const ux = dx * Math.cos(r) - dy * Math.sin(r);
  const uy = dx * Math.sin(r) + dy * Math.cos(r);
  return { ...f, x: Math.min(100, Math.max(0, f.x - (ux / wPx) * 100)), y: Math.min(100, Math.max(0, f.y - (uy / hPx) * 100)) };
}
