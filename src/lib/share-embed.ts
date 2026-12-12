import 'server-only';
import type { Entry } from '@/data/pages';
import { discordEmbed } from './discord-embed';
import { withVersion } from './share-version';
import type { ShareFacts } from './share-facts';
import type { ShareInfo } from './share-card';

// What Discord's component embed says for anything shared (docs/blocks/discord.md), always in one
// shape: the heading and one short line with a small picture beside them, then the answer as tidy
// blocks with bold labels, "Updated", and two link buttons. No gallery of cropped pictures. The
// answer is the same spoiler-safe key facts the card picture shows (src/lib/share-facts.ts).
// Built and checked by src/lib/discord-embed.ts.

/** The address of a Block's or entry's share card picture, with its version. */
export const cardPath = (info: ShareInfo, item: string) => withVersion(`/og/${info.game.id}/${info.page.id}/${encodeURIComponent(item)}`, info.version);

export interface FactsEmbed {
  color: string;
  heading: string;
  facts: ShareFacts;
  /** The entry whose picture sits beside the heading. */
  picture?: Entry;
  updatedAt: string | null;
  /** The main button ("See latest in Village"), then one action. */
  buttons: { label: string; url: string }[];
}

/** The one embed shape every share uses. */
export function factsEmbed({ color, heading, facts, picture, updatedAt, buttons }: FactsEmbed) {
  const steps = facts.steps?.map((s, i) => `${i + 1}. ${s}`);
  const icon = picture && !picture.spoiler && picture.icon && /^https:\/\//.test(picture.icon) ? { url: picture.icon, description: picture.name } : undefined;
  return discordEmbed({
    color, heading, line: facts.line || undefined, lines: [],
    fields: [...(steps ? [{ label: 'Steps', lines: steps }] : []), ...facts.fields, ...(facts.steps && facts.tip ? [{ label: 'Tip', lines: [facts.tip] }] : [])],
    stats: facts.stats, thumbnail: icon, updatedAt, images: [], buttons,
  });
}

/** A shared Block or entry. */
export function embedFor(info: ShareInfo, origin: string) {
  const at = (path: string) => origin + path;
  const latest = { label: 'See latest in Village', url: at(withVersion(info.path, info.version)) };
  const action = info.kind === 'entry' ? { label: 'Suggest a fix', url: at(`/g/${info.game.id}/workshop?fix=${info.block.id}.${info.entry!.id}`) }
    : info.kind === 'tier' ? { label: info.tiers?.total ? 'Add your list' : 'Make the first list', url: at(`${info.path}?mine=${info.block.id}`) }
    : info.block.type === 'planner' ? { label: 'Plan your party', url: at(info.path) }
    : { label: 'Add something missing', url: at(`/g/${info.game.id}/workshop?add=${info.block.id}`) };
  return factsEmbed({
    color: info.color, heading: info.title, facts: info.facts, picture: info.picture, updatedAt: info.updatedAt,
    buttons: info.block.type === 'planner' ? [latest] : [latest, action],
  });
}
