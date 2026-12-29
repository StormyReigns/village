// The piece on a pixel grid, for the Pixel skin (docs/skins.md): lays the hexagon on a grid of square
// cells (filled when more than half of a cell is inside), tidies lone pixels and notches, cuts a pixel "v" out for
// blank pieces, and traces each grid into one outline. Writes src/lib/piece-pixel.ts. Rerun it if the piece's
// outline changes: node scripts/build-pixel-piece.ts
import { writeFileSync } from 'node:fs';
import { OUTLINE, PIECE_SPOT, PIECE_VIEWBOX, SLICE, type Point } from '../src/lib/piece.ts';

type Grid = boolean[][];

const xs = OUTLINE.map((p) => p[0]), ys = OUTLINE.map((p) => p[1]);
const BOX = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };

function inside([x, y]: Point): boolean {
  let hit = false;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [xi, yi] = OUTLINE[i], [xj, yj] = OUTLINE[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** How much of the view box a grid spans: a pixel is this over the grid's number, whatever the outline's own width. */
const SPAN = 1703;

/** The outline on a grid `n` cells to the span, centred on its box. */
function raster(n: number) {
  const cell = SPAN / n;
  const cols = Math.round(BOX.w / cell), rows = Math.round(BOX.h / cell);
  const ox = BOX.x + (BOX.w - cols * cell) / 2, oy = BOX.y + (BOX.h - rows * cell) / 2;
  const S = 6; // samples per side
  const grid: Grid = [];
  for (let r = 0; r < rows; r++) {
    grid.push([]);
    for (let c = 0; c < cols; c++) {
      let n = 0;
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
        if (inside([ox + (c + (i + 0.5) / S) * cell, oy + (r + (j + 0.5) / S) * cell])) n++;
      }
      grid[r].push(n / (S * S) > 0.5);
    }
  }
  return { grid: points(grid, tidy(grid)), cell, ox, oy };
}

const at = (g: Grid, r: number, c: number) => !!g[r]?.[c];
const sides = (g: Grid, r: number, c: number) => [at(g, r - 1, c), at(g, r + 1, c), at(g, r, c - 1), at(g, r, c + 1)].filter(Boolean).length;

/** Drop pixels hanging on by one side, and fill notches open on one side, so the edge reads clean. */
function tidy(g: Grid): Grid {
  const out = g.map((row) => [...row]);
  for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r].length; c++) {
    if (g[r][c] && sides(g, r, c) <= 1) out[r][c] = false;
    else if (!g[r][c] && sides(g, r, c) >= 3) out[r][c] = true;
  }
  return out;
}

/** The hexagon's top and bottom points: a lone pixel there is a point, not a stray one, so it's drawn three wide. */
function points(raw: Grid, out: Grid): Grid {
  const mid = (out[0].length - 1) / 2;
  for (const r of [0, out.length - 1]) if (raw[r][mid] && !out[r][mid]) for (const c of [mid - 1, mid, mid + 1]) out[r][c] = true;
  return out;
}

/** Glyphs for the pixel "v", by grid. */
const V: Record<number, string[]> = {
  16: ['x.x', 'x.x', '.x.'],
  24: ['x...x', 'x...x', '.x.x.', '..x..'],
  32: ['xx...xx', 'xx...xx', '.xx.xx.', '..xxx..'],
};

function cutV(g: Grid, cols: number, cell: number, ox: number, oy: number): Grid {
  const out = g.map((row) => [...row]);
  const glyph = V[cols];
  const w = glyph[0].length, h = glyph.length;
  const cx = (PIECE_SPOT.x * PIECE_VIEWBOX.width - ox) / cell, cy = (PIECE_SPOT.y * PIECE_VIEWBOX.height - oy) / cell;
  const c0 = Math.round(cx - w / 2), r0 = Math.round(cy - h / 2);
  glyph.forEach((line, i) => [...line].forEach((ch, j) => { if (ch === 'x') out[r0 + i][c0 + j] = false; }));
  return out;
}

/** The slice band's rows, slid sideways by `shift` cells (the snap's frames). */
function slide(g: Grid, cell: number, oy: number, shift: number): Grid {
  return g.map((row, r) => {
    const mid = oy + (r + 0.5) * cell;
    if (mid < SLICE.top || mid >= SLICE.bottom) return [...row];
    const out = row.map(() => false);
    row.forEach((v, c) => { if (v && c + shift >= 0 && c + shift < row.length) out[c + shift] = true; });
    return out;
  });
}

/**
 * The grid's outline as an SVG path in cell units: every edge between a filled and an empty cell, walked with
 * the filled side on the right, joined into loops, straight runs merged. Holes come out turning the other way, so
 * the default fill leaves them open.
 */
function trace(g: Grid): string {
  const key = (x: number, y: number) => `${x},${y}`;
  const next = new Map<string, Point[]>();
  const add = (a: Point, b: Point) => { const k = key(...a); next.set(k, [...(next.get(k) ?? []), b]); };
  for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r].length; c++) {
    if (!g[r][c]) continue;
    if (!at(g, r - 1, c)) add([c, r], [c + 1, r]);
    if (!at(g, r, c + 1)) add([c + 1, r], [c + 1, r + 1]);
    if (!at(g, r + 1, c)) add([c + 1, r + 1], [c, r + 1]);
    if (!at(g, r, c - 1)) add([c, r + 1], [c, r]);
  }
  const loops: Point[][] = [];
  while (next.size) {
    const [startKey] = next.keys();
    const start = startKey.split(',').map(Number) as Point;
    const loop: Point[] = [start];
    let cur = start, dir: Point = [0, 0];
    for (;;) {
      const k = key(...cur);
      const outs = next.get(k);
      if (!outs?.length) break;
      // Where two cells meet only at a corner, turn right (keep hugging the same cell).
      let pick = 0;
      if (outs.length > 1) {
        const right: Point = [-dir[1], dir[0]];
        const i = outs.findIndex((p) => p[0] - cur[0] === right[0] && p[1] - cur[1] === right[1]);
        pick = i >= 0 ? i : 0;
      }
      const to = outs[pick];
      outs.splice(pick, 1);
      if (!outs.length) next.delete(k);
      dir = [to[0] - cur[0], to[1] - cur[1]];
      cur = to;
      if (cur[0] === start[0] && cur[1] === start[1]) break;
      loop.push(cur);
    }
    loops.push(loop);
  }
  return loops.map((loop) => {
    // Keep only the corners.
    const pts = loop.filter((p, i) => {
      const a = loop[(i - 1 + loop.length) % loop.length], b = loop[(i + 1) % loop.length];
      return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
    });
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x, y] = pts[i];
      d += x !== x0 ? `h${x - x0}` : `v${y - y0}`;
    }
    return d + 'z';
  }).join('');
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const out: string[] = [];
for (const cols of [16, 24, 32]) {
  const { grid, cell, ox, oy } = raster(cols);
  const shift = Math.max(1, Math.round(SLICE.shift / cell));
  const entry = {
    cols,
    rows: grid.length,
    /** Puts cell units onto the piece's view box. */
    transform: `translate(${r2(ox)} ${r2(oy)}) scale(${r2(cell)})`,
    path: trace(grid),
    cutout: trace(cutV(grid, cols, cell, ox, oy)),
    from: trace(slide(grid, cell, oy, shift)),
    over: trace(slide(grid, cell, oy, -Math.max(1, Math.round(shift / 2)))),
  };
  const fields = Object.entries(entry).map(([k, v]) => `    ${k}: ${typeof v === 'string' ? `'${v}'` : v},`);
  out.push(`  ${cols}: {\n${fields.join('\n')}\n  },`);
  console.log(cols, 'cols:', grid.length, 'rows,', entry.path.length, 'chars');
  console.log(grid.map((row) => row.map((v) => (v ? '#' : '.')).join('')).join('\n'));
}

writeFileSync(new URL('../src/lib/piece-pixel.ts', import.meta.url), `// Made by scripts/build-pixel-piece.ts: the piece on a pixel grid for the Pixel skin (docs/skins.md), at three
// grids (cols: how many pixels to 1703 units, not the outline's own width). Paths are in cell units; \`transform\` puts them on the piece's view box. Don't edit by hand; rerun the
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
${out.join('\n')}
};
`);
