// How far each chat was read, as this device last knew (Build 38). The database has the real marks; this one is there at
// once, so a chat opens in its place in the first frame. For a visitor who isn't signed in, it's the only one.

const KEY = 'village:read-marks', MAX = 200;
interface Kept { who: string; at: Record<string, number> }

function read(): Kept | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null;
    return v && typeof v.at === 'object' && v.at ? v : null;
  } catch { return null; }
}
/** `chat`: refId. `who`: a villager's id, null signed out, undefined while that isn't known yet (whoever was last here). */
export function deviceMark(who: string | null | undefined, chat: string): number | undefined {
  const v = read(), n = v && (who === undefined || v.who === (who ?? '')) ? v.at[chat] : undefined;
  return typeof n === 'number' ? n : undefined;
}
export function saveDeviceMark(who: string | null, chat: string, upto: number) {
  const v = read(), { [chat]: had = 0, ...rest } = v?.who === (who ?? '') ? v.at : {};
  // The latest at the end, the oldest dropped.
  const at = Object.fromEntries([...Object.entries(rest).slice(1 - MAX), [chat, Math.max(had, upto)]]);
  try { localStorage.setItem(KEY, JSON.stringify({ who: who ?? '', at })); } catch { /* storage unavailable: the database still knows */ }
}
