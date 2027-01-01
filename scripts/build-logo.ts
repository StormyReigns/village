// The icons, from the approved logo files in public/brand (Matt, 2026-12-29). Those SVGs are the design, used as they are:
// nothing here or in the pages redraws or restyles them. They are the drawings on his "Village logo directions" page
// (https://claude.ai/artifact/Ly3kYdbE3qoEBJoDCyBxFZ), in its colors; gem-hive-small is its hive without symbols. Writes:
//   from header-mark.svg         src/app/favicon.ico (16 and 32), icon.png, apple-icon.png, public/icons/* (2027-01-01; the six-gem badge before)
//   from gem-hive.svg            the share cards' picture (src/lib/og-art)
// Rerun it if one of those files changes: node scripts/build-logo.ts, and raise ICONS in src/lib/site.ts, so phones and browsers ask for
// the new ones.
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const MARK = readFileSync('public/brand/header-mark.svg'), HIVE = readFileSync('public/brand/gem-hive.svg');

/** The mark as it is, whole, in a clear square: it's wider than tall. */
const mark = (size: number) => sharp(MARK, { density: 72 * Math.max(2, (size / 77) * 2) }).resize(size, size, { fit: 'contain', background: '#0000' }).png().toBuffer();
/** The mark on a white square, `wide` px across: phones cut the corners themselves. */
async function appIcon(size: number, wide: number, out: string) {
  await sharp({ create: { width: size, height: size, channels: 4, background: '#fff' } })
    .composite([{ input: await mark(wide), gravity: 'center' }]).png().toFile(out);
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

writeFileSync('src/app/favicon.ico', ico(await Promise.all([16, 32].map(async (size) => ({ size, png: await mark(size) })))));
writeFileSync('src/app/icon.png', await mark(64));
await appIcon(180, 148, 'src/app/apple-icon.png');
await appIcon(192, 158, 'public/icons/icon-192.png');
await appIcon(512, 420, 'public/icons/icon-512.png');
// Android may crop this one to a circle 80% as wide: the mark stays inside it.
await appIcon(512, 336, 'public/icons/icon-maskable-512.png');
await sharp(HIVE, { density: 300 }).resize({ width: 216, height: 196, fit: 'contain', background: '#0000' }).png().toFile('src/lib/og-art/gem-hive.png');
console.log('made every icon from the logo files');
