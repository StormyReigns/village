// Chats and forum lists as they were last seen, so one opened again is on screen at once and the database's answer only
// brings it up to date (docs/forums.md, "Fast to open"). Kept for the page, and on the device for a week. Only what
// anyone may read goes in: no removed messages, no votes of your own. Nothing here is ever the last word: whoever
// shows a kept chat always asks the database too.

const NAME = 'village:kept:', LIST = 'village:kept';
export const KEPT = { forDays: 7, onDevice: 24, onPage: 80, maxChars: 200_000 } as const;
interface Row { key: string; at: number }

const page = new Map<string, unknown>();
const waiting = new Map<string, unknown>();
let timer: ReturnType<typeof setTimeout> | undefined;

const device = () => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
function list(store: Storage): Row[] {
  try { const l: unknown = JSON.parse(store.getItem(LIST) ?? '[]'); return Array.isArray(l) ? l.filter((r): r is Row => typeof r?.key === 'string' && typeof r?.at === 'number') : []; } catch { return []; }
}

/** What was kept under this name, if it's still here and not too old. */
export function recall<T>(key: string, now = Date.now()): T | null {
  if (page.has(key)) return page.get(key) as T;
  const store = device();
  if (!store) return null;
  try {
    const row = list(store).find((r) => r.key === key);
    if (!row || now - row.at > KEPT.forDays * 86_400_000) return null;
    const v = JSON.parse(store.getItem(NAME + key) ?? 'null') as T | null;
    if (v) page.set(key, v);
    return v;
  } catch { return null; }
}

/** Keeps it: for this page now, and on the device a moment later, when nothing else is going on. */
export function keep(key: string, value: unknown) {
  page.delete(key);
  page.set(key, value);
  if (page.size > KEPT.onPage) page.delete(page.keys().next().value!);
  waiting.set(key, value);
  clearTimeout(timer);
  timer = setTimeout(() => { if (typeof requestIdleCallback === 'function') requestIdleCallback(() => saveKept(), { timeout: 2000 }); else saveKept(); }, 400);
}

/** Writes what's waiting to the device, dropping the oldest and anything too long to be worth it. */
export function saveKept(now = Date.now()) {
  const store = device(), todo = [...waiting];
  waiting.clear();
  if (!store || !todo.length) return;
  let rows = list(store);
  const drop = (key: string) => { try { store.removeItem(NAME + key); } catch { /* storage unavailable */ } };
  for (const [key, value] of todo) {
    rows = rows.filter((r) => r.key !== key);
    const text = JSON.stringify(value);
    if (text.length > KEPT.maxChars) { drop(key); continue; }
    try { store.setItem(NAME + key, text); rows.push({ key, at: now }); } catch { drop(key); /* full: this page still has it */ }
  }
  for (const old of rows.splice(0, Math.max(0, rows.length - KEPT.onDevice))) drop(old.key);
  try { store.setItem(LIST, JSON.stringify(rows)); } catch { /* full */ }
}

/** Only for tests: forgets the page's own copies. */
export function forgetPage() { page.clear(); waiting.clear(); clearTimeout(timer); }
