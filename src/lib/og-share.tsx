import 'server-only';
import type { ReactNode } from 'react';
import type { Frame } from './framing';
import { ImageResponse } from 'next/og';
import { cacheLife } from 'next/cache';
import type { Entry } from '@/data/pages';
import { clip } from '@/data/pages/links';
import { answerCard } from './og-answer';
import { statAbbr } from './stats';
import { isRank } from './rank-colors';
import { OG_ICONS } from './og-icons';
import { builderRanks, entryCredits } from './credits-data';
import { fitBuiltBy } from './builder-credit';
import { getGames } from './games-data';
import { PIECE_CUTOUT_PATH } from './piece-cutout';
import { PIECE_SPOT, PIECE_VIEWBOX as V } from './piece';
import { CACHE, OG_SIZE, OgIcon, OgPicturePiece, OgPiece, TopLine, Updated, VIEWBOX, initials, ogAssets, outOfSight, pictureData, rankCard, villageCard } from './og-card';

/** Cut a name at a word, so it never ends mid-word. */
const wclip = (t: string, n: number) => (t.length <= n ? t : t.slice(0, Math.max(t.lastIndexOf(' ', n - 1), n / 2)).replace(/[,.;:]$/, '') + '…');
import { tierCard } from './og-tiers';
import { shortDate } from './share-version';
import { countWords, type ShareInfo } from './share-card';
import type { Tint } from '@/data/pages';
import type { Shade } from './shades';
import { tagValues } from './tags';

// The share card for a Block or entry (docs/blocks/discord.md): the picture Discord shows under a
// shared link. Each kind of Block gets its own layout: a portrait grid for people and things, rows
// for places and guides, the community list for a tier list. Entry pictures are used wherever
// there are some; initials only where there's no picture. Discord allows 10 seconds for the whole
// fetch, pictures included, so pictures are few, small, cached, and given a deadline.

/** How long the pictures may take, all together, before the card draws without the slow ones. */
const PICTURE_BUDGET = 2500;

async function cachedThumb(url: string, width: number, frame?: Frame): Promise<string> {
  'use cache';
  cacheLife('days');
  const data = await pictureData(url, width, PICTURE_BUDGET, frame);
  // Thrown, not cached: a picture that failed once is tried again next time.
  if (!data) throw new Error('no picture');
  return data;
}

/** An entry's picture cut to the piece, small, cached for days; or null. */
export const thumb = async (url: string | undefined, width: number, frame?: Frame) => (url && !await outOfSight(url) ? cachedThumb(url, width, frame).catch(() => null) : null);

/** Waits for the pictures, but no longer than the budget: late ones come back as null. */
function withBudget<T>(jobs: Promise<T | null>[], ms = PICTURE_BUDGET): Promise<(T | null)[]> {
  return Promise.all(jobs.map((j) => Promise.race([j, new Promise<null>((r) => setTimeout(() => r(null), ms))])));
}

/** The kinds of Block whose entries are people or things with portraits and art: a grid of pieces. */
const GRID = new Set(['characters', 'classes', 'items']);

export async function shareCard(info: ShareInfo): Promise<ImageResponse> {
  const updated = info.updatedAt ? shortDate(info.updatedAt, true) : undefined;
  if (info.kind === 'entry') return entryCard(info, updated);
  if (info.kind === 'tier') return tierShare(info, updated);
  if (!info.shown.length) {
    return villageCard({ tint: info.page.tint, shade: info.game.shade, kicker: `${info.game.shortTitle} · ${info.page.title}`, title: info.block.title, line: info.summary.split(' · ')[0], updated });
  }
  return GRID.has(info.block.type) ? gridCard(info, updated) : rowsCard(info, updated);
}

/** A card for a link whose Block or game can't be found (or broke): never a "Not found" card. */
export function fallbackCard({ tint = 'leaf', shade, kicker = 'Village', title }: { tint?: Tint; shade?: Shade; kicker?: string; title: string }) {
  return villageCard({ tint, shade, kicker, title, line: 'Open it in Village to see it.' });
}

// ---------------------------------------------------------------------------- entries

async function entryCard(info: ShareInfo, updated?: string) {
  const { game, page, block } = info;
  const entry = info.entry!;
  // Who built it, on the bottom line: every share credits its builders and Village at once.
  // As plain words with each builder's title and Founding number (docs/rewards.md), shortened to fit the pill.
  const [image, credits, ranks] = await Promise.all([entry.spoiler ? null : pictureData(entry.icon, 300, PICTURE_BUDGET, entry.iconFrame), entryCredits(game.id, entry.ref?.card), getGames().then((gs) => builderRanks(gs.map((g) => g.id)))]);
  const by = fitBuiltBy(credits, (p) => (p.id ? ranks[p.id] : undefined)) || undefined;

  // A ranked item without a picture (a weapon): its rank's color, its numbers labeled.
  const rank = entry.categories.Rank;
  const numbers = (block.stats ?? []).flatMap((d) => (typeof entry.stats?.[d.key] === 'number' ? [{ label: d.label, short: statAbbr(d.label), value: entry.stats[d.key] }] : []));
  if (!image && !entry.spoiler && isRank(rank) && numbers.length) {
    const where = entry.sections.find((s) => /where/i.test(s.label))?.text.split('\n').map((l) => l.trim()).filter(Boolean);
    return rankCard({
      rank: rank.trim().toUpperCase(), type: entry.categories['Weapon type'], symbol: Object.values(entry.categories).flatMap(tagValues).map((v) => block.symbols?.[v]).find((n) => n && OG_ICONS[n]),
      kicker: `${game.shortTitle} · ${block.title}`, title: entry.name, stats: numbers,
      where: where?.find((l) => !/^also\b/i.test(l)) ?? where?.[0], by, updated,
    });
  }

  // A spoiler says so and no more, its name included, as in the page's title (src/lib/share-card.ts); everything else shows its whole answer (src/lib/share-facts.ts).
  if (entry.spoiler) {
    return villageCard({ tint: page.tint, shade: game.shade, kicker: `${game.shortTitle} · ${block.title}`, title: `Spoiler: ${page.title}`, icon: true, image: null, facts: info.facts!.fields.map((f) => ({ label: f.label, text: f.lines.join(' ') })), by, updated });
  }
  return answerCard({ color: info.color, kicker: `${game.shortTitle} · ${block.title}`, title: entry.name, image, facts: info.facts!, by, updated });
}

// ---------------------------------------------------------------------------- tier lists

/** Pieces a row on a tier list card. */
const PER_ROW = 9;

async function tierShare(info: ShareInfo, updated?: string) {
  const t = info.tiers!;
  // Only the pieces the card shows get pictures: at most 9 a row (the rest are "+N"), 5 rows.
  const used = t.rows.filter((r) => r.entries.length).slice(0, 5);
  const wanted = used.map((r) => r.entries.slice(0, r.entries.length > PER_ROW ? PER_ROW - 1 : PER_ROW).map((x) => x.entry));
  const pics = await withBudget(wanted.flat().map((e) => thumb(e?.icon, 100, e?.iconFrame)));
  let k = 0;
  const picOf = new Map<Entry, string | null>();
  for (const row of wanted) for (const e of row) { const p = pics[k++]; if (e) picOf.set(e, p); }
  const rows = Object.fromEntries(t.rows.map((r) => [r.tier.key, r.entries.map((x) => ({ name: x.entry.name, image: picOf.get(x.entry) ?? null, leaning: !x.settled }))]));
  return tierCard({
    tint: info.page.tint, shade: info.game.shade, kicker: `${info.game.shortTitle} · ${info.page.title}`,
    title: info.block.title, tiers: t.all, rows, updated,
    note: t.total ? (t.total === 1 ? '1 list so far' : `${t.total} lists`) : undefined,
    empty: 'No lists yet. Add yours.', maxPerRow: PER_ROW,
  });
}

// ---------------------------------------------------------------------------- Blocks

/** The frame every Block card shares: the Page's color, the faint big piece, the top line, the title and its count. */
async function frame(info: ShareInfo, body: ReactNode, updated?: string) {
  const { fonts, logo } = await ogAssets();
  const count = countWords(info.block, info.shown.length);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', fontFamily: 'Rubik', background: info.color, padding: '44px 64px', position: 'relative', color: 'white' }}>
        <div style={{ position: 'absolute', right: -130, bottom: -110, display: 'flex', opacity: 0.14 }}>
          <svg width={640} height={Math.round(640 * V.height / V.width)} viewBox={VIEWBOX}><path d={PIECE_CUTOUT_PATH} fill="white" /></svg>
        </div>
        <TopLine kicker={`${info.game.shortTitle} · ${info.page.title}`} logo={logo} />
        <div style={{ display: 'flex', alignItems: 'baseline', marginTop: 10 }}>
          <div style={{ display: 'flex', fontSize: info.block.title.length <= 16 ? 72 : 58, fontWeight: 800, letterSpacing: -1, lineHeight: 1.05 }}>{clip(info.block.title, 30)}</div>
          <div style={{ display: 'flex', marginLeft: 22, fontSize: 32, fontWeight: 800, opacity: 0.85 }}>{count}</div>
        </div>
        {body}
        {updated && <Updated text={updated} />}
      </div>
    ),
    { ...OG_SIZE, fonts: fonts.length ? fonts : undefined, headers: { 'Cache-Control': CACHE } },
  );
}

/** An entry's piece on a card: its picture; else its group's symbol (a weapon type) on a white piece; else its initials. */
function EntryPiece({ entry, symbols, image, size, color, label }: { entry: Entry; symbols?: Record<string, string>; image: string | null; size: number; color: string; label?: string }) {
  if (image) return <OgPicturePiece width={size} image={image} />;
  const symbol = label ? undefined : Object.values(entry.categories).flatMap(tagValues).map((v) => symbols?.[v]).find((n) => n && OG_ICONS[n]);
  if (!symbol) return <OgPiece width={size} fill="white" label={label ?? initials(entry.name)} labelColor={color} fontSize={Math.round(size * (label ? 0.3 : 0.24))} />;
  const h = Math.round(size * V.height / V.width);
  const icon = Math.round(size * 0.42);
  return (
    <div style={{ display: 'flex', position: 'relative', flexShrink: 0 }}>
      <OgPiece width={size} fill="white" />
      <div style={{ display: 'flex', position: 'absolute', left: PIECE_SPOT.x * size - icon / 2, top: PIECE_SPOT.y * h - icon / 2 }}><OgIcon name={symbol} size={icon} color={color} stroke={2.2} /></div>
    </div>
  );
}

/** People and things: their portraits in a grid, names under them, as in the app. */
async function gridCard(info: ShareInfo, updated?: string) {
  const few = info.shown.length <= 5;
  const size = few ? 170 : 108;
  const slots = few ? 5 : 14;
  const list = info.shown.slice(0, info.shown.length > slots ? slots - 1 : slots);
  const extra = info.shown.length - list.length;
  const pics = await withBudget(list.map((e) => thumb(e.icon, size, e.iconFrame)));
  const h = Math.round(size * V.height / V.width);
  const cell = few ? 214 : 152;
  return frame(info, (
    <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: few ? 40 : 22, width: cell * (few ? 5 : 7) }}>
      {list.map((e, i) => (
        <div key={e.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: cell, marginBottom: 14 }}>
          <EntryPiece entry={e} symbols={info.block.symbols} image={pics[i]} size={size} color={info.color} />
          <div style={{ display: 'flex', marginTop: 6, fontSize: few ? 30 : 22, fontWeight: 800, whiteSpace: 'nowrap' }}>{wclip(e.name, few ? 12 : 13)}</div>
        </div>
      ))}
      {extra > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: cell }}>
          <div style={{ display: 'flex', width: size, height: h, borderRadius: 999, alignItems: 'center', justifyContent: 'center', fontSize: Math.round(size * 0.3), fontWeight: 800, background: 'rgba(0,0,0,0.18)' }}>+{extra}</div>
        </div>
      )}
    </div>
  ), updated);
}

/** Places, guides, events: rows of a small piece and a name, two columns. */
async function rowsCard(info: ShareInfo, updated?: string) {
  const list = info.shown.slice(0, 8);
  const extra = info.shown.length - list.length;
  const pics = await withBudget(list.map((e) => thumb(e.icon, 72, e.iconFrame)));
  const numbered = info.block.type === 'guide' || info.block.type === 'timeline';
  return frame(info, (
    <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 26 }}>
      {list.map((e, i) => (
        <div key={e.id} style={{ display: 'flex', alignItems: 'center', width: '50%', marginBottom: 14 }}>
          <EntryPiece entry={e} symbols={info.block.symbols} image={pics[i]} size={72} color={info.color} label={numbered ? String(i + 1) : undefined} />
          <div style={{ display: 'flex', fontSize: 29, fontWeight: 800, marginLeft: 18, whiteSpace: 'nowrap' }}>{wclip(e.name, 28)}</div>
        </div>
      ))}
      {extra > 0 && <div style={{ display: 'flex', width: '100%', fontSize: 30, fontWeight: 800, opacity: 0.85 }}>and {extra} more</div>}
    </div>
  ), updated);
}
