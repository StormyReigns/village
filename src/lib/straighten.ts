// Making a map's flat copy (docs/blocks/world.md, "Straightening, labels and zones"): the four-sided shape
// between the corners a Builder placed is drawn out into a rectangle, pixel by pixel, in the browser. Done once
// when the map is saved (and small, for the framing view's preview), never on every visit: every screen, share
// picture and "Copy as image" then shows an ordinary picture, sharp on a phone. The math is in world-map.ts.

import type { MapSpot } from '../data/pages/types.ts';
import { flatSize, squareToQuad } from './world-map.ts';

export interface Source { data: Uint8ClampedArray; w: number; h: number }

/** A picture's pixels, drawn at most `max` pixels on its longer side. Pictures from our storage allow this. */
export async function loadSource(src: string, max = 4096): Promise<Source> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.src = src;
  await img.decode();
  const nw = img.naturalWidth || 1600, nh = img.naturalHeight || 1100;
  const k = Math.min(1, max / Math.max(nw, nh));
  const w = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return { data: ctx.getImageData(0, 0, w, h).data, w, h };
}

const tick = () => new Promise<void>((done) => setTimeout(done, 0));

/**
 * The flat copy: for each pixel of a W × H rectangle, the spot it comes from inside the corners (in percent
 * of the source), read smoothly between the four nearest pixels. Works through the rows a few at a time so
 * the page stays responsive, saying how far it's got.
 */
export async function warp(src: Source, corners: readonly MapSpot[], W: number, H: number, onProgress?: (done: number) => void): Promise<HTMLCanvasElement> {
  const m = squareToQuad(corners.map((p) => ({ x: (p.x / 100) * src.w, y: (p.y / 100) * src.h })));
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const o = img.data, s = src.data, sw = src.w, sh = src.h;
  let last = performance.now();
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    // Along a row the transform's three parts change by a fixed step.
    let nx = m[0] * (0.5 / W) + m[1] * v + m[2], ny = m[3] * (0.5 / W) + m[4] * v + m[5], d = m[6] * (0.5 / W) + m[7] * v + m[8];
    const sx = m[0] / W, sy = m[3] / W, sd = m[6] / W;
    let i = y * W * 4;
    for (let x = 0; x < W; x++, nx += sx, ny += sy, d += sd, i += 4) {
      const fx = nx / d - 0.5, fy = ny / d - 0.5;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const ax = fx - x0, ay = fy - y0;
      const xa = x0 < 0 ? 0 : x0 >= sw ? sw - 1 : x0, xb = x0 + 1 < 0 ? 0 : x0 + 1 >= sw ? sw - 1 : x0 + 1;
      const ya = y0 < 0 ? 0 : y0 >= sh ? sh - 1 : y0, yb = y0 + 1 < 0 ? 0 : y0 + 1 >= sh ? sh - 1 : y0 + 1;
      const p00 = (ya * sw + xa) * 4, p10 = (ya * sw + xb) * 4, p01 = (yb * sw + xa) * 4, p11 = (yb * sw + xb) * 4;
      const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
      o[i] = s[p00] * w00 + s[p10] * w10 + s[p01] * w01 + s[p11] * w11;
      o[i + 1] = s[p00 + 1] * w00 + s[p10 + 1] * w10 + s[p01 + 1] * w01 + s[p11 + 1] * w11;
      o[i + 2] = s[p00 + 2] * w00 + s[p10 + 2] * w10 + s[p01 + 2] * w01 + s[p11 + 2] * w11;
      o[i + 3] = s[p00 + 3] * w00 + s[p10 + 3] * w10 + s[p01 + 3] * w01 + s[p11 + 3] * w11;
    }
    if (performance.now() - last > 40) { onProgress?.(y / H); await tick(); last = performance.now(); }
  }
  ctx.putImageData(img, 0, 0);
  onProgress?.(1);
  return out;
}

/** The flat copy as a picture to upload: WebP (JPEG where a browser can't make WebP), under `limit` bytes. */
export async function toPicture(canvas: HTMLCanvasElement, limit = 5 * 1024 * 1024): Promise<{ blob: Blob; type: string; ext: string } | null> {
  const encode = (as: string, q: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, as, q));
  for (const q of [0.9, 0.82, 0.72, 0.6]) {
    let b = await encode('image/webp', q);
    if (b?.type !== 'image/webp') b = await encode('image/jpeg', q);
    if (b && (b.type === 'image/webp' || b.type === 'image/jpeg') && b.size <= limit) return { blob: b, type: b.type, ext: b.type === 'image/webp' ? 'webp' : 'jpg' };
  }
  return null;
}

/** The full-size flat copy of a map picture, as a picture ready to upload, and its size. */
export async function flatten(src: string, corners: readonly MapSpot[], ratio: number, max: number, onProgress?: (done: number) => void): Promise<{ blob: Blob; type: string; ext: string; w: number; h: number } | string> {
  let source: Source;
  try { source = await loadSource(src, max); } catch { return "Couldn't read the picture to straighten it. Try again in a moment."; }
  const size = flatSize(corners, source.w, source.h, ratio, max);
  const canvas = await warp(source, corners, size.w, size.h, onProgress);
  const pic = await toPicture(canvas);
  if (!pic) return 'The straightened map came out too big to save. Trim the corners in a little and try again.';
  return { ...pic, w: size.w, h: size.h };
}
