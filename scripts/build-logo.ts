// The Village logo (Build 54, 2026-12-28): Matt's hand-built mark, from his "Village logo directions" page
// (https://claude.ai/artifact/Ly3kYdbE3qoEBJoDCyBxFZ), drawn with the one hexagon (src/lib/piece.ts). Writes:
//   public/brand/   gem-hive.svg (the main mark), fused-badge.svg (the compact one), each with a -small without symbols
//                   for 32px and below, gem-hive-mid.svg (bolder, for the header on a computer), and house-icon.svg
//   the icons       src/app/favicon.ico (16 and 32), icon.png, apple-icon.png, public/icons/*, and the share cards' picture
// Rerun it if a color or the shape changes: node scripts/build-logo.ts
// The old logo (public/village/logo.png) stays, unused by the site.
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { HOUSE_PATH } from '../src/lib/logo-house.ts';
import { NAV_COLOR } from '../src/lib/nav-tabs.ts';
import { hexagon, type Point } from '../src/lib/piece.ts';

const NAVY = '#1B1F3E', NAVY_EDGE = '#363d72', GOLD = '#F4C553', CREAM = '#FFF8E7';

/** The six gems, clockwise from the top right, in the page colors of Build 46 (src/lib/nav-tabs.ts). None of those is
 *  close to crafting's amber (sun is a dark rust), so it keeps the drawing's own. Symbols sit on a 24 px grid. */
const GEMS = [
  { color: '#F5A524', glyph: '<path d="M10.2 7.4l2.2-1.3 8.2 14.2-2.2 1.3z"/><path d="M2.6 11.2C5.4 6 11.4 2.6 19 3.2l1.8 1.6C13.6 4.6 8.2 7.6 4.6 12.6z"/>' }, // crafting and gathering
  { color: NAV_COLOR.leaf, glyph: '<path d="M11 21.5V12h2v9.5z"/><path d="M12 14C12 9 8.5 6.2 3.5 6.2 3.5 11 7 14 12 14z"/><path d="M12 12c0-5.2 3.2-8.6 8.5-8.6 0 5.4-3.2 8.6-8.5 8.6z"/>' }, // cozy and life sim
  { color: NAV_COLOR.teal, glyph: '<g transform="rotate(-22 12 12)" fill="none" stroke-linecap="round"><path d="M1.2 12A10.8 3.8 0 0 1 22.8 12" stroke="#fff" stroke-width="1.9"/></g><circle cx="12" cy="12" r="6.3"/><path d="M12 5.7a6.3 6.3 0 010 12.6 4.6 6.3 0 000-12.6z" fill="#000" opacity=".18"/><g transform="rotate(-22 12 12)" fill="none" stroke-linecap="round"><path d="M1.2 12A10.8 3.8 0 0 0 22.8 12" stroke="#000" stroke-opacity=".22" stroke-width="3.4"/><path d="M1.2 12A10.8 3.8 0 0 0 22.8 12" stroke="#fff" stroke-width="1.9"/></g>' }, // sci-fi
  { color: NAV_COLOR.sky, glyph: '<path d="M6.5 21.5h11.5v-2.6H6.5z"/><path d="M8.2 18.9c.2-2.9 1.6-4.7 3.4-6.1-1.5.1-2.9.7-4 1.6L5.4 12.5C6.2 9.8 7.9 7.6 10.2 6.3L9.9 3l2.5 1.9c3.6.3 5.9 3.3 5.9 7.6v6.4z"/><circle cx="10.6" cy="8.6" r="1.1" fill="#000" opacity=".35"/>' }, // strategy and tactics
  { color: NAV_COLOR.plum, glyph: '<path d="M1.8 13.6c3.3-1.1 6.8-.8 9.4 1.1v6.8c-2.7-1.7-6.1-1.9-9.4-.9z"/><path d="M22.2 13.6c-3.3-1.1-6.8-.8-9.4 1.1v6.8c2.7-1.7 6.1-1.9 9.4-.9z"/><path d="M12 1.6Q12.4 7 17.6 7.4 12.4 7.8 12 13.2 11.6 7.8 6.4 7.4 11.6 7 12 1.6z"/><path d="M19 1.8Q19.2 3.8 21.2 4 19.2 4.2 19 6.2 18.8 4.2 16.8 4 18.8 3.8 19 1.8z"/>' }, // magic
  { color: NAV_COLOR.berry, glyph: '<path d="M20.4 3.6l-.5 3.3-8.9 9.9-3.8-3.8 9.9-8.9z"/><path d="M4.6 11.8l1.4-1.4 7.6 7.6-1.4 1.4z"/><path d="M6.6 16l1.4 1.4-3.2 3.2-1.4-1.4z"/><circle cx="3.6" cy="20.4" r="1.5"/>' }, // adventure
];

/** The same six for -mid, in the same order: fewer, bolder parts, so they hold at about 16px. BASE is the gem's color. */
const BOLD = [
  '<path d="M8.6 8.8l3.8-2.2 8.4 14.4-3.8 2.2z"/><path d="M1.4 13.6C3.8 5.2 11.4.6 20.4 1.8l2.6 3.4C15.2 5.4 9.2 8.8 5.4 15.4z"/>',
  '<path d="M10 22.6V12h4v10.6z"/><path d="M12.6 16.2C12.6 9.6 7.8 5.4.8 5.4c0 6.8 4.8 10.8 11.8 10.8z"/><path d="M11.4 13c0-7.2 4.4-11.6 11.8-11.6 0 7.4-4.4 11.6-11.8 11.6z"/>',
  '<circle cx="12" cy="12" r="7.6"/><g transform="rotate(-22 12 12)" fill="none" stroke-linecap="round"><path d="M.8 12.8A11.2 4.2 0 0 0 23.2 12.8" stroke="BASE" stroke-width="6"/><path d="M4 9.8C1.8 10.6.6 11.6.6 12.8.6 15.2 5.8 17 12 17S23.4 15.2 23.4 12.8C23.4 11.6 22.2 10.6 20 9.8" stroke="#fff" stroke-width="2.8"/></g>',
  '<path d="M4 23h16.4v-4H4z"/><path d="M6.4 17.4c.2-2.6 1.6-4.2 3.4-5.6-1.5.1-2.9.8-4.2 2L2.6 11C3.6 7.4 5.8 5 8.6 3.8L8.4.4l3.8 2.4c4.4.4 7.2 4 7.2 8.8v5.8z"/>',
  '<path d="M.4 12.6c4-1.2 7.8-.8 10.6 1.2v9c-3-1.8-6.6-2-10.6-.9z"/><path d="M23.6 12.6c-4-1.2-7.8-.8-10.6 1.2v9c3-1.8 6.6-2 10.6-.9z"/><path d="M12-.6Q13.2 4.4 18.2 5.6 13.2 6.8 12 11.8 10.8 6.8 5.8 5.6 10.8 4.4 12-.6z"/>',
  '<path d="M23 1l-.8 6-9.4 10-5.8-5.8L17 1.8z"/><path d="M2.4 11.6l2.8-2.8 10 10-2.8 2.8z"/><path d="M6 14.6l3.4 3.4-4.6 4.6-3.4-3.4z"/>',
];

const n2 = (n: number) => n.toFixed(2);
const path = (p: Point[]) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${n2(x)} ${n2(y)}`).join(' ') + 'Z';
const hex = (c: Point, r: number) => hexagon(c[0], c[1], r);
/** A color, `t` of the way to another. */
export function mix(color: string, to: readonly number[], t: number) {
  const n = parseInt(color.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const WHITE = [255, 255, 255], DARK = [11, 13, 32];
/** The six facets' light, clockwise from the upper right: lit from the upper left. */
const FACETS = [[WHITE, 0.105], [DARK, 0.264], [DARK, 0.363], [DARK, 0.098], [WHITE, 0.292], [WHITE, 0.397]] as const;

/** One raised gem: six facets around a flat table, a shaded lower half, a dark edge. */
export function gem(c: Point, r: number, color: string, glyph?: string, glyphScale = 0) {
  const out = hex(c, r), inn = hex(c, r * 0.56);
  const facets = FACETS.map(([to, t], i) => `<path d="${path([out[i], out[(i + 1) % 6], inn[(i + 1) % 6], inn[i]])}" fill="${mix(color, to, t)}"/>`).join('');
  return facets + `<path d="${path(inn)}" fill="${color}"/><path d="${path([inn[3], inn[4], inn[5], c])}" fill="#fff" opacity=".16"/>`
    + `<path d="${path(out)}" fill="none" stroke="${mix(color, DARK, 0.449)}" stroke-width="${OUTLINE}" stroke-linejoin="round"/>`
    + (glyph ? `<g transform="translate(${n2(c[0] - 12 * glyphScale)},${n2(c[1] - 12 * glyphScale)}) scale(${glyphScale})" fill="#fff">${glyph}</g>` : '');
}

const MID_FACETS = [[WHITE, 0.12], [DARK, 0.2], [DARK, 0.32], [DARK, 0.2], [WHITE, 0.12], [WHITE, 0.34]] as const;
/** The gem at 64 to 100px: a thin bevel around a wide table, no outline, and the bold symbol. The full gem's hairlines and
 *  small symbols turned to mush there (Matt, 2026-12-28). */
function midGem(c: Point, r: number, i: number, glyphScale: number) {
  const { color } = GEMS[i], out = hex(c, r), inn = hex(c, r * 0.86);
  return MID_FACETS.map(([to, t], k) => `<path d="${path([out[k], out[(k + 1) % 6], inn[(k + 1) % 6], inn[k]])}" fill="${mix(color, to, t)}"/>`).join('')
    + `<path d="${path(inn)}" fill="${color}"/><g transform="translate(${n2(c[0] - 12 * glyphScale)},${n2(c[1] - 12 * glyphScale)}) scale(${glyphScale})" fill="#fff">${BOLD[i].replaceAll('BASE', color)}</g>`;
}

/** The six places around the middle, clockwise from the upper right: `d` from the middle. */
const ring = (d: number): Point[] => [-60, 0, 60, 120, 180, 240].map((a) => [50 + d * Math.cos((a * Math.PI) / 180), 50 + d * Math.sin((a * Math.PI) / 180)]);
const house = (scale: number) => `<g transform="translate(${n2(50 - 12 * scale)},${n2(50.5 - 12 * scale)}) scale(${scale})" fill="${CREAM}"><path d="${HOUSE_PATH}"/></g>`;
const svg = (box: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>\n`;
const MIDDLE: Point = [50, 50];

/** The hive's seven hexagons, the middle one with its gold ring too: one size, one distance apart, so every gap is the same
 *  (Matt, 2026-12-29; the middle one was bigger, its gaps a third of the others). At the header's 68px the box puts them
 *  24px apart, so the upright gaps are all one pixel and as sharp. */
const HIVE = { apart: 30.26, r: 16.6, box: '5 7.13 90 85.74' };
const OUTLINE = 0.97;
const hiveMiddle = (houseScale: number) => `<path d="${path(hex(MIDDLE, HIVE.r))}" fill="${GOLD}"/><path d="${path(hex(MIDDLE, HIVE.r - 1.9))}" fill="${NAVY}"/>` + house(houseScale);

/** The Gem hive: six gems with air between them, around the house. Its box is drawn close, so it fills the bar. */
export const hive = (small: boolean) => svg(HIVE.box,
  // The gem's outline is drawn half outside it.
  ring(HIVE.apart).map((c, i) => gem(c, HIVE.r - OUTLINE / Math.sqrt(3), GEMS[i].color, small ? undefined : GEMS[i].glyph, 0.513)).join('') + hiveMiddle(small ? 0.91 : 0.756));

/** The Gem hive for the header on a computer (68px). */
export const hiveMid = () => svg(HIVE.box, ring(HIVE.apart).map((c, i) => midGem(c, HIVE.r, i, 0.84)).join('') + hiveMiddle(1.0));

/** The Fused badge: the same gems in one navy outline. `box`: the icons keep a margin around it; on a page it fills its room. */
export const badge = (small: boolean, box = '-3 -3 106 106') => {
  const at = ring(29.79), all = [...at, MIDDLE];
  const under = (stroke: string, w: number) => all.map((c) => `<path d="${path(hex(c, 17.2))}" fill="${NAVY}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round"/>`).join('');
  return svg(box, under(NAVY_EDGE, 8) + under(NAVY, 5.5)
    + at.map((c, i) => gem(c, 16.1, GEMS[i].color, small ? undefined : GEMS[i].glyph, 0.516)).join('')
    + `<path d="${path(hex(MIDDLE, 16.1))}" fill="${GOLD}"/><path d="${path(hex(MIDDLE, 13.8))}" fill="${NAVY}"/>` + house(small ? 0.9317 : 0.774));
};

const drawn = (source: string, size: number) => sharp(Buffer.from(source), { density: 72 * Math.max(1, (size / 100) * 2) }).resize(size, size, { fit: 'contain', background: '#0000' }).png().toBuffer();
/** The badge on a white square: phones cut the corners themselves. */
async function appIcon(size: number, mark: number, out: string) {
  await sharp({ create: { width: size, height: size, channels: 4, background: '#fff' } })
    .composite([{ input: await drawn(badge(false), mark), gravity: 'center' }]).png().toFile(out);
}
/** An .ico holding PNGs. */
function ico(images: { size: number; png: Buffer }[]) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let at = head.length;
  images.forEach(({ size, png }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size, e); head.writeUInt8(size, e + 1); head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(png.length, e + 8); head.writeUInt32LE(at, e + 12);
    at += png.length;
  });
  return Buffer.concat([head, ...images.map((m) => m.png)]);
}

if (process.argv[1]?.endsWith('build-logo.ts')) {
  mkdirSync('public/brand', { recursive: true });
  writeFileSync('public/brand/gem-hive.svg', hive(false));
  writeFileSync('public/brand/gem-hive-mid.svg', hiveMid());
  writeFileSync('public/brand/gem-hive-small.svg', hive(true));
  writeFileSync('public/brand/fused-badge.svg', badge(false));
  writeFileSync('public/brand/fused-badge-small.svg', badge(true, '1 2.8 98 94.4'));
  writeFileSync('public/brand/house-icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="${HOUSE_PATH}"/></svg>\n`);
  writeFileSync('src/app/favicon.ico', ico(await Promise.all([16, 32].map(async (size) => ({ size, png: await drawn(badge(true), size) })))));
  await sharp(await drawn(badge(false), 64)).toFile('src/app/icon.png');
  await appIcon(180, 160, 'src/app/apple-icon.png');
  await appIcon(192, 168, 'public/icons/icon-192.png');
  await appIcon(512, 448, 'public/icons/icon-512.png');
  // Android may crop this one to a circle 80% as wide: the badge stays inside it.
  await appIcon(512, 408, 'public/icons/icon-maskable-512.png');
  await sharp(Buffer.from(hive(false)), { density: 300 }).resize({ width: 216, height: 196, fit: 'contain', background: '#0000' }).png().toFile('src/lib/og-art/gem-hive.png');
  console.log('made the logo, its small versions, the house and every icon');
}
