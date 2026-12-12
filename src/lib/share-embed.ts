import 'server-only';
import { discordEmbed } from './discord-embed';
import { withVersion } from './share-version';
import type { ShareInfo } from './share-card';

// What Discord's component embed says for a shared Block or entry (docs/blocks/discord.md): the
// same spoiler-safe facts as the share card, as a few lines of markdown, the card picture and up to
// three more, and two link buttons. Built and checked by src/lib/discord-embed.ts.

/** The address of a Block's or entry's share card picture, with its version. */
export const cardPath = (info: ShareInfo, item: string) => withVersion(`/og/${info.game.id}/${info.page.id}/${encodeURIComponent(item)}`, info.version);

const names = (list: string[], n: number) => (list.length > n ? `${list.slice(0, n).join(', ')} +${list.length - n}` : list.join(', '));

export function embedFor(info: ShareInfo, item: string, origin: string) {
  const at = (path: string) => origin + path;
  const latest = { label: 'See latest in Village', url: at(withVersion(info.path, info.version)) };
  const card = { url: at(cardPath(info, item)), description: info.title };
  let lines: string[];
  let pictures: (string | undefined)[];
  let action: { label: string; url: string } | null;

  if (info.kind === 'entry') {
    // The answer itself, as Discord's text: a short line, one block per answer, the numbers in a grid,
    // the portrait beside the heading, and no card picture (Discord would show two cropped pictures).
    const entry = info.entry!;
    const f = info.facts!;
    const portrait = !entry.spoiler && entry.icon && /^https:\/\//.test(entry.icon) ? { url: entry.icon, description: entry.name } : undefined;
    const steps = f.steps?.map((s, i) => `${i + 1}. ${s}`);
    return discordEmbed({
      color: info.color, heading: info.title, line: f.line || undefined, lines: [],
      fields: [...(steps ? [{ label: 'Steps', lines: steps }] : []), ...f.fields, ...(f.steps && f.tip ? [{ label: 'Tip', lines: [f.tip] }] : [])],
      stats: f.stats, thumbnail: portrait, updatedAt: info.updatedAt, images: [],
      buttons: [latest, { label: 'Suggest a fix', url: at(`/g/${info.game.id}/workshop?fix=${info.block.id}.${entry.id}`) }],
    });
  } else if (info.kind === 'tier') {
    const t = info.tiers!;
    const used = t.rows.filter((r) => r.entries.length);
    lines = t.total
      ? [...used.slice(0, 6).map((r) => `**${r.tier.label}** · ${names(r.entries.map((x) => x.entry.name), 6)}`), t.total === 1 ? '1 list so far' : `From ${t.total} lists`]
      : ['No lists yet. Add yours.'];
    pictures = (used[0]?.entries ?? []).slice(0, 3).map((x) => x.entry.icon);
    action = { label: t.total ? 'Add your list' : 'Make the first list', url: at(`${info.path}?mine=${info.block.id}`) };
  } else {
    lines = [info.summary, info.shown.length ? names(info.shown.map((e) => e.name), 8) : ''];
    pictures = info.shown.filter((e) => e.icon).slice(0, 3).map((e) => e.icon);
    action = info.block.type === 'planner' ? null : { label: 'Add something missing', url: at(`/g/${info.game.id}/workshop?add=${info.block.id}`) };
  }

  return discordEmbed({
    color: info.color,
    heading: info.title,
    lines,
    updatedAt: info.updatedAt,
    images: [card, ...pictures.filter((u): u is string => Boolean(u && /^https:\/\//.test(u))).map((url) => ({ url }))],
    buttons: action ? [latest, action] : [latest],
  });
}
