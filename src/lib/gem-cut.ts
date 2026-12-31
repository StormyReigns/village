import { hexagon, PIECE_VIEWBOX as V, toPath, type Point } from './piece.ts';

// The cut gem (Build 73, docs/blocks/my-play.md; Matt picked it from "options 6", styling 1): the mark of a thing you can hold. A bevel
// just inside the icon's edge, lit from the top left, in shades of the icon's own color. Held down the light flips, so it's pressed
// in; once it's marked a sheen lies across it. Pictures as CSS variables, made once, so 394 of them in a list are one picture drawn
// 394 times: no shapes of their own, nothing for React to draw. The square icons' cut is plain CSS (`.tile-cut` in globals.css).

const [CX, CY] = [V.width / 2, V.height / 2];
const OUTER = hexagon(CX, CY, 780), INNER = hexagon(CX, CY, 780 * 0.735);

type Shade = readonly [color: string, opacity: number];
/** The six facets from the top right around, clockwise. */
type Cut = readonly [Shade, Shade, Shade, Shade, Shade, Shade];
const W = '#fff', D = '#0b0d12', S = '#3d4f66', B = '#000';

export const CUTS = {
  rest: [[W, 0.14], [D, 0.27], [D, 0.38], [D, 0.11], [W, 0.3], [W, 0.44]],
  /** The light the other way round: pressed in. */
  held: [[D, 0.11], [W, 0.3], [W, 0.44], [W, 0.14], [D, 0.27], [D, 0.38]],
  /** On a pale piece (an empty spot in the party): only shade shows there. */
  pale: [[S, 0.13], [S, 0.34], [S, 0.46], [S, 0.24], [S, 0.08], [S, 0.03]],
  /** The Fantasy skin's pieces are gems already: deeper, so this one still reads. */
  fantasy: [[W, 0.12], [B, 0.3], [B, 0.45], [B, 0.12], [W, 0.22], [W, 0.4]],
} as const satisfies Record<string, Cut>;

const facet = (i: number): Point[] => { const j = (i + 1) % 6; return [OUTER[i], OUTER[j], INNER[j], INNER[i]]; };
/** The sheen on a marked one: the lit half of its face. */
const SHEEN: Point[] = [INNER[3], INNER[4], INNER[5], [CX, CY]];

export function gemSvg(cut: Cut, sheen = false): string {
  const paths = cut.map(([fill, o], i) => `<path d="${toPath(facet(i))}" fill="${fill}" fill-opacity="${o}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${V.x} ${V.y} ${V.width} ${V.height}">${paths}${sheen ? `<path d="${toPath(SHEEN)}" fill="#fff" fill-opacity=".26"/>` : ''}</svg>`;
}
const url = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** The pictures, for the stylesheet: written once into a game's pages (GameShade). */
export const gemCss = `:root{--gem-rest:${url(gemSvg(CUTS.rest))};--gem-held:${url(gemSvg(CUTS.held))};--gem-on:${url(gemSvg(CUTS.rest, true))};--gem-pale:${url(gemSvg(CUTS.pale))};`
  + `--gem-fx:${url(gemSvg(CUTS.fantasy))};--gem-fx-on:${url(gemSvg(CUTS.fantasy, true))}}`;
