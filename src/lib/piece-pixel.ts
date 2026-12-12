// Made by scripts/build-pixel-piece.ts: the piece on a pixel grid for the Pixel skin (docs/skins.md), at three
// grid widths. Paths are in cell units; `transform` puts them on the piece's view box. Don't edit by hand; rerun the
// script.

export interface PixelPiece {
  cols: number;
  rows: number;
  transform: string;
  /** The silhouette. */
  path: string;
  /** With a pixel "v" cut out, for pieces with nothing on them. */
  cutout: string;
  /** The snap's frames: the slice band slid out, then a little past home. */
  from: string;
  over: string;
}

export const PIXEL_PIECES: Record<16 | 24 | 32, PixelPiece> = {
  16: {
    cols: 16,
    rows: 15,
    transform: 'translate(30 3.72) scale(106.44)',
    path: 'M3 1h10v1h2v6h1v3h-1v1h-2v1h-3v1h-5v-1h-2v-1h-2v-1h-1v-3h1v-6h2z',
    cutout: 'M3 1h10v1h2v6h1v3h-1v1h-2v1h-3v1h-5v-1h-2v-1h-2v-1h-1v-3h1v-6h2zM8 7h-1v2h1v1h1v-1h1v-2h-1v2h-1z',
    from: 'M3 1h10v1h2v6h1v3h-1v1h-2v1h-3v1h-5v-1h-2v-1h-2v-1h-1v-2h1v-7h2z',
    over: 'M3 1h10v1h2v7h1v2h-1v1h-2v1h-3v1h-5v-1h-2v-1h-2v-1h-1v-3h1v-6h2z',
  },
  24: {
    cols: 24,
    rows: 22,
    transform: 'translate(30 21.46) scale(70.96)',
    path: 'M5 1h3v1h3v-1h8v1h2v1h1v1h1v5h-3v1h1v1h2v1h1v4h-1v1h-2v1h-1v1h-4v1h-2v1h-1v1h-2v-1h-2v-1h-2v-1h-2v-1h-2v-1h-2v-1h-1v-4h1v-1h2v-1h-1v-1h-1v-5h1v-1h1v-1h2z',
    cutout: 'M5 1h3v1h3v-1h8v1h2v1h1v1h1v5h-3v1h1v1h2v1h1v4h-1v1h-2v1h-1v1h-4v1h-2v1h-1v1h-2v-1h-2v-1h-2v-1h-2v-1h-2v-1h-2v-1h-1v-4h1v-1h2v-1h-1v-1h-1v-5h1v-1h1v-1h2zM11 10h-1v2h1v1h1v1h1v-1h1v-1h1v-2h-1v2h-1v1h-1v-1h-1z',
    from: 'M5 1h3v1h3v-1h8v1h2v1h1v1h1v5h-3v1h1v1h2v1h1v4h-1v1h-2v1h-1v1h-4v1h-2v1h-1v1h-2v-1h-2v-1h-2v-1h-2v-1h-2v-1h-2v-1h-1v-2h2v-2h-1v-1h2v-1h-1v-1h-1v-5h1v-1h1v-1h2z',
    over: 'M5 1h3v1h3v-1h8v1h2v1h1v1h1v5h-3v1h1v1h2v3h1v2h-1v1h-2v1h-1v1h-4v1h-2v1h-1v1h-2v-1h-2v-1h-2v-1h-2v-1h-2v-1h-2v-1h-1v-4h1v-1h2v-1h-1v-1h-1v-5h1v-1h1v-1h2z',
  },
  32: {
    cols: 32,
    rows: 29,
    transform: 'translate(30 30.33) scale(53.22)',
    path: 'M14 0h2v1h4v1h2v-1h3v1h2v1h2v1h1v4h1v3h-1v1h-3v2h4v3h1v4h-1v1h-1v1h-2v1h-2v1h-4v1h-2v1h-1v1h-2v1h-3v-1h-2v-1h-1v-1h-2v-1h-2v-1h-3v-1h-2v-1h-1v-1h-1v-4h1v-3h4v-2h-3v-1h-1v-3h1v-4h1v-1h2v-1h2v-1h3v1h2v1h2z',
    cutout: 'M14 0h2v1h4v1h2v-1h3v1h2v1h2v1h1v4h1v3h-1v1h-3v2h4v3h1v4h-1v1h-1v1h-2v1h-2v1h-4v1h-2v1h-1v1h-2v1h-3v-1h-2v-1h-1v-1h-2v-1h-2v-1h-3v-1h-2v-1h-1v-1h-1v-4h1v-3h4v-2h-3v-1h-1v-3h1v-4h1v-1h2v-1h2v-1h3v1h2v1h2zM13 14v2h1v1h1v1h3v-1h1v-1h1v-2h-2v2h-1v1h-1v-1h-1v-2z',
    from: 'M14 0h2v1h4v1h2v-1h3v1h2v1h2v1h1v4h1v3h-1v1h-3v2h4v2h1v5h-1v1h-1v1h-2v1h-2v1h-4v1h-2v1h-1v1h-2v1h-3v-1h-2v-1h-1v-1h-2v-1h-2v-1h-3v-1h-2v-1h-1v-1h-1v-3h2v-1h1v-1h-2v-2h4v-2h-3v-1h-1v-3h1v-4h1v-1h2v-1h2v-1h3v1h2v1h2z',
    over: 'M14 0h2v1h4v1h2v-1h3v1h2v1h2v1h1v4h1v3h-1v1h-3v2h4v2h-1v1h1v1h1v3h-1v1h-1v1h-2v1h-2v1h-4v1h-2v1h-1v1h-2v1h-3v-1h-2v-1h-1v-1h-2v-1h-2v-1h-3v-1h-2v-1h-1v-1h-1v-5h1v-2h4v-2h-3v-1h-1v-3h1v-4h1v-1h2v-1h2v-1h3v1h2v1h2z',
  },
};
