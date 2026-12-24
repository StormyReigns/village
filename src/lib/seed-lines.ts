// The made-up villagers of the seed content (Build 34; docs/forums.md, "Seed content"), and the playful line each one's
// avatar card shows in place of what they built: they never build anything. Their ids are in a range no real account can
// have (public.is_seed in 20261226000000_seed_content.sql). scripts/seed.ts makes the accounts from this list.

const PREFIX = '5eed0000-0000-4000-8000-';
export const seedId = (n: number) => PREFIX + String(n).padStart(12, '0');
export const isSeed = (id: string) => id.startsWith(PREFIX);

/** `key` is who's speaking in scripts/seed/*.txt. */
export const SEED_CAST = [
  { key: 'nut', name: 'DekuNutDealer', line: 'Has one nut left. Not for sale' },
  { key: 'nayru', name: 'NayrusLove404', line: 'Shield not found' },
  { key: 'tome', name: 'TomeHoarder', line: '312 books, 104 read' },
  { key: 'crit', name: 'CritOrQuit', line: 'Mostly quit' },
  { key: 'cucco', name: 'CuccoWhisperer', line: 'The cuccos did not listen' },
  { key: 'garum', name: 'GarumGoblin', line: 'Smells it before you do' },
  { key: 'epona', name: 'EponaParkingOnly', line: 'Will wait by the fence' },
  { key: 'pixel', name: 'PixelPilgrim', line: 'Fixes commas after dark' },
  { key: 'sally', name: 'SideQuestSally', line: 'Main quest: any day now' },
  { key: 'moss', name: 'MossyCartographer', line: 'Knows where the exit was' },
  { key: 'lantern', name: 'LanternLurker', line: 'Reads everything, says nothing' },
  { key: 'dora', name: 'DodgeRollDora', line: 'Rolled past this card' },
  { key: 'prof', name: 'ProfessorPotionHoarder', line: '99 potions, 0 used' },
  { key: 'hook', name: 'HookshotHobbyist', line: 'Currently on a roof' },
  { key: 'ren', name: 'RenownReroll', line: 'There is a spreadsheet for this' },
] as const;

const lines = new Map<string, string>(SEED_CAST.map((c, i) => [seedId(i + 1), c.line]));
/** A made-up villager's line, or null for anyone else. */
export const seedLine = (id: string): string | null => lines.get(id) ?? null;
