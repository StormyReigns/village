// A visitor's like, kept on this device while they sign in (docs/blocks/videos.md, "Likes"). In localStorage, because an emailed
// sign-in link can open in another tab. An hour, so an old tap never comes back as a surprise.
const KEY = 'village:video-like', KEEP_MS = 60 * 60 * 1000;

export function keepLike(id: string) {
  try { localStorage.setItem(KEY, JSON.stringify({ id, at: Date.now() })); } catch { /* private mode: they tap again */ }
}

/** The kept like, if it's for one of these videos. Taken once: whoever asks first gets it. */
export function takeLike(ids: string[]): string | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { id?: unknown; at?: unknown } | null;
    if (!kept) return null;
    const fresh = typeof kept.id === 'string' && typeof kept.at === 'number' && Date.now() - kept.at < KEEP_MS;
    if (fresh && !ids.includes(kept.id as string)) return null;
    localStorage.removeItem(KEY);
    return fresh ? (kept.id as string) : null;
  } catch { return null; }
}
