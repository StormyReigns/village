import { readUnsent, type Unsent } from './synced.ts';

// Whose things are whose on a device more than one person signs in on (docs/blocks/my-play.md, "Two accounts, one device"). Marks, links and
// parties are kept on shelves: one per account, and one for what's made signed out. Signing in puts the signed-out shelf's things on that
// account's own, once; nobody ever sees or sends another's. Plain and tested (shelf.test.ts); which shelf is in use is src/lib/whose.ts.

/** A stored thing's key on an account's shelf. The signed-out shelf is the plain key, which is also where everything was before there were shelves. */
export const shelfKey = (key: string, who: string | null) => (who ? `${key}@${who}` : key);

/** Whether this browser still has a sign-in, even one that can't be renewed for want of a signal (@supabase/ssr's cookie, whole or in parts). */
export const SIGN_IN = /(?:^|;\s*)sb-[^=;]+-auth-token(?:\.\d+)?=[^;]/;
export const hasSignIn = (cookies: string) => SIGN_IN.test(cookies);

interface Party { party: string[] }
/** A run's party as a device keeps it. */
export interface KeptParty extends Party {
  at: number;
  /** Made signed out, and not yet held against the account's own: an account that has a party for the run keeps that one. */
  out?: true;
}

/**
 * A device's parties against the account's, per run. The newer of the two counts, except one made signed out, which only fills a run the
 * account has nothing in. `send`: the runs the account must be told. `back`: made signed out and not needed, for the signed-out shelf again.
 */
export function matchParties<P extends KeptParty>(here: Record<string, P>, account: Record<string, { plan: P; some: boolean }>): { now: Record<string, P>; send: string[]; back: Record<string, P> } {
  const now: Record<string, P> = {}, send: string[] = [], back: Record<string, P> = {};
  for (const [run, a] of Object.entries(account)) if (!here[run]) now[run] = a.plan;
  for (const [run, mine] of Object.entries(here)) {
    const a = account[run];
    if (mine.out && a?.some) { now[run] = a.plan; back[run] = mine; continue; }
    if (a && !mine.out && mine.at <= a.plan.at) { now[run] = a.plan; continue; }
    const kept = { ...mine };
    delete kept.out;
    now[run] = kept;
    if (mine.party?.length) send.push(run);
  }
  return { now, send, back };
}

type Store = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;
type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Puts what's on the signed-out shelf, in every game, on this account's. Signed out (null), only what's known to be an account's goes to it. */
export function claim(store: Store, me: string | null) {
  const read = (key: string): unknown => { try { return JSON.parse(store.getItem(key) ?? 'null'); } catch { return null; } };
  const write = (key: string, v: unknown) => store.setItem(key, JSON.stringify(v));
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i)).filter((k): k is string => Boolean(k?.startsWith('village:') && !k.includes('@')));
  // Before there were shelves a record said whose the marks were. Its game's things are theirs, whoever signs in now.
  const owner = new Map<string, string>(), records = new Map<string, Unsent & { first?: boolean }>();
  for (const k of keys) {
    const m = /^village:([^:]+):(ticks|links)-unsent$/.exec(k), r = m && read(k);
    if (!m || !isDict(r) || typeof r.who !== 'string' || !r.who) continue;
    owner.set(m[1], r.who);
    records.set(`${m[1]}:${m[2]}`, { ...readUnsent(r, []), first: Boolean(r.first) });
  }
  for (const k of keys) {
    const m = /^village:([^:]+):(?:(ticks|links)|plan:.+|party)$/.exec(k);
    if (!m) continue;
    const who = owner.get(m[1]) ?? me, had = read(k);
    if (!who) continue;
    const to = shelfKey(k, who), there = read(to);
    if (m[2]) {
      if (!Array.isArray(had)) continue;
      // A mark is its own id. A link's is its two entries and its run, as in src/lib/together.ts.
      const idOf = (x: unknown) => (typeof x === 'string' ? x : isDict(x) ? `${x.a}|${x.b}|${x.run}` : '');
      const list = Array.isArray(there) ? there : [], ids = new Set(list.map(idOf)), more = had.filter((x) => idOf(x) && !ids.has(idOf(x)));
      const old = records.get(`${m[1]}:${m[2]}`), was = readUnsent(read(shelfKey(`${k}-unsent`, who)), list.map(idOf));
      // Marked signed out, it's new to them; with a record, only what that says is.
      const drop = new Set([...was.drop, ...(old?.drop ?? [])]), add = new Set(was.add);
      for (const id of old && !old.first ? old.add : more.map(idOf)) { add.add(id); drop.delete(id); }
      write(to, [...list, ...more]);
      write(shelfKey(`${k}-unsent`, who), { add: [...add], drop: [...drop] });
      store.removeItem(k);
      store.removeItem(`${k}-unsent`);
      continue;
    }
    if (!isDict(had)) continue;
    // Parties, or the marks they give (the index, one part per run): a run theirs has nothing in is filled, and the rest stays.
    const index = k === `village:${m[1]}:party`, runs = (v: unknown) => (index ? (isDict(v) && isDict(v.byRoute) ? v.byRoute : {}) : isDict(v) ? v : {});
    const some = (v: unknown) => { const p = isDict(v) ? v[index ? 'members' : 'party'] : null; return Array.isArray(p) && p.length > 0; };
    const theirs = { ...runs(there) }, left: Dict = {};
    for (const [run, v] of Object.entries(runs(had))) {
      if (!some(v)) continue;
      const mine = theirs[run], newer = isDict(v) && !v.out && isDict(mine) && Number(v.at) > Number(mine.at);
      if (!some(mine) || newer) theirs[run] = v; else left[run] = v;
    }
    write(to, index ? { ...had, ...(isDict(there) ? there : {}), byRoute: theirs } : theirs);
    if (Object.keys(left).length) write(k, index ? { ...had, byRoute: left } : left); else store.removeItem(k);
  }
}
