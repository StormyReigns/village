import type { PieceLook } from '@/lib/home';
import { Piece } from '@/components/Piece';
import { BlockIcon } from '@/components/Icon';

/** An entry's piece: its picture, else its group symbol, else its initials, in its Page's color. */
export function PeekPiece({ look, size }: { look: PieceLook; size: number }) {
  return (
    <Piece size={size} color={look.color} image={look.image}>
      {look.image ? null : look.symbol ? <BlockIcon name={look.symbol} size={Math.round(size * 0.24)} strokeWidth={2.4} /> : look.initials}
    </Piece>
  );
}
