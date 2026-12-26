// Tagging the mods (docs/staff.md, "Calling the mods"): "@" in a chat offers them first, "@oot-mods" for a game's and
// "@archmods" for the whole village's. In the message it's a code (refs.ts); the database works out who's in the group
// and tells them (chat_thread_news in 20270101000000_mod_team.sql).

import { modToken } from './refs.ts';

export interface TagGame { id: string; title: string; shortTitle: string; status?: string; aliases?: string[] }
export interface ModTag { game: string | null; label: string; says: string; token: string }

export const ARCHMODS = 'archmods';

/** What a game's mods are tagged as: its short name if it has one no other game uses ("oot-mods"), else its address. */
export function modLabel(game: string, games: TagGame[]): string {
  const short = games.find((g) => g.id === game)?.aliases?.find((a) => /^[a-z0-9]{2,6}$/.test(a) && !games.some((g) => g.id !== game && g.aliases?.includes(a)));
  return `${short ?? game}-mods`;
}

const tagFor = (game: string | null, games: TagGame[]): ModTag => (game
  ? { game, label: modLabel(game, games), says: `${games.find((g) => g.id === game)?.shortTitle ?? game}’s mods`, token: modToken(game) }
  : { game: null, label: ARCHMODS, says: 'The whole village’s mods', token: modToken(null) });

/** Every tag, in the order "@" offers them: this game's mods, the ArchMods, then each other game's. A game still being
 *  built is only offered in its own chats. */
export function modTags(games: TagGame[], here: string | null): ModTag[] {
  const others = games.filter((g) => g.id !== here && g.status !== 'building');
  return [...(here ? [tagFor(here, games)] : []), tagFor(null, games), ...others.map((g) => tagFor(g.id, games))];
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** The tags that fit what follows the "@": all of them for nothing yet or "mods", a game's for its name. */
export function findModTags(tags: ModTag[], games: TagGame[], query: string): ModTag[] {
  const q = plain(query);
  if (!q) return query ? [] : tags;
  return tags.filter((t) => {
    const g = t.game ? games.find((x) => x.id === t.game) : null;
    const names = g ? [g.title, g.shortTitle, ...(g.aliases ?? [])] : [];
    return ['mods', 'moderators', plain(t.label), ...names.flatMap((n) => [plain(n), ...n.split(/\s+/).map(plain)])].some((w) => w.startsWith(q));
  });
}

/** Whether the tags go above the people: for "@" alone, and once enough is typed to mean them. "@an" and Enter is Ana, not a call. */
export const tagsFirst = (query: string) => query === '' || plain(query).length >= 3;

/** On sending: a tag typed out by hand works too. "@mods" and "@moderators" are this game's, or the ArchMods where there's none. */
export function encodeModTags(text: string, tags: ModTag[]): string {
  const by = new Map(tags.map((t) => [t.label, t.token]));
  for (const word of ['mods', 'moderators']) if (tags[0]) by.set(word, tags[0].token);
  return text.replace(/(^|[\s(])@([a-z0-9-]+)(?![\w-])/gi, (all, before: string, word: string) => {
    const token = by.get(word.toLowerCase());
    return token ? before + token : all;
  });
}
