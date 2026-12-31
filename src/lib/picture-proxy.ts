// What /api/picture may pass through (launch audit, 2026-12-20, finding 3). It serves pictures from other sites on
// our own address, so it must never serve anything a browser would run: SVG can carry script, and some of its hosts
// (Discord's) hold files anyone uploaded. Only plain picture formats, and headers that stop the browser guessing.

/** The other sites whose pictures the app shows. */
const HOSTS = ['i.ytimg.com', 'img.youtube.com', 'yt3.ggpht.com', 'cdn.discordapp.com', 'media.discordapp.net', 'lh3.googleusercontent.com'];
/** Where our own storage keeps its public pictures. */
const PUBLIC = '/storage/v1/object/public/';

/** The address, if it's a picture we pass through: one of the sites above, or a public picture in our own storage (`own` is its
 *  address). Else null. */
export function passThroughUrl(address: string | null, own: string | undefined): URL | null {
  let url: URL, ours = '';
  try { url = new URL(address ?? ''); } catch { return null; }
  try { ours = own ? new URL(own).host : ''; } catch { /* not set up: only the other sites */ }
  if (url.protocol !== 'https:') return null;
  if (HOSTS.includes(url.host)) return url;
  // Dots and slashes are always written plainly in our pictures' addresses.
  return ours && url.host === ours && url.pathname.startsWith(PUBLIC) && !/%(2e|2f|5c)/i.test(url.pathname) ? url : null;
}

const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];

/** The picture's type, cleaned, if it's one we pass through; else null. */
export function passThroughType(contentType: string | null): string | null {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase();
  return TYPES.includes(type) ? type : null;
}

/**
 * Headers for a passed-through picture: its type only, nothing that could run, kept a day. next.config.ts sets the
 * same content policy for /api/picture, because its site-wide headers would otherwise replace this one.
 */
export function passThroughHeaders(type: string): Record<string, string> {
  return {
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'public, max-age=86400, s-maxage=86400',
  };
}
