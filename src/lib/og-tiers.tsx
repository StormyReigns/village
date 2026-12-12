import { ImageResponse } from 'next/og';
import type { Tint } from '@/data/pages';
import { clip } from '@/data/pages/links';
import { shadeHex, type Shade } from './shades';
import { CACHE, OG_SIZE, OgPicturePiece, OgPiece, fontFile, initials, logoFile } from './og-card';
import { tierColor, type Tier } from './tiers';

// The share picture for a tier list (docs/blocks/tier-lists.md): the Page's color, the maker's
// name, and each tier as a row of white pieces with initials, like the list itself. Discord shows
// it about a third of this size, so pieces stay big and long rows end in "+3".


export interface TierCardContent {
  tint: Tint;
  shade?: Shade;
  kicker: string;
  title: string;
  tiers: Tier[];
  /** The pieces in each tier, in order, by tier key: a name, or a name with its picture (pictureData). */
  rows: Record<string, (string | { name: string; image?: string | null; leaning?: boolean })[]>;
  /** A chip beside the title: "3 lists". */
  note?: string;
  /** "Dec 12, 2026": when it last changed. */
  updated?: string;
  /** With no pieces placed: what to say instead ("No lists yet. Add yours."). */
  empty?: string;
  /** At most this many pieces a row (the rest are counted, "+4"), so every piece shown can have its picture. */
  maxPerRow?: number;
}

export async function tierCard({ tint, shade: genre, kicker, title, tiers, rows, note, updated, empty, maxPerRow = 99 }: TierCardContent) {
  const color = shadeHex(tint, genre);
  // Only tiers with pieces in them, at most five, so each row has room.
  const used = tiers.filter((t) => rows[t.key]?.length).slice(0, 5);
  const rowH = used.length <= 3 ? 120 : used.length === 4 ? 92 : 70;
  const piece = Math.round(rowH * 0.78 * 1772 / 1610);
  // As many pieces as fit beside the letter (the picture is 1088px wide inside its padding), with room for "+3".
  const perRow = Math.min(maxPerRow, Math.floor((1088 - 24 - rowH * 0.9 - 18 - 50) / (piece + 12)));
  const [body, bold, logo] = await Promise.all([fontFile('Rubik-Bold.ttf'), fontFile('Rubik-ExtraBold.ttf'), logoFile()]);
  const fonts = [
    body && { name: 'Rubik', data: body, weight: 700 as const },
    bold && { name: 'Rubik', data: bold, weight: 800 as const },
  ].filter((f): f is NonNullable<typeof f> => Boolean(f));

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', fontFamily: 'Rubik', background: color, padding: '40px 56px', color: 'white', position: 'relative' }}>
        <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', fontSize: 30, fontWeight: 800 }}>
          <div style={{ display: 'flex', flexGrow: 1, opacity: 0.85 }}>{clip(kicker, 52)}</div>
          <div style={{ display: 'flex', width: 56, height: 56, borderRadius: 14, background: 'white', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
            {/* next/og draws plain <img> only. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo && <img src={logo} width={47} height={43} alt="" />}
          </div>
          <div style={{ display: 'flex', fontSize: 28 }}>Village</div>
        </div>
        <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', marginTop: 6 }}>
          <div style={{ display: 'flex', fontSize: 58, fontWeight: 800, letterSpacing: -1, lineHeight: 1.05 }}>{clip(title, 34)}</div>
          {note && <div style={{ display: 'flex', marginLeft: 20, fontSize: 28, fontWeight: 800, background: 'rgba(0,0,0,0.18)', borderRadius: 999, padding: '6px 18px' }}>{note}</div>}
          {updated && <div style={{ display: 'flex', marginLeft: 'auto', fontSize: 24, fontWeight: 700, opacity: 0.9 }}>Updated {updated}</div>}
        </div>
        {!used.length && empty && (
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 22 }}>
            {tiers.slice(0, 4).map((t, i) => (
              <div key={t.key} style={{ display: 'flex', alignItems: 'center', height: 92, marginBottom: 10, background: 'rgba(255,255,255,0.14)', borderRadius: 24, padding: '0 12px' }}>
                <div style={{ display: 'flex', width: 80, height: 70, borderRadius: 18, background: 'white', color: tierColor(i), alignItems: 'center', justifyContent: 'center', fontSize: 44, fontWeight: 800 }}>{clip(t.label, 3)}</div>
                {i === 1 && <div style={{ display: 'flex', marginLeft: 28, fontSize: 40, fontWeight: 800 }}>{empty}</div>}
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 18 }}>
          {used.map((t) => {
            const i = tiers.indexOf(t);
            const names = rows[t.key].map((r) => (typeof r === 'string' ? { name: r } : r));
            const shown = names.slice(0, names.length > perRow ? perRow - 1 : perRow);
            return (
              <div key={t.key} style={{ display: 'flex', alignItems: 'center', height: rowH, marginBottom: 10, background: 'rgba(255,255,255,0.14)', borderRadius: 24, padding: '0 12px' }}>
                <div style={{ display: 'flex', flexShrink: 0, width: rowH * 0.9, height: rowH * 0.78, borderRadius: 18, background: 'white', color: tierColor(i), alignItems: 'center', justifyContent: 'center', fontSize: t.label.length <= 2 ? rowH * 0.48 : 22, fontWeight: 800, marginRight: 18 }}>
                  {clip(t.label, 10)}
                </div>
                {shown.map((n, k) => (
                  <div key={k} style={{ display: 'flex', marginRight: 12 }}>
                    {'image' in n && n.image ? <OgPicturePiece width={piece} image={n.image} /> : <OgPiece width={piece} fill="white" label={initials(n.name)} labelColor={color} fontSize={Math.round(piece * 0.24)} />}
                  </div>
                ))}
                {names.length > shown.length && <div style={{ display: 'flex', fontSize: 30, fontWeight: 800 }}>+{names.length - shown.length}</div>}
              </div>
            );
          })}
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: fonts.length ? fonts : undefined, headers: { 'Cache-Control': CACHE } },
  );
}
