// Builds src/app/tool-pattern.css: the background of every editable area (the "Editable" standard in CLAUDE.md;
// Matt, 2026-12-13). Small hammers and wrenches take turns along 45° stripes running down and to the right, in each
// skin's secondary text color (--muted) at 12% (16% on hover and focus; pixel art, being solid squares, 10% and 14%).
// One version per skin:
//   clean:   solid, rounded tools
//   pixel:   the same tools as 8x8 pixel art
//   fantasy: engraved outlines, like tooling on a book cover
// A picture in CSS can't read CSS colors, so each version has its skin's color baked in. Rerun after changing a
// skin's --muted:  node scripts/build-tool-pattern.mjs
import fs from 'fs';

const TILE = 56; // one wrench and one hammer per tile, on the tile's diagonal
const ICON = 16; // drawn size of each tool, in px
const AT = [[4, 4, 'wrench'], [32, 32, 'hammer']];

const SKINS = {
  clean: { color: '#555b68', style: 'solid' },
  pixel: { color: '#74512d', style: 'pixel', rest: 0.1, strong: 0.14 },
  fantasy: { color: '#b9b1cf', style: 'engraved' },
};

// The tools on a 16x16 grid, upright (head at the top); turned 45° so heads point up and to the right.
const WRENCH_HEAD = 'M8 .6a4.2 4.2 0 1 1 0 8.4a4.2 4.2 0 1 1 0-8.4z'; // the round head
const WRENCH_JAW = 'M6.5 0h3v4.9h-3z'; // the opening cut into it
const WRENCH_HANDLE = 'M6.6 7.6h2.8v7.2a1.4 1.4 0 0 1-2.8 0z';
const HAMMER_HEAD = 'M2.4 1.6h7.8l3.4 1.5v2l-3.4 1.5h-7.8z'; // flat face on the left, tapered on the right
const HAMMER_HANDLE = 'M6.9 6.4h2.3v8.4a1.15 1.15 0 0 1-2.3 0z';

function solid(tool, id) {
  if (tool === 'wrench') {
    return `<mask id="${id}"><rect width="16" height="16" fill="#fff"/><path d="${WRENCH_JAW}" fill="#000"/></mask>`
      + `<path d="${WRENCH_HEAD}" mask="url(#${id})"/><path d="${WRENCH_HANDLE}"/>`;
  }
  return `<path d="${HAMMER_HEAD}"/><path d="${HAMMER_HANDLE}"/>`;
}

function engraved(tool) {
  // Outlines only: the jaw drawn as an open C, the hammer's head and handle as thin frames.
  if (tool === 'wrench') {
    return '<path d="M6.4 1.2A4.2 4.2 0 1 0 9.6 1.2" fill="none" stroke-width="1.2" stroke-linecap="round"/>'
      + '<path d="M6.4 1.2v3.3M9.6 1.2v3.3" fill="none" stroke-width="1.2" stroke-linecap="round"/>'
      + '<path d="M6.8 8.6v6.2a1.2 1.2 0 0 0 2.4 0V8.6" fill="none" stroke-width="1.2" stroke-linecap="round"/>';
  }
  return `<path d="${HAMMER_HEAD}" fill="none" stroke-width="1.2" stroke-linejoin="round"/>`
    + '<path d="M7 6.8v8a1.05 1.05 0 0 0 2.1 0v-8" fill="none" stroke-width="1.2" stroke-linecap="round"/>';
}

// 8x8 pixel art, upright: X is a pixel.
const PIXELS = {
  wrench: ['.X....X.', '.XX..XX.', '.XXXXXX.', '..XXXX..', '...XX...', '...XX...', '...XX...', '..XXXX..'], // open jaw, short handle, a knob at the end
  hammer: ['XXXXXX..', 'XXXXXXX.', 'XXXXXX..', '...XX...', '...XX...', '...XX...', '...XX...', '...XX...'],
};
function pixel(tool) {
  const rects = [];
  PIXELS[tool].forEach((row, y) => [...row].forEach((c, x) => { if (c === 'X') rects.push(`<rect x="${x * 2}" y="${y * 2}" width="2" height="2"/>`); }));
  return rects.join('');
}

function tile({ color, style }, opacity) {
  const tools = AT.map(([x, y, tool], i) => {
    const body = style === 'pixel' ? pixel(tool) : style === 'engraved' ? engraved(tool) : solid(tool, `j${i}`);
    // Pixel art stays upright (turning it blurs the pixels); the others lean along the stripe.
    const turn = style === 'pixel' ? '' : ' rotate(45 8 8)';
    return `<g transform="translate(${x} ${y}) scale(${ICON / 16})${turn}">${body}</g>`;
  }).join('');
  const paint = style === 'engraved' ? `stroke="${color}" fill="none"` : `fill="${color}"`;
  const crisp = style === 'pixel' ? ' shape-rendering="crispEdges"' : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}"${crisp}><g ${paint} opacity="${opacity}">${tools}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}")`;
}

const css = [
  '/* Made by scripts/build-tool-pattern.mjs: do not edit by hand. The background of every editable area',
  '   (globals.css, "Editable"): hammers and wrenches along 45° stripes, at 12% (16% on hover and focus). */',
  ...Object.entries(SKINS).map(([name, skin]) => {
    const sel = name === 'clean' ? ':root' : `[data-skin="${name}"]`;
    return `${sel} {\n  --edit-tools: ${tile(skin, skin.rest ?? 0.12)};\n  --edit-tools-strong: ${tile(skin, skin.strong ?? 0.16)};\n}`;
  }),
  '',
].join('\n');

fs.writeFileSync('src/app/tool-pattern.css', css);
console.log('wrote src/app/tool-pattern.css', css.length, 'bytes');
