import 'server-only';
import { ImageResponse } from 'next/og';
import { clip } from '@/data/pages/links';
import { PIECE_CUTOUT_PATH } from './piece-cutout';
import { PIECE_VIEWBOX as V } from './piece';
import { CACHE, INK, OG_SIZE, OgPicturePiece, OgPiece, TopLine, VIEWBOX, initials, ogAssets, shade } from './og-card';
import { planAnswer, tileGrid } from './answer-layout';
import type { ShareFacts } from './share-facts';

// An entry's share card with its whole answer (docs/blocks/discord.md): the portrait, the name and
// what it is, who built it and when it last changed, then every answer as white boxes, with the
// text as large as fits (src/lib/answer-layout.ts). A unit shows every recruit route, not two.

const W = 1200;
const PAD = 52;
const PORTRAIT = 150;

export interface AnswerCardContent {
  color: string;
  kicker: string;
  title: string;
  image: string | null;
  facts: ShareFacts;
  by?: string;
  updated?: string;
}

export async function answerCard({ color, kicker, title, image, facts, by, updated }: AnswerCardContent) {
  const { fonts, logo } = await ogAssets();
  const dark = shade(color, -0.3);
  const wash = shade(color, 0.88);
  // A guide's steps are an answer like any other, numbered.
  const fields = [
    ...(facts.steps ? [{ label: 'Steps', lines: facts.steps.map((s, i) => `${i + 1}. ${s}`) }] : []),
    ...facts.fields,
    ...(facts.steps && facts.tip ? [{ label: 'Tip', lines: [facts.tip] }] : []),
  ];
  const portraitH = Math.round(PORTRAIT * V.height / V.width);
  const bodyTop = 40 + 64 + 14 + portraitH + 16;
  const layout = planAnswer(fields, facts.stats, W - PAD * 2, 630 - bodyTop - 30 - 14);
  const s = layout.size;
  const nameSize = title.length <= 12 ? 78 : title.length <= 20 ? 64 : 52;

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', fontFamily: 'Rubik', background: color, padding: `40px ${PAD}px 30px`, position: 'relative', color: 'white' }}>
        <div style={{ position: 'absolute', right: -130, bottom: -110, display: 'flex', opacity: 0.12 }}>
          <svg width={640} height={Math.round(640 * V.height / V.width)} viewBox={VIEWBOX}><path d={PIECE_CUTOUT_PATH} fill="white" /></svg>
        </div>
        <TopLine kicker={kicker} logo={logo} />

        {/* The entry: its portrait, name, what it is, who built it and when it last changed. */}
        <div style={{ display: 'flex', alignItems: 'center', marginTop: 14, flexShrink: 0 }}>
          <div style={{ display: 'flex', marginRight: 30 }}>
            {image ? <OgPicturePiece width={PORTRAIT} image={image} /> : <OgPiece width={PORTRAIT} fill="white" label={initials(title)} labelColor={color} fontSize={40} />}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div style={{ display: 'flex', fontSize: nameSize, fontWeight: 800, lineHeight: 1, letterSpacing: -1 }}>{clip(title, 34)}</div>
            {facts.line && <div style={{ display: 'flex', fontSize: 32, fontWeight: 700, opacity: 0.92, marginTop: 6 }}>{clip(facts.line, 54)}</div>}
            {(by || updated) && (
              <div style={{ display: 'flex', alignItems: 'center', marginTop: 10, fontSize: 24 }}>
                {by && (
                  <div style={{ display: 'flex', background: 'rgba(0,0,0,0.18)', borderRadius: 999, padding: '5px 18px', marginRight: 14 }}>
                    <div style={{ display: 'flex', fontWeight: 700, opacity: 0.85, marginRight: 8 }}>Built by</div>
                    <div style={{ display: 'flex', fontWeight: 800 }}>{clip(by, 36)}</div>
                  </div>
                )}
                {updated && <div style={{ display: 'flex', fontWeight: 700, opacity: 0.9 }}>Updated {updated}</div>}
              </div>
            )}
          </div>
        </div>

        {/* Every answer, as large as fits. */}
        <div style={{ display: 'flex', marginTop: 16 }}>
          {layout.columns.map((col, ci) => (
            <div key={ci} style={{ display: 'flex', flexDirection: 'column', width: layout.colWidth, marginRight: ci < layout.columns.length - 1 ? 14 : 0 }}>
              {col.map((b, bi) => {
                const grid = b.stats ? tileGrid(layout.colWidth, s, b.stats.length) : null;
                return (
                  <div key={bi} style={{ display: 'flex', flexDirection: 'column', background: 'white', color: INK, borderRadius: 22, padding: '12px 22px', marginBottom: 14 }}>
                    <div style={{ display: 'flex', fontSize: Math.round(s * 0.72), fontWeight: 800, color: dark, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>{clip(b.label, 40)}</div>
                    {grid ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                        {b.stats!.map((t, ti) => (
                          <div key={ti} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: grid.tile, height: Math.round(s * 2.05), marginRight: (ti + 1) % grid.across ? 8 : 0, marginBottom: 8, background: wash, borderRadius: 12, justifyContent: 'center' }}>
                            <div style={{ display: 'flex', fontSize: Math.round(s * 0.6), fontWeight: 800, color: dark }}>{t.short}</div>
                            <div style={{ display: 'flex', fontSize: Math.round(s * 0.95), fontWeight: 800, lineHeight: 1 }}>{t.value}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      b.lines.map((l, li) => {
                        // "Cai: Support 2, Renown 7": the part before the colon in bold, like a label.
                        const m = l.match(/^([^:]{1,24}):\s(.+)$/);
                        const more = /^\+\d+ more$/.test(l);
                        return (
                          <div key={li} style={{ display: 'flex', flexWrap: 'wrap', fontSize: s, lineHeight: 1.2, fontWeight: 700, color: more ? dark : INK }}>
                            {m ? <><span style={{ fontWeight: 800, marginRight: 8 }}>{m[1]}:</span><span>{m[2]}</span></> : l}
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: fonts.length ? fonts : undefined, headers: { 'Cache-Control': CACHE } },
  );
}
