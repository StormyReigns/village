// Which wins have had their confetti (Build 42, docs/forums.md, "Wins"): each once per person. This device keeps them all;
// the account keeps the latest few (Supabase's user metadata, as the hints do), so another device doesn't cheer again.
// Few, because that travels with every signed-in request.

export const WINS = {
  /** Kept on this device, and on the account. */
  device: 300, account: 24,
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

/** True the first time this person sees this win, anywhere; it's theirs from then on. */
export async function takeWin(me: string, win: Win): Promise<boolean> {
  const name = `${me} ${win}`;
  if (taken.has(name)) return false;
  taken.add(name);
  if (device(me).includes(win)) return false;
  keep(me, win);
  try {
    const { browserClient } = await import('./supabase/browser');
    const db = browserClient(), user = (await db?.auth.getUser())?.data.user;
    if (!db || user?.id !== me) return true;
    const had = readList(user.user_metadata?.[META]);
    if (had.includes(win)) return false;
    db.auth.updateUser({ data: { [META]: withWin(had, win, WINS.account) } }).catch(() => {});
  } catch { /* this device's word stands */ }
  return true;
}
