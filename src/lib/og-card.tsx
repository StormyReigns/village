import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createElement } from 'react';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import type { Tint } from '@/data/pages';
import { clip } from '@/data/pages/links';
import { shadeHex, type Shade } from './shades';
import { PIECE_PATH, PIECE_SPOT, PIECE_VIEWBOX as V } from './piece';
import { PIECE_CUTOUT_PATH } from './piece-cutout';
import { OG_ICONS } from './og-icons';
import { metalGradient, metalOf } from './rank-colors';
import { frameBox, type Frame } from './framing';
import { pictureKey } from './concerns';
import { picturesOut } from './pictures-out';

// The picture Discord (and Messages, Slack...) shows under a shared link: a bold poster in
// the Page's color with a big faint piece behind it and the Village mark. Discord shows it about a
// third of this size, so the type is big and there is only the name and an answer or two.
// Drawn with next/og, which only understands flexbox, so every box is display:flex.

export const OG_SIZE = { width: 1200, height: 630 };

export const INK = '#15171c';
const TINTS: Tint[] = ['leaf', 'sky', 'berry', 'sun', 'plum', 'teal'];

/** The same steady color per word as the app's icon tiles (tintFor in entries.ts). */
export function tintFor(word: string): Tint {
  let h = 0;
  for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** The app's icon-tile letters (initials in entries.ts). */
export function initials(name: string) {
  return name.replace(/[^\p{L}\p{N}\s'-]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

/** Blend a hex color toward white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const to = amount > 0 ? 255 : 0;
  const a = Math.abs(amount);
  const ch = (v: number) => Math.round(v + (to - v) * a).toString(16).padStart(2, '0');
  return `#${ch(n >> 16)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

/** Cut at a word, so facts never end mid-word. */
export const wclip = (t: string, n: number) => (t.length <= n ? t : t.slice(0, Math.max(t.lastIndexOf(' ', n - 1), n / 2)).replace(/[,.;:]$/, '') + '…');

// The site's own fonts, kept in the project (src/lib/og-fonts, from Google Fonts, free to
// use) so drawing a picture never waits on a download. If one is missing, the picture
// still draws in the default font.
export const fontFile = (name: string) => readFile(join(process.cwd(), 'src/lib/og-fonts', name)).catch(() => null);

// The Village logo for the corner of every picture, kept beside the fonts the same way.
export const logoFile = () => readFile(join(process.cwd(), 'src/lib/og-art', 'header-mark.png'))
  .then((b) => `data:image/png;base64,${b.toString('base64')}`).catch(() => null);

// Vercel keeps each picture for a day and hands out the saved copy instantly. Discord
// gives up on slow pictures, and keeps its own copy anyway.
export const CACHE = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';

// Entry pictures live in our own storage, often as WebP, which next/og can't draw. They're fetched
// from there only (no outside sites), with a short wait, and turned into a PNG of the size needed.
const pictureHosts = () => [process.env.NEXT_PUBLIC_SUPABASE_URL].flatMap((u) => { try { return u ? [new URL(u).host] : []; } catch { return []; } });

/** Under review, taken down or swapped (docs/staff.md, "Concerns"): a share picture shows the symbol or initials instead. */
export async function outOfSight(url: string) {
  const key = pictureKey(url);
  return Boolean(key && (await picturesOut()).some(([k]) => k === key));
}

/** An entry's picture cut to the piece's outline, on white, as a PNG next/og can draw; or null
 *  (the piece shows initials instead). next/og can't clip, so sharp does the cutting. */
export async function pictureData(url: string | undefined, width = 560, wait = 4000, frame?: Frame): Promise<string | null> {
  if (!url || await outOfSight(url)) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !pictureHosts().includes(u.host)) return null;
    const res = await fetch(u, { signal: AbortSignal.timeout(wait) });
    if (!res.ok || Number(res.headers.get('content-length') ?? 0) > 8_000_000) return null;
    const height = Math.round(width * V.height / V.width);
    const outline = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${VIEWBOX}"><path d="${PIECE_PATH}" fill="#fff"/></svg>`);
    const original = Buffer.from(await res.arrayBuffer());
    // Framed (src/lib/framing.ts): the picture placed, zoomed and turned in the piece's box the same way
    // the app does it, drawn as a small SVG; else centered at the top, as before.
    const placed = frame ? await framedPicture(original, frame, width, height) : await sharp(original).resize({ width, height, fit: 'cover', position: 'top' }).toBuffer();
    const png = await sharp(placed)
      .flatten({ background: '#ffffff' })
      .composite([{ input: outline, blend: 'dest-in' }])
      .png().toBuffer();
    return `data:image/png;base64,${png.toString('base64')}`;
  } catch {
    return null;
  }
}

/** A picture placed in a width by height box by its framing, on white (the piece's shape is cut after). */
async function framedPicture(original: Buffer, frame: Frame, width: number, height: number): Promise<Buffer> {
  const b = frameBox(frame, width / height);
  const [x, y, w, h] = [b.left * width / 100, b.top * height / 100, b.width * width / 100, b.height * height / 100];
  // Shrunk first, so the SVG stays small: never more than twice the size it's drawn at.
  const src = await sharp(original).resize({ width: Math.max(1, Math.round(Math.min(w * 2, 2400))), withoutEnlargement: true }).png().toBuffer();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>`
    + `<g transform="rotate(${frame.rotate} ${width / 2} ${height / 2})"><image href="data:image/png;base64,${src.toString('base64')}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"/></g></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** One of the app's symbols (a weapon type, a faction), as plain SVG for next/og. */
export function OgIcon({ name, size, color, stroke = 2 }: { name: string; size: number; color: string; stroke?: number }) {
  const parts = OG_ICONS[name];
  if (!parts) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      {parts.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
    </svg>
  );
}

/** A picture already cut to the piece (pictureData): an entry with its portrait, as in the app. */
export function OgPicturePiece({ width, image }: { width: number; image: string }) {
  const height = Math.round(width * V.height / V.width);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={image} width={width} height={height} alt="" style={{ flexShrink: 0 }} />;
}

export interface Row { name: string; tint: Tint }

export interface CardContent {
  tint: Tint;
  /** Small line at the top, e.g. "Fortune's Weave · Quest item". */
  kicker: string;
  title: string;
  /** Entries get an icon tile beside the name. */
  icon?: boolean;
  /** The entry's picture (from pictureData), drawn in the piece instead of initials. */
  image?: string | null;
  line?: string;
  /** Entries: up to two answers, in white boxes. */
  facts?: { label: string; text: string }[];
  /** Guides: the numbered steps (up to four show), and a tip when there's room. */
  steps?: string[];
  tip?: string;
  /** Blocks and Pages: a peek at what's inside, two columns. */
  rows?: Row[];
  /** How many more are inside than the rows show. */
  more?: number;
  /** The game's genre shade (src/lib/shades.ts), so the picture matches its app. */
  shade?: Shade;
  /** Who built it ("Ana and Ben"), on the bottom line: a share credits its builders (docs/rewards.md). */
  by?: string;
  /** "Dec 12, 2026": when the content last changed, bottom right. */
  updated?: string;
}

export const VIEWBOX = `${V.x} ${V.y} ${V.width} ${V.height}`;

/** The brand's piece for pictures: next/og draws plain SVG paths. */
export function OgPiece({ width, fill, label, labelColor, fontSize = 24 }: { width: number; fill: string; label?: string; labelColor?: string; fontSize?: number }) {
  const height = Math.round(width * V.height / V.width);
  return (
    <div style={{ display: 'flex', position: 'relative', flexShrink: 0, width, height }}>
      <svg width={width} height={height} viewBox={VIEWBOX}><path d={PIECE_PATH} fill={fill} /></svg>
      {label && (
        <div style={{ display: 'flex', position: 'absolute', left: PIECE_SPOT.x * width - width * 0.3, top: PIECE_SPOT.y * height - fontSize * 0.6, width: width * 0.6, height: fontSize * 1.2, alignItems: 'center', justifyContent: 'center', fontSize, fontWeight: 800, color: labelColor }}>{label}</div>
      )}
    </div>
  );
}

const titleSize = (t: string, icon: boolean) => {
  const n = t.length + (icon ? 4 : 0);
  return n <= 12 ? 120 : n <= 18 ? 96 : n <= 26 ? 76 : 62;
};

export async function ogAssets() {
  const [body, bold, logo] = await Promise.all([fontFile('Rubik-Bold.ttf'), fontFile('Rubik-ExtraBold.ttf'), logoFile()]);
  const fonts = [
    body && { name: 'Rubik', data: body, weight: 700 as const },
    bold && { name: 'Rubik', data: bold, weight: 800 as const },
  ].filter((f): f is NonNullable<typeof f> => Boolean(f));
  return { fonts, logo };
}

/** The top line of every picture: what it is on the left, the Village mark on the right. */
export function TopLine({ kicker, logo, color = 'white' }: { kicker: string; logo: string | null; color?: string }) {
  return (
    <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', fontSize: 34, fontWeight: 800, color }}>
      <div style={{ display: 'flex', flexGrow: 1, opacity: 0.85 }}>{clip(kicker, 48)}</div>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <div style={{ display: 'flex', width: 64, height: 64, borderRadius: 16, background: 'white', alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo && <img src={logo} width={51} height={41} alt="" />}
        </div>
        <div style={{ display: 'flex', fontSize: 32 }}>Village</div>
      </div>
    </div>
  );
}

/** The bottom line of an entry's picture: who built it, so every share credits them and Village at once. */
function BuiltBy({ by, color = 'white', tint = 'rgba(0,0,0,0.18)', under = false }: {
  by: string; color?: string; tint?: string;
  /** Under the name, beside the piece (where an entry with a piece has room), rather than at the bottom. */
  under?: boolean;
}) {
  return (
    <div style={{ display: 'flex', flexShrink: 0, marginTop: under ? 14 : 'auto', paddingTop: under ? 0 : 14, color }}>
      <div style={{ display: 'flex', alignItems: 'center', fontSize: under ? 28 : 30, background: tint, borderRadius: 999, padding: under ? '6px 22px' : '8px 24px' }}>
        <div style={{ display: 'flex', fontWeight: 700, opacity: 0.85, marginRight: 10 }}>Built by</div>
        <div style={{ display: 'flex', fontWeight: 800 }}>{clip(by, 44)}</div>
      </div>
    </div>
  );
}

/** "Updated Dec 12, 2026", small in the bottom right corner of a card: when its content last changed. */
export function Updated({ text, color = 'white' }: { text: string; color?: string }) {
  return (
    <div style={{ position: 'absolute', right: 40, bottom: 26, display: 'flex', fontSize: 24, fontWeight: 700, color, opacity: 0.9, background: 'rgba(0,0,0,0.16)', borderRadius: 999, padding: '4px 16px' }}>
      Updated {text}
    </div>
  );
}

export interface RankCardContent {
  /** E to S. */
  rank: string;
  /** "Sword": a word under the name, and its symbol (symbol) in the piece. */
  type?: string;
  symbol?: string;
  kicker: string;
  title: string;
  /** The numbers, in the Block's order: the first is drawn biggest (a weapon's Might). */
  stats: { label: string; short: string; value: number }[];
  /** One more line in a white box: where to get it. */
  where?: string;
  /** Who built it, on the bottom line. */
  by?: string;
  /** "Dec 12, 2026": when it last changed, bottom right. */
  updated?: string;
}

/**
 * The picture for a ranked item with no picture of its own (a weapon): the card takes its rank's
 * color, bronze for E to gold for S, with the rank letter big, the type's symbol in the piece and
 * the numbers labeled, so a shared Iron Sword reads at a glance next to a Silver one.
 */
export async function rankCard({ rank, type, symbol, kicker, title, stats, where, by, updated }: RankCardContent) {
  // The tile's metal (the same colors as the app's tiles), and a deep tone of it for the symbol and
  // labels on white, so silver and gold stay readable there too.
  const metal = metalOf(rank);
  const ink = metal.ink;
  const accent = shade(metal.to, ink === '#ffffff' ? -0.1 : -0.5);
  const { fonts, logo } = await ogAssets();
  const [lead, ...rest] = stats;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', fontFamily: 'Rubik', backgroundImage: metalGradient(metal), padding: '50px 64px', position: 'relative', color: ink }}>
        <div style={{ position: 'absolute', right: -130, bottom: -110, display: 'flex', opacity: 0.12 }}>
          <svg width={640} height={Math.round(640 * V.height / V.width)} viewBox={VIEWBOX}><path d={PIECE_CUTOUT_PATH} fill={ink} /></svg>
        </div>
        {/* The rank, big, top right under the Village mark. */}
        <div style={{ position: 'absolute', right: 70, top: 118, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 800, opacity: 0.8, letterSpacing: 4 }}>RANK</div>
          <div style={{ display: 'flex', fontSize: 230, fontWeight: 800, lineHeight: 0.9 }}>{rank}</div>
        </div>
        <TopLine kicker={kicker} logo={logo} color={ink} />

        <div style={{ display: 'flex', alignItems: 'center', marginTop: by ? 14 : 30, paddingRight: 230 }}>
          <div style={{ display: 'flex', position: 'relative', flexShrink: 0, marginRight: 40 }}>
            <OgPiece width={210} fill="white" label={symbol && OG_ICONS[symbol] ? undefined : initials(title)} labelColor={accent} fontSize={56} />
            {symbol && OG_ICONS[symbol] && (
              <div style={{ display: 'flex', position: 'absolute', left: PIECE_SPOT.x * 210 - 46, top: PIECE_SPOT.y * Math.round(210 * V.height / V.width) - 46 }}>
                <OgIcon name={symbol} size={92} color={accent} stroke={2.2} />
              </div>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontWeight: 800, fontSize: titleSize(title, true), lineHeight: 1.02, letterSpacing: -1 }}>{clip(title, 30)}</div>
            {type && <div style={{ display: 'flex', fontSize: 40, fontWeight: 800, opacity: 0.85, marginTop: 8 }}>{rank}-rank {type}</div>}
            {by && <BuiltBy by={by} under color={ink} tint={ink === '#ffffff' ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.35)'} />}
          </div>
        </div>

        {lead && (
          <div style={{ display: 'flex', alignItems: 'flex-end', marginTop: by ? 16 : 34 }}>
            <div style={{ display: 'flex', flexDirection: 'column', background: 'white', color: INK, borderRadius: 30, padding: '12px 30px', marginRight: 18 }}>
              <div style={{ display: 'flex', fontSize: 24, fontWeight: 800, color: accent }}>{lead.label.toUpperCase()}</div>
              <div style={{ display: 'flex', fontSize: 84, fontWeight: 800, lineHeight: 1 }}>{lead.value}</div>
            </div>
            {rest.slice(0, 5).map((st) => (
              <div key={st.short} style={{ display: 'flex', flexDirection: 'column', background: 'rgba(255,255,255,0.88)', color: INK, borderRadius: 24, padding: '10px 22px', marginRight: 14 }}>
                <div style={{ display: 'flex', fontSize: 22, fontWeight: 800, color: accent }}>{st.short}</div>
                <div style={{ display: 'flex', fontSize: 48, fontWeight: 800, lineHeight: 1 }}>{st.value}</div>
              </div>
            ))}
          </div>
        )}
        {where && (
          <div style={{ display: 'flex', alignSelf: 'flex-start', flexShrink: 0, marginTop: by ? 14 : 22, fontSize: 32, fontWeight: 700, background: 'rgba(255,255,255,0.22)', borderRadius: 999, padding: '10px 24px' }}>{wclip(where, 60)}</div>
        )}
        {updated && <Updated text={updated} color={ink} />}
      </div>
    ),
    { ...OG_SIZE, fonts: fonts.length ? fonts : undefined, headers: { 'Cache-Control': CACHE } },
  );
}

export async function villageCard({ tint, shade: genre, kicker, title, icon = false, image, line, facts = [], steps = [], tip, rows = [], more = 0, by, updated }: CardContent) {
  const color = shadeHex(tint, genre);
  const dark = shade(color, -0.3);
  const shown = rows.slice(0, 4);
  // Four steps fill the card; with a credit line under them, three show and the rest are counted.
  const stepsShown = steps.length === 4 && !(by && !icon) ? steps : steps.slice(0, 3);
  const extra = more + rows.length - shown.length;
  const { fonts, logo } = await ogAssets();

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', fontFamily: 'Rubik', background: color, padding: '50px 64px', position: 'relative', color: 'white' }}>
        {/* The brand: one big faint piece behind everything, cropped by the corner, with "village" cut out. */}
        <div style={{ position: 'absolute', right: -130, bottom: -110, display: 'flex', opacity: 0.14 }}>
          <svg width={640} height={Math.round(640 * V.height / V.width)} viewBox={VIEWBOX}><path d={PIECE_CUTOUT_PATH} fill="white" /></svg>
        </div>

        {/* The top line, with the Village mark on the right so a shared card says where it's from. */}
        <TopLine kicker={kicker} logo={logo} />
        <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', marginTop: icon ? 28 : 18 }}>
          {icon && (
            <div style={{ display: 'flex', marginRight: 44 }}>{image ? <OgPicturePiece width={260} image={image} /> : <OgPiece width={260} fill="white" label={initials(title)} labelColor={color} fontSize={64} />}</div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontWeight: 800, fontSize: titleSize(title, icon), lineHeight: 1.02, letterSpacing: -1 }}>{clip(title, 44)}</div>
            {/* Beside the piece there's room under the name; the boxes below fill the rest of the card. */}
            {by && icon && <BuiltBy by={by} under />}
          </div>
        </div>
        {line && <div style={{ display: 'flex', flexShrink: 0, fontSize: 36, opacity: 0.9, marginTop: 14, lineHeight: 1.25 }}>{wclip(line, 70)}</div>}

        {facts.length > 0 && (
          <div style={{ display: 'flex', marginTop: 34 }}>
            {facts.slice(0, 2).map((f, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', background: 'white', color: INK, borderRadius: 30, padding: '16px 28px', marginRight: 20, width: facts.length > 2 ? 440 : facts.length > 1 ? 500 : 1000 }}>
                <div style={{ display: 'flex', fontSize: 26, fontWeight: 800, color: dark, textTransform: 'uppercase' }}>{clip(f.label, 32)}</div>
                <div style={{ display: 'flex', fontSize: 40, lineHeight: 1.15 }}>{wclip(f.text, facts.length > 2 ? 52 : facts.length > 1 ? 60 : icon ? 84 : 150)}</div>
              </div>
            ))}
            {/* More than fits (several routes, say): say so rather than leave them out silently. */}
            {facts.length > 2 && (
              <div style={{ display: 'flex', alignSelf: 'center', fontSize: 30, fontWeight: 800, background: 'rgba(255,255,255,0.22)', borderRadius: 999, padding: '10px 20px' }}>+{facts.length - 2} more</div>
            )}
          </div>
        )}

        {stepsShown.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 26 }}>
            {stepsShown.map((st, i) => (
              <div key={i} style={{ display: 'flex', alignItems: stepsShown.length === 4 ? 'center' : 'flex-start', marginBottom: 10 }}>
                <div style={{ display: 'flex', flexShrink: 0, width: 50, height: 50, borderRadius: 999, background: 'white', color: dark, alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 28 }}>{i + 1}</div>
                {/* Four steps get one line each; three or fewer may wrap onto a second. */}
                <div style={{ display: 'flex', fontSize: 34, fontWeight: 800, marginLeft: 20, lineHeight: 1.15, marginTop: stepsShown.length === 4 ? 0 : 5, whiteSpace: stepsShown.length === 4 ? 'nowrap' : 'normal' }}>{wclip(st, stepsShown.length === 4 ? 56 : 104)}</div>
              </div>
            ))}
            {steps.length > stepsShown.length && <div style={{ display: 'flex', fontSize: 30, fontWeight: 800, opacity: 0.85, marginLeft: 70 }}>and {steps.length - stepsShown.length} more steps</div>}
            {tip && steps.length <= 2 && (
              <div style={{ display: 'flex', background: 'white', color: INK, borderRadius: 30, padding: '14px 26px', marginTop: 10, fontSize: 34 }}>
                <span style={{ fontWeight: 800, color: dark, marginRight: 12 }}>Tip</span>{wclip(tip, 70)}
              </div>
            )}
          </div>
        )}

        {shown.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 28 }}>
            {shown.map((r, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', width: '50%', marginBottom: 16 }}>
                <OgPiece width={90} fill="white" label={initials(r.name)} labelColor={shadeHex(r.tint, genre)} fontSize={22} />
                <div style={{ display: 'flex', fontSize: 35, fontWeight: 800, marginLeft: 20, whiteSpace: 'nowrap' }}>{wclip(r.name, 19)}</div>
              </div>
            ))}
            {extra > 0 && <div style={{ display: 'flex', width: '100%', fontSize: 32, fontWeight: 800, opacity: 0.85 }}>and {extra} more</div>}
          </div>
        )}
        {by && !icon && <BuiltBy by={by} />}
        {updated && <Updated text={updated} />}
      </div>
    ),
    { ...OG_SIZE, fonts: fonts.length ? fonts : undefined, headers: { 'Cache-Control': CACHE } },
  );
}
