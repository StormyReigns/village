import type { ComponentProps, CSSProperties } from 'react';
import { Piece, pieceHeight, pieceImage } from '@/components/Piece';
import { PIECE_VIEWBOX as V } from '@/lib/piece';
import { turnedScale } from '@/lib/framing';

const ASPECT = V.width / V.height;

/** How wide a square icon's bevel is (px): 3 on a list's, 4.5 on a big one. */
export const bevelOf = (size: number) => Math.min(6, Math.max(2.5, Math.round(size * 0.16) / 2));

/**
 * An entry in a list or on a card (Build 72; Matt, on a picture cut to a solid hexagon: "This looks bad"). One with a picture shows
 * it whole, on a pale tile of its Page's color; one without is the solid piece with its symbol or initials, as ever. The tile takes
 * exactly a piece's box, so the two line up and either can stand in for the other. The same props as Piece. `tile`: the pale tile
 * behind a piece too, where most of what's around it has pictures. Map pins, share pictures, games' covers and the logo stay a Piece.
 */
export function EntryPiece({ tile = false, ...piece }: ComponentProps<typeof Piece> & { tile?: boolean }) {
  const { size, color = 'var(--ink)', image, frame, label, outline, cut, className = '', style } = piece;
  const whole = image && !outline;
  if (!whole && !tile) return <Piece {...piece} />;
  const fill = size === 'fill';
  const box = {
    ...(fill ? { width: '100%', aspectRatio: `${V.width} / ${V.height}` } : { width: size, height: pieceHeight(size) }),
    '--tile-color': color, '--tile-corner': `${fill ? 14 : Math.max(5, Math.round(size * 0.2))}px`,
    ...(cut ? { '--bevel': `${fill ? 5 : bevelOf(size)}px` } : {}), ...style,
  } as CSSProperties & Record<`--${string}`, string>;
  const turn = whole && frame?.rotate ? `rotate(${frame.rotate}deg) scale(${turnedScale(frame.rotate, frame.ar, ASPECT)})` : undefined;
  return (
    <span role={label ? 'img' : undefined} aria-label={label} data-whole={whole ? '' : undefined} data-cut={whole ? cut : undefined} className={'entry-tile relative inline-grid shrink-0 place-items-center overflow-hidden align-middle ' + className} style={box}>
      {whole ? (
        // eslint-disable-next-line @next/next/no-img-element -- community pictures, sized small
        <img {...pieceImage(image, fill ? 80 : size)} alt="" decoding="async" loading={fill || size <= 64 ? 'lazy' : undefined} draggable={false}
          className="absolute inset-[5%] size-[90%] object-contain" style={turn ? { transform: turn } : undefined} />
      ) : <span className="grid w-[76%]"><Piece {...piece} size={fill ? 'fill' : Math.round(size * 0.76)} label={undefined} className="" style={undefined} /></span>}
      {whole && cut && <span aria-hidden="true" className="tile-cut pointer-events-none absolute inset-0" />}
    </span>
  );
}
