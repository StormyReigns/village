// Which wins have had their confetti (Build 42, docs/forums.md, "Wins"): each once per person. This device keeps them all;
// the account keeps the latest few (Supabase's user metadata, as the hints do), so another device doesn't cheer again.
// Few, because that travels with every signed-in request.

export const WINS = {
  /** Kept on this device, and on the account. */
  device: 300, account: 24,
  /** The account is told this long after the last of them, once for all of them (Build 77): a forum has several in view at once. */
  saveMs: 1000,
} as const;
const META = 'wins';
const storeKey = (me: string) => `village:wins:${me}`;

/** `line:<id>`: a win line about your update. `best:<id>`: a reply marked best, yours or by you. */
export type Win = `line:${number}` | `best:${number}`;

/** The newest last, each once. */
export const withWin = (list: string[], win: string, max: number) => [...list.filter((w) => w !== win), win].slice(-max);
export const readList = (x: unknown): string[] => (Array.isArray(x) ? x.filter((w): w is string => typeof w === 'string') : []);

function device(me: string): string[] {
  try { return readList(JSON.parse(localStorage.getItem(storeKey(me)) ?? '[]')); } catch { return []; }
}
function keep(me: string, win: string) {
  try { localStorage.setItem(storeKey(me), JSON.stringify(withWin(device(me), win, WINS.device))); } catch { /* this visit only */ }
}
/** Taken on this page already, whatever the device could keep. */
const taken = new Set<string>();

/** The account's side. Another in the tests. */
export interface WinsAccount {
  /** What it has, or null: signed in as someone else by now, or not at all. */
  had: (me: string) => Promise<string[] | null>;
  save: (list: string[]) => Promise<unknown>;
}
const site: WinsAccount = {
  had: async (me) => {
    const [{ browserClient }, { askedUser }] = await Promise.all([import('./supabase/browser'), import('./asked-user')]);
    const db = browserClient();
    if (!db) return null;
    let user = (await askedUser(db)).data.user;
    if (user && user.id !== me) user = (await askedUser(db, true)).data.user;
    return user?.id === me ? readList(user.user_metadata?.[META]) : null;
  },
  save: async (list) => (await import('./supabase/browser')).browserClient()?.auth.updateUser({ data: { [META]: list } }),
};
/** Taken on this page since it opened, oldest first, by person: on top of what the account had, so one never writes over another. */
const here = new Map<string, string[]>();
let saving: ReturnType<typeof setTimeout> | undefined;

/** True the first time this person sees this win, anywhere; it's theirs from then on. */
export async function takeWin(me: string, win: Win, account: WinsAccount = site): Promise<boolean> {
  const name = `${me} ${win}`;
  if (taken.has(name)) return false;
  taken.add(name);
  if (device(me).includes(win)) return false;
  keep(me, win);
  try {
    const had = await account.had(me);
    if (!had) return true;
    if (had.includes(win)) return false;
    here.set(me, withWin(here.get(me) ?? [], win, WINS.account));
    clearTimeout(saving);
    saving = setTimeout(() => { account.save(here.get(me)!.reduce((list, w) => withWin(list, w, WINS.account), had)).catch(() => {}); }, WINS.saveMs);
  } catch { /* this device's word stands */ }
  return true;
}
