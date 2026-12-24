// The Village's own lines in a game's forum (Build 32, docs/forums.md, "System lines"): the words for a busy comment, a
// win and a milestone. When one is posted, and how many a day, is the database's business: every threshold is in
// forum_line_rules() (20261225000000_forum_lines.sql).

import type { Block } from '../data/pages/types.ts';
import { DESCRIPTION, STATS, fieldsOf } from './fields.ts';
import { splitPost } from './forum.ts';

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** One changed part, as the database names it (entry_parts), in the card's own words: "growths", "picture". */
function partName(part: string, block: Partial<Pick<Block, 'fields' | 'type' | 'statName'>> | null): string | null {
  const fields = block?.fields || block?.type ? fieldsOf(block) : [];
  const label = (key: string) => { const l = fields.find((f) => f.key === key)?.label; return l ? lower(l) : null; };
  if (part.startsWith('stats:')) {
    const key = part.slice(6);
    return label(key.includes('.') ? key.split('.')[0] : STATS) ?? 'stats';
  }
  if (part.startsWith('sections:')) return label(part.slice(9)) ?? lower(part.slice(9));
  if (part === 'icon' || part === 'iconFrame') return 'picture';
  if (part === 'description') return label(DESCRIPTION) ?? 'description';
  if (part === 'spot') return 'pin';
  if (part === 'stat') return block?.statName ? lower(block.statName) : null;
  return null;
}

/** What went live about something: "Anna's growths", "Anna's update", or just "Anna" when it's new. */
export function whatWentLive(title: string, ev: { action?: string; isNew?: boolean; parts?: string[] }, block: Parameters<typeof partName>[1]): string {
  if (ev.action === 'setup') return `${title}'s new setup`;
  if (ev.isNew) return title;
  const names = new Set((ev.parts ?? []).map((p) => partName(p, block)));
  const [only] = names;
  return `${title}'s ${names.size === 1 && only ? only : 'update'}`;
}

/** Names shown in a line before the rest become "and 4 more". */
export const NAMED = 3;
/** "thanks to Kestrel", "thanks to 3 builders: Kestrel, Ash and Mira": the words before each name, and after the last. */
export function thanks(count: number): { before: string[]; after: string } {
  const named = Math.min(count, NAMED), more = count - named;
  return {
    before: Array.from({ length: named }, (_, i) => (i === 0 ? (count === 1 ? 'thanks to ' : `thanks to ${count} builders: `) : i === named - 1 && !more ? ' and ' : ', ')),
    after: more ? ` and ${more} more` : '',
  };
}

/** Where the busy comment is, as the line says it. */
export function busyLine(m: { id: number; key: string | null; chat: string; hidden?: boolean }): string {
  if (m.key === `post:${m.id}`) return `“${m.chat}” is getting attention`;
  if (m.key?.startsWith('post:')) return `A comment in “${splitPost(m.chat).title}” is getting attention`;
  if (!m.key) return 'A comment in the Workshop chat is getting attention';
  return `A comment in ${m.hidden ? "a spoiler entry's" : `${m.chat}'s`} chat is getting attention`;
}

export const milestoneLine = (count: number, game: string) => `${count.toLocaleString('en-US')} entries live. ${game} is turning into a proper village.`;
