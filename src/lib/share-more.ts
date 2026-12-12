import 'server-only';
import { findGame } from './games-data';
import { getApp } from './app-data';
import { getSharedList } from './tier-share';
import { getSharedPlan } from './plan-share';
import { shadeHex } from './shades';
import { newest, shownEntries } from './share-version';
import { pageFacts, partyFacts, tierFacts } from './share-facts';
import { factsEmbed } from './share-embed';
import { embedProblems } from './discord-embed';

// Discord's embed for the other places people share (docs/blocks/discord.md): a whole Page, a
// player's shared tier list and a shared party plan. The same one shape as Blocks and entries
// (src/lib/share-embed.ts), with the same kind of key facts (src/lib/share-facts.ts).

const PICTURED = new Set(['characters', 'classes', 'items']);

/** A whole Page: its blurb, each Block in a line, a portrait from its first Block of people or things. */
export async function pageEmbed(gameId: string, pageId: string, origin: string) {
  const game = await findGame(gameId);
  const page = game ? (await getApp(gameId)).find((p) => p.id === pageId) : undefined;
  if (!game || !page) return null;
  const blocks = page.blocks.map((block) => ({ block, shown: shownEntries(block) }));
  return factsEmbed({
    color: shadeHex(page.tint, game.shade), heading: `${page.title} · ${game.shortTitle}`,
    facts: pageFacts(page.blurb, blocks),
    picture: blocks.filter((b) => PICTURED.has(b.block.type)).flatMap((b) => b.shown).find((e) => e.icon),
    updatedAt: newest(blocks.flatMap((b) => b.shown.map((e) => e.ref?.at))),
    buttons: [{ label: 'See latest in Village', url: `${origin}/g/${gameId}/${pageId}` }],
  });
}

/** A player's shared tier list: their tiers, and a way to make your own. */
export async function tierListEmbed(gameId: string, listId: string, origin: string) {
  const game = await findGame(gameId);
  const shared = game ? await getSharedList(gameId, listId) : null;
  if (!game || !shared) return null;
  const rows = shared.tiers.map((t) => ({ label: t.label, entries: (shared.list.rows[t.key] ?? []).map((id) => shared.entries.get(id)).filter((e) => e !== undefined) }));
  const facts = tierFacts(rows.map((r) => ({ label: r.label, names: r.entries.map((e) => e.name) })), null, `${shared.maker}’s list`);
  return factsEmbed({
    color: shadeHex(shared.page.tint, game.shade), heading: `${shared.maker}’s ${shared.title} list · ${game.shortTitle}`,
    facts: { ...facts, line: facts.line || `Ranks ${shared.ranked.title}` },
    picture: rows.flatMap((r) => r.entries).find((e) => e.icon),
    updatedAt: shared.updatedAt,
    buttons: [
      { label: 'See the list in Village', url: `${origin}/g/${gameId}/tiers/${listId}` },
      { label: 'Make your own', url: `${origin}/g/${gameId}/${shared.page.id}?mine=${shared.block.id}#${shared.block.id}` },
    ],
  });
}

/** A shared party plan: each unit and the classes planned for them. */
export async function planEmbed(gameId: string, planId: string, origin: string) {
  const game = await findGame(gameId);
  const shared = game ? await getSharedPlan(gameId, planId) : null;
  if (!game || !shared) return null;
  return factsEmbed({
    color: shadeHex(shared.page.tint, game.shade), heading: `${shared.maker}’s ${shared.title} · ${game.shortTitle}`,
    facts: partyFacts(shared.members.map((m) => ({ name: m.unit.name, classes: m.classes.map((c) => c.entry.name) }))),
    picture: shared.members.map((m) => m.unit).find((e) => e.icon),
    updatedAt: shared.updatedAt,
    buttons: [
      { label: 'See the party in Village', url: `${origin}/g/${gameId}/plans/${planId}` },
      { label: 'Plan your own party', url: `${origin}/g/${gameId}/${shared.page.id}` },
    ],
  });
}

/** Serves an embed as JSON, or nothing (Discord then shows the plain preview) when it's missing or wouldn't pass. */
export async function serveEmbed(what: string, make: () => Promise<Record<string, unknown> | null>) {
  try {
    const embed = await make();
    if (!embed) return Response.json({ error: 'Not found' }, { status: 404 });
    const problems = embedProblems(embed);
    if (problems.length) {
      console.warn(`[discord embed] ${what}: ${problems.join('; ')}`);
      return Response.json({ error: 'No embed' }, { status: 500 });
    }
    return Response.json(embed, { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' } });
  } catch (err) {
    console.warn(`[discord embed] ${what}: ${err instanceof Error ? err.message : err}`);
    return Response.json({ error: 'No embed' }, { status: 500 });
  }
}
