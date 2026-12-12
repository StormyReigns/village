// The Fantasy skin's drawings (docs/skins-fantasy.md), written into src/app/skins/fantasy.css between its
// "fantasy-art" markers as CSS data URIs: a gilded corner for each corner of a window, two fields of stars, mist
// for spoilers, the little four-point star, and the piece's shape as a mask for the gem facets drawn over solid
// pieces (in the stylesheet, not on each piece, so a page with hundreds of pieces carries it once).
// Rerun if the piece's outline changes: node scripts/build-fantasy-art.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { PIECE_PATH, PIECE_VIEWBOX as V } from '../src/lib/piece.ts';

const CSS = new URL('../src/app/skins/fantasy.css', import.meta.url);

/** An SVG as a CSS url(), escaped the way the stylesheet's other drawings are. */
const url = (svg: string) => `url("data:image/svg+xml,${svg.replace(/\s+/g, ' ').replace(/> </g, '><').trim()
  .replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'")}")`;

const GOLD = '#e2bf78', GOLD_HI = '#f6dfa4', GOLD_DK = '#8a6a34';

// A gilded bracket that follows a window's corner a few pixels in, a faceted diamond where it turns, and tails
// that fade along each edge. Drawn for the top left; the others are mirror images.
const corner = (flip: string) =>`<svg xmlns='http://www.w3.org/2000/svg' width='26' height='26' viewBox='0 0 26 26'>
  <g transform='${flip}'>
    <path d='M4.5 21V13.5Q4.5 4.5 13.5 4.5H21' fill='none' stroke='${GOLD}' stroke-width='1.1' stroke-opacity='.9'/>
    <path d='M4.5 21v4M21 4.5h4' fill='none' stroke='${GOLD}' stroke-width='1.1' stroke-opacity='.35'/>
    <path d='M7.1 3.1L11.1 7.1 7.1 11.1 3.1 7.1z' fill='${GOLD_HI}'/>
    <path d='M7.1 3.1L11.1 7.1 7.1 7.1z' fill='#fff7dc'/>
    <path d='M7.1 11.1L3.1 7.1 7.1 7.1z' fill='${GOLD_DK}'/>
  </g>
</svg>`;

// Stars from a seeded scatter, so the sky is the same on every visit. Two tiles of different sizes, so the pattern
// never visibly repeats; a few are warm, and a few are four-point sparkles.
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const f = (n: number) => n.toFixed(1);
const stars = (w: number, count: number, sparkles: number) => {
  let s = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${w}'>`;
  for (let i = 0; i < count; i++) {
    const x = f(rnd() * w), y = f(rnd() * w), r = (0.45 + rnd() * 0.75).toFixed(2), o = (0.35 + rnd() * 0.55).toFixed(2);
    s += `<circle cx='${x}' cy='${y}' r='${r}' fill='${rnd() < 0.18 ? '#ffe9b8' : '#fff'}' fill-opacity='${o}'/>`;
  }
  for (let i = 0; i < sparkles; i++) {
    const x = f(rnd() * w), y = f(rnd() * w), k = (0.55 + rnd() * 0.5).toFixed(2), o = (0.6 + rnd() * 0.3).toFixed(2);
    s += `<path transform='translate(${x} ${y}) scale(${k})' d='M0-4L.8-.8 4 0 .8.8 0 4-.8.8-4 0-.8-.8z' fill='${i % 2 ? '#fff4d6' : '#d9ccff'}' fill-opacity='${o}'/>`;
  }
  return s + '</svg>';
};

// Mist: soft noise in moonlit lavender, thin in places so the dark shows through, stretched into sideways wisps.
// It tiles as it drifts, so the noise must wrap: the filter's region is exactly the tile (by default it's 20% bigger,
// and the noise then repeats out of step with the tile, which showed as hard seams across a wide spoiler bar), and
// stitchTiles bends the noise to meet itself at the tile's edges. Two layers of different sizes drift against each
// other, so no repeat lines up.
const mist = (w: number, h: number, seed: number, alpha: number) => `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>
  <filter id='m' filterUnits='userSpaceOnUse' x='0' y='0' width='${w}' height='${h}'>
    <feTurbulence type='fractalNoise' baseFrequency='.006 .028' numOctaves='3' seed='${seed}' stitchTiles='stitch'/>
    <feColorMatrix values='0 0 0 0 .78 0 0 0 0 .74 0 0 0 0 .95 0 0 0 ${alpha} -.45'/>
  </filter>
  <rect width='${w}' height='${h}' filter='url(#m)'/>
</svg>`;

const star = `<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='-6 -6 12 12'>
  <path d='M0-6L1.2-1.2 6 0 1.2 1.2 0 6-1.2 1.2-6 0-1.2-1.2z' fill='${GOLD_HI}'/>
</svg>`;

// The piece's shape, stretched to whatever box it masks (the piece only ever scales, so the box has its shape).
const shape = (d: string) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${V.x} ${V.y} ${V.width} ${V.height}' preserveAspectRatio='none'><path d='${d}'/></svg>`;

const art: Record<string, string> = {
  'fx-corner-tl': corner(''),
  'fx-corner-tr': corner('translate(26 0) scale(-1 1)'),
  'fx-corner-bl': corner('translate(0 26) scale(1 -1)'),
  'fx-corner-br': corner('translate(26 26) scale(-1 -1)'),
  'fx-stars-a': stars(320, 26, 2),
  'fx-stars-b': stars(460, 30, 3),
  'fx-mist': mist(600, 80, 4, 1),
  'fx-mist-2': mist(420, 64, 11, 0.8),
  'fx-star': star,
  'fx-gem': shape(PIECE_PATH),
};

const css = readFileSync(CSS, 'utf8');
const block = Object.entries(art).map(([k, svg]) => `  --${k}: ${url(svg)};`).join('\n');
const next = css.replace(/(\/\* fantasy-art:start \*\/\n)[\s\S]*?(\n\s*\/\* fantasy-art:end \*\/)/, `$1${block}$2`);
if (next === css && !css.includes(block)) throw new Error('fantasy-art markers not found in fantasy.css');
writeFileSync(CSS, next);
console.log(`Wrote ${Object.keys(art).length} drawings into src/app/skins/fantasy.css`);
