import { findGame } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { resolveItem, shareAnswer } from '@/data/pages/links';
import { OG_SIZE, pictureData, rankCard, tintFor, villageCard } from '@/lib/og-card';
import { statAbbr } from '@/lib/stats';
import { isRank } from '@/lib/rank-colors';
import { OG_ICONS } from '@/lib/og-icons';
import { entryCredits } from '@/lib/credits-data';
import { builtByWords } from '@/lib/credits';

// The preview picture for a shared Block or entry.
export const alt = 'A Village card for this Block or entry';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ game: string; page: string; item: string }> }) {
  const { game: gameId, page: pageId, item } = await params;
  const game = await findGame(gameId);
  const page = (await getApp(gameId)).find((p) => p.id === pageId);
  const hit = page ? resolveItem(page, item) : null;
  if (!game || !page || !hit) return villageCard({ tint: 'leaf', kicker: 'Village', title: 'Not found' });
  const { block, entry } = hit;

  if (entry) {
    // The entry's type goes up top; below it, the answer itself (a guide's steps, or the
    // where-and-what), so people get it without opening the link.
    const type = Object.values(entry.categories)[0];
    // Who built it, on the bottom line: every share credits its builders and Village at once.
    const [image, credits] = await Promise.all([entry.spoiler ? null : pictureData(entry.icon), entryCredits(gameId, entry.ref?.card)]);
    const by = builtByWords(credits) || undefined;

    // A ranked item without a picture (a weapon): its rank's color, its numbers labeled.
    const rank = entry.categories.Rank;
    const numbers = (block.stats ?? []).flatMap((d) => (typeof entry.stats?.[d.key] === 'number' ? [{ label: d.label, short: statAbbr(d.label), value: entry.stats[d.key] }] : []));
    if (!image && !entry.spoiler && isRank(rank) && numbers.length) {
      const where = entry.sections.find((s) => /where/i.test(s.label))?.text.split('\n').map((l) => l.trim()).filter(Boolean);
      return rankCard({
        rank: rank.trim().toUpperCase(), type: entry.categories['Weapon type'], symbol: Object.values(entry.categories).map((v) => block.symbols?.[v]).find((n) => n && OG_ICONS[n]),
        kicker: `${game.shortTitle} · ${block.title}`, title: entry.name, stats: numbers,
        where: where?.find((l) => !/^also\b/i.test(l)) ?? where?.[0], by,
      });
    }

    const routes = Object.fromEntries((game.paths?.options ?? []).map((o) => [o.key, o.label]));
    const answer = shareAnswer(block, entry, routes);
    const textFirst = answer.steps.length > 0 || answer.wide;
    return villageCard({
      tint: page.tint, shade: game.shade, kicker: `${game.shortTitle} · ${type ?? block.title}`, title: entry.name, icon: !textFirst, image,
      facts: answer.facts, steps: answer.steps, tip: answer.tip, by,
    });
  }

  const visible = block.entries.filter((e) => !e.spoiler);
  return villageCard({
    tint: page.tint, shade: game.shade, kicker: `${game.shortTitle} · ${page.title}`, title: block.title,
    rows: visible.map((e) => ({ name: e.name, tint: tintFor(Object.values(e.categories)[0] ?? block.title) })),
    more: block.entries.length - visible.length,
  });
}
