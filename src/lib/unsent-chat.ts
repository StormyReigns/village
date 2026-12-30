// What's typed in a chat's box and not sent yet (Build 28): kept per chat for this tab, so jumping to another chat and
// back loses nothing. Its pictures and poll are kept while the page lives; the words survive a refresh too.

const KEY = 'village:unsent-chat:';
interface Words { text: string; picked: { label: string; mark: '#' | '@'; token: string }[]; spoiler: boolean }
export interface Unsent<Rest = unknown> extends Words { rest?: Rest }

const live = new Map<string, Unsent>();

/** What this page still has of it (nothing on the server, and nothing right after a refresh). `keys`: the chat's own
 *  name, then older names it may have been written under (a new entry's update, before it was published). */
export const recall = <R>(keys: string[]) => keys.map((k) => live.get(k)).find(Boolean) as Unsent<R> | undefined;
/** What a refresh left. */
export function recallWords(keys: string[]): Words | null {
  for (const k of keys) {
    try {
      const v = JSON.parse(sessionStorage.getItem(KEY + k) ?? 'null') as Words | null;
      if (v && typeof v.text === 'string' && Array.isArray(v.picked)) return v;
    } catch { /* nothing kept */ }
  }
  return null;
}
/** Whether a chat has something written and not sent, for its "Draft" tag on the forum home. */
export function hasUnsent(keys: string[]): boolean {
  const v = recall(keys);
  // This page only keeps what isn't empty: words, or pictures or a poll without any.
  return v ? Boolean(v.text.trim()) || !v.text : Boolean(recallWords(keys)?.text.trim());
}
export function forget(keys: string[]) {
  for (const k of keys) {
    live.delete(k);
    try { sessionStorage.removeItem(KEY + k); } catch { /* storage unavailable */ }
  }
}
export function remember(keys: string[], v: Unsent, empty: boolean) {
  if (empty) { forget(keys); return; }
  live.set(keys[0], v);
  try { sessionStorage.setItem(KEY + keys[0], JSON.stringify({ text: v.text, picked: v.picked, spoiler: v.spoiler })); } catch { /* this page only */ }
}
