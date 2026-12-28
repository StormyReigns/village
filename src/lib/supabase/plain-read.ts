// A browser asks permission (a request of its own, OPTIONS) before it sends another site anything with headers of ours on it:
// once for every address, again after an hour. That was 28 of the 64 requests of a signed-out visitor's two minutes
// (2026-12-27, docs/database-use.md), and a second trip before each answer. A signed-out read has nothing in its headers the
// address can't say, so it goes as a plain request: the public key in the address, as the page's own early reads do
// (src/lib/early-chat.ts). Signed in, who you are has to be in a header, so those stay as they are.

/** Headers our database client adds that a signed-out read can do without. */
const SPARE = new Set(['apikey', 'authorization', 'x-client-info']);

/** The same read as a plain request, or null when it has to go as it is. `key` is the public one. */
export function asVisitor(url: string, headers: Headers, key: string): { url: string; headers: Record<string, string> } | null {
  if (!key || (headers.get('authorization') ?? `Bearer ${key}`) !== `Bearer ${key}` || !/\/rest\/v1\/[^?]/.test(url)) return null;
  const kept: Record<string, string> = {};
  for (const [name, value] of headers) {
    if (SPARE.has(name)) continue;
    // Which part of the database: the one it's always in, unless said otherwise.
    if (name === 'accept-profile' && value === 'public') continue;
    // The one header of ours any site may be sent. Anything else changes the question.
    if (name !== 'accept') return null;
    kept.accept = value;
  }
  return { url: `${url}${url.includes('?') ? '&' : '?'}apikey=${encodeURIComponent(key)}`, headers: kept };
}
