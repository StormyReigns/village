// Hints that show a new gesture in the moment, right where it happens (Matt's teaching rules, Build 28): the thing itself
// moves, once the player has paused, and it stops for good once they've done it or seen it a few times. This keeps
// count; useHint (src/components/useHint.ts) is the timing. Remembered on this device and, when signed in, on the
// account (Supabase's user metadata, like the Home button's side), so no table is needed. The Home button's own idle
// hint (Build 23) came first and keeps its own count.

export interface HintCount { shown: number; done: boolean }
export const HINTS_KEY = 'village:hints';
const META = 'hints';

const NONE: HintCount = { shown: 0, done: false };
type Counts = Record<string, HintCount>;

export const mayShow = (c: HintCount | undefined, max: number) => !c?.done && (c?.shown ?? 0) < max;
/** This device's count and the account's, together: whichever has seen more. */
export function joinCounts(a: Counts, b: unknown): Counts {
  const out: Counts = { ...a };
  if (b && typeof b === 'object') {
    for (const [k, v] of Object.entries(b as Record<string, Partial<HintCount> | null>)) {
      const mine = out[k] ?? NONE;
      out[k] = { shown: Math.max(mine.shown, Number(v?.shown) || 0), done: mine.done || v?.done === true };
    }
  }
  return out;
}

function device(): Counts {
  try { return joinCounts({}, JSON.parse(localStorage.getItem(HINTS_KEY) ?? '{}')); } catch { return {}; }
}
function keep(all: Counts) {
  try { localStorage.setItem(HINTS_KEY, JSON.stringify(all)); } catch { /* this visit only */ }
}

async function account() {
  // Loaded only when a hint is due.
  const { browserClient } = await import('./supabase/browser');
  const db = browserClient();
  const session = (await db?.auth.getSession())?.data.session;
  return db && session ? { db, saved: session.user.user_metadata?.[META] as unknown } : null;
}

/** What this person has seen, their account's count included. */
export async function readHint(name: string): Promise<HintCount> {
  try {
    const a = await account();
    if (a) keep(joinCounts(device(), a.saved));
  } catch { /* this device's count stands */ }
  return device()[name] ?? NONE;
}

async function change(name: string, next: (c: HintCount) => HintCount) {
  const all = device(), was = all[name] ?? NONE, now = next(was);
  if (now.shown === was.shown && now.done === was.done) return;
  keep({ ...all, [name]: now });
  try {
    const a = await account();
    if (a) await a.db.auth.updateUser({ data: { [META]: joinCounts(device(), a.saved) } });
  } catch { /* kept on this device */ }
}
export const hintShown = (name: string) => change(name, (c) => ({ ...c, shown: c.shown + 1 }));
/** They've done it: never hinted again. */
export const hintDone = (name: string) => change(name, (c) => ({ ...c, done: true }));
