// Village's one shape: a pointy-top hexagon, the logo's gem (public/brand/header-mark.svg, Build 54, 2026-12-28; before that
// the old logo's silhouette). Everything with Village's outline comes from `hexagon` here: every entry, the nav's gems,
// picture frames, map pins, share pictures, the front page's game gems. The logo files have the same proportions (piece.test.ts).
// Nothing else draws its own. A piece is one plain outline, with no clip masks, so it draws the same in the app, in share
// images and in icons. With nothing on it, it shows "village" cut out of it (`piece-cutout.ts`, made by
// `scripts/build-cutout.ts`).

export type Point = [number, number];

/** The hexagon around a middle point, `r` from the middle to a corner: clockwise from the top. */
export const hexagon = (cx: number, cy: number, r: number): Point[] => {
  const w = (r * Math.sqrt(3)) / 2;
  return [[cx, cy - r], [cx + w, cy - r / 2], [cx + w, cy + r / 2], [cx, cy + r], [cx - w, cy + r / 2], [cx - w, cy - r / 2]];
};

/** The piece's middle. Its box kept the old silhouette's size (1772 by 1610), so nothing on a page moved. */
const MIDDLE: Point = [886, 805];

/** The piece's outline, as tall as its box allows. */
export const OUTLINE: Point[] = hexagon(...MIDDLE, 780);

/** The hexagon with a little room around it for an outline's stroke. */
export const PIECE_VIEWBOX = { x: 0, y: 0, width: 1772, height: 1610 } as const;

/**
 * Where initials or a symbol go: its middle, as fractions of the view box.
 */
export const PIECE_SPOT = { x: MIDDLE[0] / PIECE_VIEWBOX.width, y: MIDDLE[1] / PIECE_VIEWBOX.height } as const;

/** The slice for the snap: this band slides back into place when a piece turns solid. */
export const SLICE = { top: 805, bottom: 945, shift: 120 } as const;

/**
 * Slide one band of an outline sideways. Every point inside the band moves right; where an
 * edge crosses the band's top or bottom, the outline takes a small sideways step. Filled
 * with the default rule, the result looks exactly like the band was cut out and slid.
 */
export function slideBand(outline: Point[], band: { top: number; bottom: number; shift: number } = SLICE): Point[] {
  const zone = (y: number) => (y < band.top ? 0 : y < band.bottom ? 1 : 2);
  const dx = (z: number) => (z === 1 ? band.shift : 0);
  const out: Point[] = [];
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = outline[i], [x2, y2] = outline[(i + 1) % n];
    out.push([x1 + dx(zone(y1)), y1]);
    // Each boundary line this edge crosses, in the order it meets them.
    const down = y2 > y1;
    const lines = [band.top, band.bottom].filter((ly) => (y1 < ly) !== (y2 < ly));
    if (!down) lines.reverse();
    for (const ly of lines) {
      const x = x1 + (x2 - x1) * (ly - y1) / (y2 - y1);
      const above = dx(zone(ly - 1e-6)), below = dx(zone(ly));
      out.push(down ? [x + above, ly] : [x + below, ly], down ? [x + below, ly] : [x + above, ly]);
    }
  }
  return out;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** An outline as an SVG path. */
export function toPath(points: Point[]): string {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join(' ') + ' Z';
}

/** The piece as everyone sees it. Drawn through `slideBand` with no slide, so it has the
 *  same points as the snap outlines and can move smoothly between them. */
export const PIECE_PATH = toPath(slideBand(OUTLINE, { ...SLICE, shift: 0 }));

/** The band slid out, and slid a little past home the other way: the snap runs between them. */
export const SNAP_PATHS = {
  from: toPath(slideBand(OUTLINE)),
  over: toPath(slideBand(OUTLINE, { ...SLICE, shift: -SLICE.shift * 0.4 })),
} as const;

/** The piece as a CSS mask, for cutting a picture to its shape (no ids needed). */
export const PIECE_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${PIECE_VIEWBOX.x} ${PIECE_VIEWBOX.y} ${PIECE_VIEWBOX.width} ${PIECE_VIEWBOX.height}"><path d="${PIECE_PATH}"/></svg>`,
)}")`;
