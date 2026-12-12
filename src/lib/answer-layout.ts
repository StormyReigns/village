// How an entry's whole answer fits on its share card (src/lib/og-answer.tsx): the answers as white
// boxes in one to three columns, and the largest text size at which everything fits. Only when
// nothing fits even at the smallest size do the longest answers lose lines ("+2 more"). Plain and
// tested (answer-layout.test.ts); next/og can't measure text, so widths are estimated.

import type { ShareField } from './share-facts.ts';

export interface AnswerBox {
  label: string;
  lines: string[];
  /** The numbers box: a grid of small tiles instead of lines. */
  stats?: { short: string; value: number }[];
}

export interface AnswerLayout {
  /** Text size in px for the lines. */
  size: number;
  /** Boxes per column, in reading order. */
  columns: AnswerBox[][];
  colWidth: number;
}

const SIZES = [32, 29, 26, 24, 22, 20, 18];
const GAP = 14;
const PAD_X = 22;
const PAD_Y = 12;

/** About how many characters fit on a line this wide at this size (Rubik, bold-ish). */
const perLine = (width: number, size: number) => Math.max(8, Math.floor((width - PAD_X * 2) / (size * 0.56)));

/** Tiles in a row of the numbers box, and its tile width. */
export function tileGrid(colWidth: number, size: number, n: number) {
  const tile = Math.round(size * 3);
  const across = Math.max(1, Math.min(n, Math.floor((colWidth - PAD_X * 2 + 8) / (tile + 8))));
  return { tile, across, rows: Math.ceil(n / across) };
}

/** A box's height at this size and column width. */
export function boxHeight(b: AnswerBox, colWidth: number, size: number) {
  const label = Math.round(size * 0.72) + 6;
  if (b.stats) {
    const { rows } = tileGrid(colWidth, size, b.stats.length);
    return PAD_Y * 2 + label + rows * Math.round(size * 2.05) + (rows - 1) * 8;
  }
  const cpl = perLine(colWidth, size);
  const lines = b.lines.reduce((n, l) => n + Math.max(1, Math.ceil(l.length / cpl)), 0);
  return PAD_Y * 2 + label + lines * Math.round(size * 1.2);
}

/** Boxes into columns, each to the shortest column so far, keeping their order within a column. */
function place(boxes: AnswerBox[], cols: number, colWidth: number, size: number) {
  const columns: AnswerBox[][] = Array.from({ length: cols }, () => []);
  const heights = Array(cols).fill(0) as number[];
  for (const b of boxes) {
    const i = heights.indexOf(Math.min(...heights));
    columns[i].push(b);
    heights[i] += (columns[i].length > 1 ? GAP : 0) + boxHeight(b, colWidth, size);
  }
  return { columns: columns.filter((c) => c.length), tallest: Math.max(...heights) };
}

/**
 * The layout for these answers in a body width × height: the fewest columns and largest size that
 * fit, else the smallest size with the longest boxes cut ("+N more").
 */
export function planAnswer(fields: ShareField[], stats: { label: string; items: { short: string; value: number }[] } | undefined, width: number, height: number): AnswerLayout {
  const boxes: AnswerBox[] = [...fields.map((f) => ({ label: f.label, lines: f.lines })), ...(stats?.items.length ? [{ label: stats.label, lines: [], stats: stats.items }] : [])];
  if (!boxes.length) return { size: SIZES[0], columns: [], colWidth: width };
  const maxCols = Math.min(3, boxes.length);
  for (const size of SIZES) {
    for (let cols = 1; cols <= maxCols; cols++) {
      const colWidth = Math.floor((width - GAP * (cols - 1)) / cols);
      // Columns narrower than this read badly: try fewer, smaller text instead.
      if (colWidth < size * 14) continue;
      const { columns, tallest } = place(boxes, cols, colWidth, size);
      if (tallest <= height) return { size, columns, colWidth };
    }
  }
  // Nothing fits: the smallest size, the most columns, and the longest boxes lose lines until it does.
  const size = SIZES[SIZES.length - 1];
  const cols = maxCols;
  const colWidth = Math.floor((width - GAP * (cols - 1)) / cols);
  const cut = boxes.map((b) => ({ ...b, lines: [...b.lines] }));
  const hidden = new Map<AnswerBox, number>();
  for (let guard = 0; guard < 500; guard++) {
    const { columns, tallest } = place(cut, cols, colWidth, size);
    if (tallest <= height) return { size, columns, colWidth };
    const longest = cut.filter((b) => !b.stats && b.lines.length > 1).sort((a, b) => boxHeight(b, colWidth, size) - boxHeight(a, colWidth, size))[0];
    if (!longest) return { size, columns, colWidth };
    const n = (hidden.get(longest) ?? 0) + 1;
    hidden.set(longest, n);
    const real = longest.lines.filter((l) => !/^\+\d+ more$/.test(l));
    longest.lines = [...real.slice(0, -1), `+${n} more`];
  }
  return { size, ...place(cut, cols, colWidth, size), colWidth };
}
