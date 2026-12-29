// The limits ArchMods and the Admin set (docs/staff.md, "Settings"): how many of something each role may do in a minute, an hour or a
// day, for the whole village or for one game. Kept, checked and enforced in the database (20270104000000_limit_settings.sql); this
// reads what staff_limits() answers and puts it in words.

export const ROLES = ['new', 'villager', 'starter', 'mod', 'archmod', 'admin'] as const;
export type Role = (typeof ROLES)[number];
/** 0: switched off. null: no limit. */
export type Amount = number | null;
export type Amounts = Partial<Record<Role, Amount>>;

export interface Limit {
  kind: string; section: string; title: string; note: string | null; per_game: boolean;
  /** The games with amounts of their own. */
  games: string[];
  /** One number for the whole village (which video comes first), kept under 'villager', from low to high. */
  single?: boolean; low?: number; high?: number;
  normal: Record<Role, Amount>;
  /** What staff set, only the roles they changed. */
  village: Amounts; game: Amounts;
}

export const ROLE_NAMES: Record<Role, string> = { new: 'New accounts', villager: 'Villagers', starter: 'Starters', mod: 'Game mods', archmod: 'ArchMods', admin: 'Admin' };
export const ROLE_HINTS: Partial<Record<Role, string>> = {
  new: 'their first 2 days', starter: 'in a game they started', mod: 'in their own game',
};
export const MOST = 1000;
export const rolesOf = (l: Limit): readonly Role[] => (l.single ? ['villager'] : ROLES);
export const lowest = (l: Limit) => (l.single ? l.low ?? 0 : 0);
export const highest = (l: Limit) => (l.single ? l.high ?? MOST : MOST);

/** Only the people chosen by hand can have no limit: anyone can make an account or start a game. */
export const mayBeUnlimited = (r: Role) => r === 'mod' || r === 'archmod' || r === 'admin';

/** What holds for a role when nothing is set here: the normal amount, or in a game the village's. */
export const otherwise = (l: Limit, r: Role, inGame: boolean): Amount => (inGame && r in l.village ? l.village[r]! : l.normal[r]);
export const setHere = (l: Limit, inGame: boolean): Amounts => (inGame ? l.game : l.village);
export const inForce = (l: Limit, r: Role, inGame: boolean): Amount => { const s = setHere(l, inGame); return r in s ? s[r]! : otherwise(l, r, inGame); };

export const amountText = (a: Amount) => (a === null ? 'no limit' : a === 0 ? 'off' : String(a));

/** "New accounts 3 · Villagers, Starters and Game mods 10 · ArchMods and Admin no limit": roles side by side with the same amount together. */
export function summary(l: Limit, inGame: boolean): string {
  if (l.single) return String(inForce(l, 'villager', inGame));
  const groups: { a: Amount; of: string[] }[] = [];
  for (const r of ROLES) {
    const a = inForce(l, r, inGame), last = groups.at(-1);
    if (last && last.a === a) last.of.push(ROLE_NAMES[r]); else groups.push({ a, of: [ROLE_NAMES[r]] });
  }
  if (groups.length === 1) return `Everyone ${amountText(groups[0].a)}`;
  return groups.map((g) => `${g.of.length > 1 ? `${g.of.slice(0, -1).join(', ')} and ${g.of.at(-1)}` : g.of[0]} ${amountText(g.a)}`).join(' · ');
}

/** What's typed in an amount's box, or undefined when it isn't one. */
export const readAmount = (typed: string, low = 0, high = MOST): number | undefined => {
  const t = typed.trim();
  return /^\d{1,4}$/.test(t) && Number(t) >= low && Number(t) <= high ? Number(t) : undefined;
};

/** What set_limit is sent: only the roles that change. An amount equal to what holds anyway is dropped rather than kept as a setting. */
export function changes(l: Limit, inGame: boolean, want: Record<Role, Amount>): Partial<Record<Role, Amount | 'normal'>> {
  const out: Partial<Record<Role, Amount | 'normal'>> = {}, here = setHere(l, inGame);
  for (const r of rolesOf(l)) {
    if (want[r] === inForce(l, r, inGame)) continue;
    out[r] = r in here && want[r] === otherwise(l, r, inGame) ? 'normal' : want[r];
  }
  return out;
}

/** The limits under their headings, in order. */
export function sections(list: Limit[]): { title: string; of: Limit[] }[] {
  const out: { title: string; of: Limit[] }[] = [];
  for (const l of list) { const s = out.find((x) => x.title === l.section); if (s) s.of.push(l); else out.push({ title: l.section, of: [l] }); }
  return out;
}
