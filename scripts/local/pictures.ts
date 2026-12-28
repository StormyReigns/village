// The pictures in the database on this PC (docs/local-database.md): plain shapes drawn here, and the made-up map of /lab/map.
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const uuid = (n: number) => `10ca1000-0000-4000-8000-${String(n).padStart(12, '0')}`;
/** Where one is kept: game/who sent it/name, as the site names them (`isPicturePath`). */
const path = (game: string, n: number) => `${game}/${uuid(1)}/${uuid(3000 + n)}.webp`;

/** Entries' pictures: a face made of three shapes, a different color each. */
export const FACES = {
  dancer: path('fortunes-weave', 1), eshmel: path('fortunes-weave', 2), alexandra: path('fortunes-weave', 3), anna: path('fortunes-weave', 4),
  diviner: path('fortunes-weave', 7),
  bottle: path('ocarina-of-time', 5), wolfos: path('ocarina-of-time', 6),
} as const;
export const MAP = { picture: path('fortunes-weave', 20), w: 1600, h: 1100, credit: 'Map: a made-up world' };

const face = (n: number) => {
  const hue = (n * 67) % 360;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="hsl(${hue} 55% 42%)"/>
    <circle cx="256" cy="430" r="180" fill="hsl(${(hue + 40) % 360} 60% 62%)"/><circle cx="256" cy="215" r="105" fill="hsl(${(hue + 180) % 360} 45% 80%)"/></svg>`);
};

/** Every picture, drawn, with the bucket and name it goes under. */
export async function draw(): Promise<{ bucket: string; path: string; body: Buffer }[]> {
  const faces = await Promise.all(Object.values(FACES).map(async (p, i) => ({ bucket: 'guide-pictures', path: p, body: await sharp(face(i + 1)).webp().toBuffer() })));
  return [...faces, { bucket: 'map-pictures', path: MAP.picture, body: await sharp(readFileSync('public/lab/sample-map.svg')).resize(MAP.w, MAP.h).webp().toBuffer() }];
}
