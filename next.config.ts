import { HTML_LIMITED_BOT_UA_RE } from 'next/dist/shared/lib/router/utils/html-bots';
import type { NextConfig } from "next";
import { existsSync } from "node:fs";
import { isLocal, live } from "./scripts/local/is-local.mjs";
import { homeRewrites } from "./src/lib/home-switch";
import { chatLinkRewrites } from "./src/lib/chat-links";
import { freshRoutes, gamesAndPages } from "./src/lib/fresh";
import { normalizeMetadataRoute } from "next/dist/lib/metadata/get-metadata-route";

// Pictures people upload live in our Supabase storage. Next's optimizer serves them shrunk to the
// size a piece shows them at (src/components/Piece.tsx), sharp instead of scaled down in the browser.
// Only our own public storage is allowed; copies are kept for 31 days.
const storage = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL('/storage/v1/object/public/**', process.env.NEXT_PUBLIC_SUPABASE_URL) : null;

// The browser tests' copy of the site (scripts/test-site.mjs) has its own build folder, and its database, so its pictures
// too, on this computer. Nothing else sets this.
const testDist = process.env.VILLAGE_TEST_DIST;

// On Matt's PC the site uses the database on that PC, and the live one only when asked for by name (npm run dev:live,
// docs/local-database.md). Vercel has no .env.local, so none of this is about the live site.
const onThisPc = existsSync('.env.local') && isLocal(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
if (existsSync('.env.local') && storage && !onThisPc && !live) {
  throw new Error(`.env.local points at ${storage.hostname}, which isn't on this PC. Run npm run db:start to set it right, or npm run dev:live for the live database on purpose (docs/local-database.md).`);
}

const nextConfig: NextConfig = {
  ...(testDist ? { distDir: testDist, typescript: { tsconfigPath: process.env.VILLAGE_TEST_TSCONFIG } } : {}),
  // A phone on the same Wi-Fi opens `npm run dev` by this PC's address, the one the database here has too.
  ...(onThisPc && storage ? { allowedDevOrigins: [storage.hostname] } : {}),
  /* config options here */
  cacheComponents: true,
  // Next's own badge in the corner (local development only) sat over the page and took clicks meant for it on a
  // phone-sized screen. Errors still show.
  devIndicators: false,
  images: {
    remotePatterns: storage ? [storage] : [],
    ...(testDist || onThisPc ? { dangerouslyAllowLocalIP: true } : {}),
    qualities: [75],
    minimumCacheTTL: 2678400,
  },
  partialPrefetching: true,
  // A title that's worked out for each visit (an entry, a pasted chat) is sent after the page's top, unless the reader is on this list: Next's own
  // (node_modules/next/dist/shared/lib/router/utils/html-bots.js), and the apps it leaves out that draw a card from the top alone (Build 74).
  htmlLimitedBots: new RegExp(`${HTML_LIMITED_BOT_UA_RE.source}|TelegramBot|Mastodon|Cardyb|Pinterest|Viber|Snapchat|Iframely|Embedly`, 'i'),
  // Production builds merge modules into one scope ("scope hoisting"); with the import loop between TextLinks,
  // Peek, EntryPanel and CharacterCard, the merged module read lib/stats before it had loaded, and an item's full
  // card crashed (statFacts "is not a function"), only in production (2026-12-13, the Items redesign). Dev mode
  // never merges, which is why it never showed there. Off until that loop is untangled.
  experimental: { turbopackScopeHoisting: false },
  // The phone app's service worker (public/sw.js) is always fetched fresh, so an update reaches
  // everyone on their next visit.
  // Every page also says (launch audit, 2026-12-20, finding 8): no other site may show it in a frame (so nobody can
  // trick a moderator into clicking a Workshop button under a decoy), the browser never guesses a file's type, and
  // links out send only our address, not the page. A full content policy (CSP) is a later step: it needs a
  // report-only trial first, so it doesn't break YouTube, Supabase or the share pictures.
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ] }, {
      // Pictures from other sites, passed through our address (src/lib/picture-proxy.ts): nothing in them may run.
      // Listed after the rule above so it wins: these headers replace the route's own.
      source: '/api/picture',
      headers: [{ key: 'Content-Security-Policy', value: "default-src 'none'; sandbox; frame-ancestors 'none'" }],
    }, {
      // The reactions' pictures never change (their name is the emoji's), so a browser asks for each once.
      source: '/reactions/:file*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    }, { source: '/sw.js', headers: [
      { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
      { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
    ] }];
  },
  // Browsers still ask for /favicon.ico now and then (going Back, say) even though every page names its icon
  // (src/app/icon.png); it was a 404, which the browser tests count as an error (Build 22, 2026-12-21).
  async rewrites() {
    return {
      // Which front page "/" shows (Build 37): the switch is src/lib/home-switch.ts.
      // And a link to a chat has the chat's own title (Build 74): src/lib/chat-links.ts.
      // Last, an address under /g/ that isn't there, or wasn't yet as this was built (Build 84): src/lib/fresh.ts. A game's share picture
      // (src/app/g/[game]/(app)/opengraph-image.tsx) looks like a Page's address, by the name Next gives it.
      beforeFiles: [...homeRewrites(), ...chatLinkRewrites(), ...freshRoutes(await gamesAndPages(), [normalizeMetadataRoute('/g/[game]/(app)/opengraph-image').split('/').at(-2)!])],
      // The database's posts to Discord name the old logo's address for their picture (discord_flush, market_day_post): it has the app's icon now.
      afterFiles: [{ source: '/favicon.ico', destination: '/icon.png' }, { source: '/village/logo.png', destination: '/icons/icon-512.png' }],
      fallback: [],
    };
  },
  // The game app used to live at /g/<game>/p, and before that had block and card pages.
  async redirects() {
    return [
      // Town Hall became the site forum (Build 26, docs/forums.md).
      { source: '/town-hall', destination: '/forum', permanent: false },
      { source: '/g/:game/p', destination: '/g/:game', permanent: false },
      { source: '/g/:game/p/:page', destination: '/g/:game/:page', permanent: false },
      { source: '/g/:game/b/:block', destination: '/g/:game', permanent: false },
      { source: '/g/:game/c/:card', destination: '/g/:game', permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
