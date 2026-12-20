// Which generic glyph an item without a picture or a type symbol gets (Build 5, 2026-12-19): a few kinds common to
// most games, guessed from the item's name first ("Kokiri Sword"), then its Type ("Equipment"). The glyphs are the
// Village's own drawings (src/components/app/ItemGlyph.tsx), never a game's icons.

export type ItemKind = 'weapon' | 'armor' | 'potion' | 'key' | 'tool' | 'material' | 'other';

/** In order: the first that matches wins (a Megaton Hammer is a weapon before it's a tool). */
const RULES: [ItemKind, RegExp][] = [
  ['weapon', /\b(swords?|blades?|axes?|bows?|arrows?|spears?|lances?|daggers?|knife|knives|staff|wands?|weapons?|slingshots?|slings?|boomerangs?|hammers?|maces?|clubs?|whips?|guns?|rifles?|pistols?|gauntlets?|claws?|katanas?|scythes?|bombs?|bombchus?)\b/i],
  ['armor', /\b(armou?rs?|shields?|helms?|helmets?|tunics?|boots|gloves?|cloaks?|robes?|mail|plates?|equipment|gear|garb|rings?|amulets?|bracers?)\b/i],
  ['potion', /\b(potions?|elixirs?|tonics?|drinks?|milk|bottles?|food|meals?|fish|meat|fruits?|berr(y|ies)|herbs?|medicine|consumables?|rations?|soup|bread|cakes?|tea)\b/i],
  ['key', /\b(keys?|quest|trade|story|letters?|maps?|compass|licen[sc]es?|deeds?|scrolls?|books?|stones?|medallions?|songs?|tickets?|pass|crests?|seals?|masks?|gifts?)\b/i],
  ['tool', /\b(tools?|hookshot|longshot|lens|ocarinas?|lanterns?|lamps?|rods?|pickaxes?|shovels?|nets?|hooks?|instruments?|items?|upgrades?|bags?|quivers?|wallets?)\b/i],
  ['material', /\b(materials?|resources?|ores?|ingots?|gems?|crystals?|wood|cloth|leather|ingredients?|crafting|shards?|dust|scales?|bones?|feathers?)\b/i],
];

const match = (text: string | undefined) => (text ? RULES.find(([, re]) => re.test(text))?.[0] : undefined);

/**
 * The kind of glyph for an item: from its name, else its Type; a Type that says nothing known is "other". No Type and
 * nothing in the name: undefined, and the item keeps its initials (the very last fallback).
 */
export function itemKind(name: string, type?: string): ItemKind | undefined {
  return match(name) ?? match(type) ?? (type?.trim() ? 'other' : undefined);
}
