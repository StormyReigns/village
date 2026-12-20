// Where to send someone after signing in: only a page of our own site (launch audit, 2026-12-20, finding 2).
// A plain "starts with / but not //" check let "/\evil.com" through, which browsers read as "//evil.com", another
// site. Used by the sign-in callback, the sign-in page and the emailed-link page: every redirect target goes here.

const BASE = 'https://village.invalid';

/** `next` if it's a path on this site, else `fallback`. */
export function safeNext(next: string | null | undefined, fallback = '/'): string {
  if (!next || next[0] !== '/' || next.length > 2000) return fallback;
  // Backslashes and control characters (tabs and line breaks are dropped by URL parsers) can turn a path into a host.
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  if (next.startsWith('//')) return fallback;
  try {
    return new URL(next, BASE).origin === BASE ? next : fallback;
  } catch {
    return fallback;
  }
}
