import type { CSSProperties, ReactNode } from 'react';
import { PIECE_MASK, PIECE_PATH, PIECE_SPOT, PIECE_VIEWBOX as V, SNAP_PATHS } from '@/lib/piece';
import { CUTOUT_WORD_FROM, PIECE_CUTOUT_PATH, PIECE_CUTOUT_SMALL_PATH } from '@/lib/piece-cutout';
import { PIXEL_PIECES } from '@/lib/piece-pixel';
import { frameStyle, type Frame } from '@/lib/framing';

// The Village piece, the one shape of the brand (rules in CLAUDE.md, "Brand rules").
// Works in server and client components: no hooks, no clip masks, no ids.

const VIEWBOX = `${V.x} ${V.y} ${V.width} ${V.height}`;
const ASPECT = V.height / V.width;

/** The split look for things not built yet (and loading). */
export const GLITCH = { pink: '#ff2bd6', violet: '#8b3dff' } as const;

// Pictures from our own storage are served shrunk to the piece by Next's optimizer, so they stay
// sharp at small sizes (next.config.ts allows only that storage). Widths must be ones Next makes:
// its default image and device sizes. Kept pure, so pieces render anywhere.
const STORAGE = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/`;
const WIDTHS = [32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];
const widthFor = (px: number) => WIDTHS.find((w) => w >= px) ?? WIDTHS[WIDTHS.length - 1];
const optimized = (src: string, w: number) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`;

/** A shrunk copy, `px` wide or the next size up, of a picture in our own storage; null for any other picture. */
export const optimizedPicture = (src: string, px: number) => (process.env.NEXT_PUBLIC_SUPABASE_URL && src.startsWith(STORAGE) ? optimized(src, widthFor(px)) : null);

/** The picture's sources at a piece's width: a shrunk copy (and a sharper one for 2x screens) for
 *  our own storage, else the address as it is. A picture covers the piece, so it asks a little wider. */
export function pieceImage(src: string, size: number | 'fill'): { src: string; srcSet?: string } {
  if (size === 'fill' || !process.env.NEXT_PUBLIC_SUPABASE_URL || !src.startsWith(STORAGE)) return { src };
  const one = widthFor(size * 1.25), two = widthFor(size * 2.5);
  return { src: optimized(src, one), srcSet: `${optimized(src, one)} 1x, ${optimized(src, two)} 2x` };
}

/** Fetches a piece's picture ahead of time, at the size it will be drawn so it's already
 *  there when the piece appears (a card about to open). The browser keeps it; asking twice costs nothing. */
const warmed = new Set<string>();
export function preloadPiece(image: string | undefined, size: number) {
  if (!image || typeof window === 'undefined') return;
  const { src, srcSet } = pieceImage(image, size);
  if (warmed.has(src)) return;
  warmed.add(src);
  const img = new Image();
  img.decoding = 'async';
  // The same sources as the piece's own <img>, so the browser picks the same one for this screen.
  if (srcSet) img.srcset = srcSet;
  img.src = src;
}

/** The pixel grid for a piece of this width (Pixel skin, docs/skins.md): coarser when small, so a pixel stays about
 *  two screen pixels or more. */
const pixelGrid = (size: number | 'fill') => PIXEL_PIECES[size === 'fill' ? 24 : size < 40 ? 16 : size < 100 ? 24 : 32];

/** The pixel piece at each grid as CSS masks, for pictures: the game app sets them as --piece-mask-pixel-16 and so
 *  on (GameShade), and the Pixel skin turns them on (globals.css). Elsewhere a picture takes the clean shape. */
export const PIXEL_MASKS = Object.fromEntries(Object.values(PIXEL_PIECES).map((p) => [`--piece-mask-pixel-${p.cols}`,
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX}"><path transform="${p.transform}" d="${p.path}"/></svg>`)}")`]));
const maskFor = (cols: number) => `var(--piece-mask-skin-${cols}, ${PIECE_MASK})`;

/** How tall a piece of this width is. */
export const pieceHeight = (size: number) => Math.round(size * ASPECT * 10) / 10;

/** How a thing that can be held is cut (src/lib/gem-cut.ts): the light on it is a picture in the stylesheet (`.gem-cut`, `.tile-cut`). */
export type Cut = 'rest' | 'on' | 'pale';

/**
 * One piece. It only ever scales: `size` is its width in pixels, or 'fill' to take the
 * width of its box (in a grid cell, say).
 * - Solid (the default) is something built, in `color`.
 * - `outline` is a slot nobody has filled yet: an `ink` line with pink and violet copies.
 * - `image` fills the piece with a picture, cut to its shape: map pins, games' covers, framing. An entry in a list or on a card is an
 *   EntryPiece (EntryPiece.tsx), which shows its picture whole.
 * Children (short initials or a symbol) sit in the middle of the body. Names belong under
 * the piece, not in it.
 * A solid piece is never blank: with no children and no picture, "village" is cut out of it
 * (a lone "v" under 64px), so the letters show whatever is behind.
 * In the Pixel skin (docs/skins.md) the same piece is drawn on a pixel grid: both are in the page, and the skin's
 * styles show one (px-hide, px-only), so pieces need no idea which skin is on. In the Fantasy skin
 * (docs/skins-fantasy.md) a solid piece is cut as a gem: facets drawn over it (fx-only) and a glow in its color.
 */
export function Piece({ size, color = 'var(--ink)', outline = false, glitch = false, snap = false, ink = 'var(--ink)', image, frame, label, cut, className = '', style, children }: {
  size: number | 'fill';
  color?: string;
  outline?: boolean;
  /** A solid piece with yellow and violet copies peeking out: the loud, hype version (the banner logo). */
  glitch?: boolean;
  /** Play the snap as it appears: the slice slides into place (a tick, something shipping). */
  snap?: boolean;
  ink?: string;
  image?: string;
  /** How the picture sits in the shape (src/lib/framing.ts). None: centered, filling the piece. */
  frame?: Frame;
  /** Cut like a gem: something to hold (docs/blocks/my-play.md). `on`: it's marked. `pale`: an empty place for one. */
  cut?: Cut;
  /** Read out instead of the picture, when the piece means something on its own. */
  label?: string;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const fill = size === 'fill';
  const cutout = !outline && !image && children == null;
  const d = !cutout ? PIECE_PATH : fill || size >= CUTOUT_WORD_FROM ? PIECE_CUTOUT_PATH : PIECE_CUTOUT_SMALL_PATH;
  const snapStyle = snap && !cutout
    ? { '--slice-from': `path('${SNAP_PATHS.from}')`, '--slice-over': `path('${SNAP_PATHS.over}')`, '--slice-to': `path('${d}')` } as CSSProperties
    : undefined;
  const unit = V.width / (fill ? 80 : size); // piece units per pixel ('fill' assumes about 80px)
  const line = fill ? 2 : Math.min(4, Math.max(1.5, size / 36)); // outline thickness in pixels
  const nudge = line * 0.9 * unit;
  const px = pixelGrid(size);
  const pd = cutout ? px.cutout : px.path;
  const pxSnap = snap && !cutout
    ? { '--slice-from': `path('${px.from}')`, '--slice-over': `path('${px.over}')`, '--slice-to': `path('${pd}')` } as CSSProperties
    : undefined;
  const box: CSSProperties = fill
    ? { width: '100%', aspectRatio: `${V.width} / ${V.height}`, containerType: 'inline-size' }
    : { width: size, height: pieceHeight(size) };
  // For skins that light a solid piece in its own color (Fantasy's glow).
  const gem = outline ? undefined : { '--piece-color': color, '--piece-w': `${fill ? 80 : size}px` } as CSSProperties;
  return (
    <span role={label ? 'img' : undefined} aria-label={label} data-cut={cut} className={`piece ${outline ? '' : 'piece-solid '}relative inline-block shrink-0 align-middle ${className}`}
      style={{ ...box, ...gem, ...style }}>
      <svg viewBox={VIEWBOX} width="100%" height="100%" aria-hidden="true" className="absolute inset-0 overflow-visible">
        <g className="px-hide">
        {outline ? (
          <g fill="none" strokeWidth={line * unit} strokeLinejoin="round">
            <path d={d} stroke={GLITCH.violet} transform={`translate(${-nudge} ${nudge / 3})`} />
            <path d={d} stroke={GLITCH.pink} transform={`translate(${nudge} ${-nudge / 3})`} />
            <path d={d} stroke={ink} />
          </g>
        ) : (
          <>
            {glitch && (
              <>
                <path d={d} fill={GLITCH.violet} transform={`translate(${-nudge * 1.4} ${nudge / 2})`} />
                <path d={d} fill="var(--signal)" transform={`translate(${nudge * 1.4} ${-nudge / 2})`} />
              </>
            )}
            <path d={d} fill={color} className={snapStyle ? 'slice-snap' : undefined} style={snapStyle} />
          </>
        )}
        </g>
        {/* The pixel piece: the split outline is a one-pixel line with its copies one pixel to each side. */}
        <g className="px-only" transform={px.transform}>
          {outline ? (
            <g fill="none" strokeWidth={1} strokeLinejoin="miter">
              <path d={pd} stroke={GLITCH.violet} transform="translate(-1 0)" />
              <path d={pd} stroke={GLITCH.pink} transform="translate(1 0)" />
              <path d={pd} stroke={ink} />
            </g>
          ) : (
            <>
              {glitch && (
                <>
                  <path d={pd} fill={GLITCH.violet} transform="translate(-1 0)" />
                  <path d={pd} fill="var(--signal)" transform="translate(1 0)" />
                </>
              )}
              <path d={pd} fill={color} className={pxSnap ? 'px-snap' : undefined} style={pxSnap} />
            </>
          )}
        </g>
      </svg>
      {image && !frame && (
        // eslint-disable-next-line @next/next/no-img-element -- community pictures, sized small
        <img {...pieceImage(image, size)} alt="" decoding="async" loading={size !== 'fill' && size <= 64 ? 'lazy' : undefined} className="absolute inset-0 size-full object-cover"
          style={{ maskImage: maskFor(px.cols), WebkitMaskImage: maskFor(px.cols), maskSize: '100% 100%', WebkitMaskSize: '100% 100%' }} />
      )}
      {image && frame && (
        // Framed: the shape clips a box, and the picture sits in it where its framing says, so the same
        // framing suits every skin's shape (the focal point stays in the middle).
        <span className="piece-frame absolute inset-0 overflow-hidden"
          style={{ maskImage: maskFor(px.cols), WebkitMaskImage: maskFor(px.cols), maskSize: '100% 100%', WebkitMaskSize: '100% 100%' }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- community pictures, sized small */}
          <img {...pieceImage(image, typeof size === 'number' ? Math.round(size * Math.max(1, frame.zoom)) : size)} alt="" decoding="async" draggable={false}
            loading={size !== 'fill' && size <= 64 ? 'lazy' : undefined} style={frameStyle(frame, V.width / V.height)} />
        </span>
      )}
      {/* The Fantasy skin's gem facets, cut to the piece's shape by its stylesheet. */}
      {!outline && !image && !cutout && <span aria-hidden="true" className="fx-only piece-gem pointer-events-none absolute inset-0" />}
      {cut && !outline && <span aria-hidden="true" className="gem-cut pointer-events-none absolute inset-0" />}
      {children != null && (
        <span aria-hidden={label ? true : undefined}
          className="piece-label absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center whitespace-nowrap font-extrabold leading-none"
          style={{ left: `${PIECE_SPOT.x * 100}%`, top: `${PIECE_SPOT.y * 100}%`, fontSize: fill ? '19cqw' : Math.round(size * 0.19), color: outline ? ink : cut === 'pale' ? 'var(--pale-ink)' : '#fff' }}>
          {children}
        </span>
      )}
    </span>
  );
}
