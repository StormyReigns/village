import { oopsOf, sameOops } from './oops';

// An error in this browser, told to our own server (src/app/api/oops), which decides whether it goes further. Without cookies.

/** From one page load: a loop says it once, and a page falling apart says a few things. */
const MOST = 3;
const told = new Set<string>();

export function tellOops(error: unknown) {
  try {
    // One with a digest began on the server, which has told of it, in its own words.
    if (typeof error === 'object' && error !== null && 'digest' in error) return;
    const o = oopsOf(error, location.pathname, process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? '');
    if (!o || told.size >= MOST || told.has(sameOops(o))) return;
    told.add(sameOops(o));
    fetch('/api/oops', { method: 'POST', credentials: 'omit', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }).catch(() => {});
  } catch { /* telling of an error never makes another */ }
}
