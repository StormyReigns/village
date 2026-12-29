// Made by scripts/build-pixel-piece.ts: the piece on a pixel grid for the Pixel skin (docs/skins.md), at three
// grids (cols: how many pixels to 1703 units, not the outline's own width). Paths are in cell units; `transform` puts them on the piece's view box. Don't edit by hand; rerun the
// script.

export interface PixelPiece {
  cols: number;
  rows: number;
  transform: string;
  /** The outline. */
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
    transform: 'translate(194.16 6.72) scale(106.44)',
    path: 'M5 0h3v1h1v1h2v1h1v1h1v7h-1v1h-1v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-1v-1h-1v-7h1v-1h1v-1h2v-1h1z',
    cutout: 'M5 0h3v1h1v1h2v1h1v1h1v7h-1v1h-1v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-1v-1h-1v-7h1v-1h1v-1h2v-1h1zM6 6h-1v2h1v1h1v-1h1v-2h-1v2h-1z',
    from: 'M5 0h3v1h1v1h2v1h1v1h1v7h-1v1h-1v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-1v-1h-1v-2h1v-2h-1v-3h1v-1h1v-1h2v-1h1z',
    over: 'M5 0h3v1h1v1h2v1h1v1h1v3h-1v2h1v2h-1v1h-1v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-1v-1h-1v-7h1v-1h1v-1h2v-1h1z',
  },
  24: {
    cols: 24,
    rows: 22,
    transform: 'translate(211.9 24.46) scale(70.96)',
    path: 'M8 0h3v1h1v1h2v1h2v1h1v1h2v12h-2v1h-1v1h-2v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-2v-1h-1v-1h-2v-12h2v-1h1v-1h2v-1h2v-1h1z',
    cutout: 'M8 0h3v1h1v1h2v1h2v1h1v1h2v12h-2v1h-1v1h-2v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-2v-1h-1v-1h-2v-12h2v-1h1v-1h2v-1h2v-1h1zM8 9h-1v2h1v1h1v1h1v-1h1v-1h1v-2h-1v2h-1v1h-1v-1h-1z',
    from: 'M8 0h3v1h1v1h2v1h2v1h1v1h2v12h-2v1h-1v1h-2v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-2v-1h-1v-1h-2v-4h2v-2h-2v-6h2v-1h1v-1h2v-1h2v-1h1z',
    over: 'M8 0h3v1h1v1h2v1h2v1h1v1h2v6h-1v2h1v4h-2v1h-1v1h-2v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-2v-1h-1v-1h-2v-12h2v-1h1v-1h2v-1h2v-1h1z',
  },
  32: {
    cols: 32,
    rows: 29,
    transform: 'translate(220.77 33.33) scale(53.22)',
    path: 'M11 0h3v1h1v1h2v1h2v1h2v1h1v1h2v1h1v15h-1v1h-2v1h-1v1h-2v1h-2v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-2v-1h-2v-1h-1v-1h-2v-1h-1v-15h1v-1h2v-1h1v-1h2v-1h2v-1h2v-1h1z',
    cutout: 'M11 0h3v1h1v1h2v1h2v1h2v1h1v1h2v1h1v15h-1v1h-2v1h-1v1h-2v1h-2v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-2v-1h-2v-1h-1v-1h-2v-1h-1v-15h1v-1h2v-1h1v-1h2v-1h2v-1h2v-1h1zM9 13v2h1v1h1v1h3v-1h1v-1h1v-2h-2v2h-1v1h-1v-1h-1v-2z',
    from: 'M11 0h3v1h1v1h2v1h2v1h2v1h1v1h2v1h1v15h-1v1h-2v1h-1v1h-2v1h-2v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-2v-1h-2v-1h-1v-1h-2v-1h-1v-5h2v-3h-2v-7h1v-1h2v-1h1v-1h2v-1h2v-1h2v-1h1z',
    over: 'M11 0h3v1h1v1h2v1h2v1h2v1h1v1h2v1h1v7h-1v3h1v5h-1v1h-2v1h-1v1h-2v1h-2v1h-2v1h-1v1h-3v-1h-1v-1h-2v-1h-2v-1h-2v-1h-1v-1h-2v-1h-1v-15h1v-1h2v-1h1v-1h2v-1h2v-1h2v-1h1z',
  },
};
