// Makes public/lab/table-map.jpg: the sample page's made-up world map (public/lab/sample-map.svg) as if
// photographed lying on a wooden table, going away from the camera, for trying out and testing "Straighten"
// (docs/blocks/world.md, "Straightening, labels and zones"). Made once; rerun if the sample map changes:
//   node scripts/build-lab-table-map.ts
// The map's corners in the photo are TABLE_CORNERS in src/app/lab/map/table.ts, which the page and the smoke
// test use too.

import sharp from 'sharp';
import { invertM, applyM, squareToQuad } from '../src/lib/world-map.ts';
import { TABLE_CORNERS, TABLE_SIZE } from '../src/app/lab/map/table.ts';

const MAP = { w: 1600, h: 1100 };
const { w: W, h: H } = TABLE_SIZE;

const map = await sharp('public/lab/sample-map.svg').resize(MAP.w, MAP.h).ensureAlpha().raw().toBuffer();
const quad = TABLE_CORNERS.map((p) => ({ x: (p.x / 100) * W, y: (p.y / 100) * H }));
const inv = invertM(squareToQuad(quad));
const out = Buffer.alloc(W * H * 3);

// A wooden table: warm boards with a grain that runs across, darker toward the far edge and the corners.
const wood = (x: number, y: number) => {
  const board = Math.floor((y + 0.18 * x) / 150);
  const grain = Math.sin(x * 0.045 + Math.sin(y * 0.02 + board) * 3) * 0.5 + Math.sin(x * 0.11 + y * 0.013) * 0.25;
  const seam = ((y + 0.18 * x) % 150) < 3 ? -40 : 0;
  const shade = 0.72 + 0.28 * (y / H) - 0.18 * (Math.hypot(x / W - 0.5, y / H - 0.55) ** 2) * 2;
  const tone = (board % 3) * 9;
  return [(150 + tone + grain * 22 + seam) * shade, (96 + tone * 0.6 + grain * 15 + seam) * shade, (58 + grain * 9 + seam) * shade];
};

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    const uv = applyM(inv, x + 0.5, y + 0.5);
    let px = wood(x, y);
    if (uv && uv.x >= 0 && uv.x <= 1 && uv.y >= 0 && uv.y <= 1) {
      const fx = uv.x * MAP.w - 0.5, fy = uv.y * MAP.h - 0.5;
      const x0 = Math.max(0, Math.min(MAP.w - 1, Math.floor(fx))), y0 = Math.max(0, Math.min(MAP.h - 1, Math.floor(fy)));
      const x1 = Math.min(MAP.w - 1, x0 + 1), y1 = Math.min(MAP.h - 1, y0 + 1);
      const ax = Math.min(1, Math.max(0, fx - x0)), ay = Math.min(1, Math.max(0, fy - y0));
      const at = (xx: number, yy: number, c: number) => map[(yy * MAP.w + xx) * 4 + c];
      // Paper, a little warm and lit from the near side.
      const light = 0.86 + 0.14 * uv.y;
      px = [0, 1, 2].map((c) => (at(x0, y0, c) * (1 - ax) * (1 - ay) + at(x1, y0, c) * ax * (1 - ay) + at(x0, y1, c) * (1 - ax) * ay + at(x1, y1, c) * ax * ay) * light * (c === 2 ? 0.93 : 1));
    } else if (uv) {
      // A soft shadow just outside the map's edge.
      const d = Math.max(-uv.x, uv.x - 1, -uv.y, uv.y - 1, 0);
      if (d < 0.02) px = px.map((v) => v * (0.55 + (d / 0.02) * 0.45));
    }
    out[i] = Math.max(0, Math.min(255, px[0])); out[i + 1] = Math.max(0, Math.min(255, px[1])); out[i + 2] = Math.max(0, Math.min(255, px[2]));
  }
}

await sharp(out, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 86, mozjpeg: true }).toFile('public/lab/table-map.jpg');
console.log('public/lab/table-map.jpg', W, 'x', H);
