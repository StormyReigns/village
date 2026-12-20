// What /api/picture may pass through (launch audit, 2026-12-20, finding 3). It serves pictures from other sites on
// our own address, so it must never serve anything a browser would run: SVG can carry script, and some of its hosts
// (Discord's) hold files anyone uploaded. Only plain picture formats, and headers that stop the browser guessing.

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
