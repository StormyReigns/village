import type { MetadataRoute } from 'next';
import { getGames } from '@/lib/games-data';
import { listed } from '@/data/games';
import { ICONS } from '@/lib/site';

// The phone app: "Add to Home Screen" (or Chrome's Install) turns the site into an app with the
// logo as its icon, opening full screen. Pages you've opened keep working offline (public/sw.js).
// Icons come from the logo via scripts/build-logo.ts.
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  return {
    name: 'Village',
    short_name: 'Village',
    description: 'Community-built companion apps for the games you love.',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f4f5f7',
    // No theme_color: one color for the whole app is what an iPhone painted behind the clock whatever the look. Each page says its own (HeaderColor).
    icons: [
      { src: `/icons/icon-192.png?v=${ICONS}`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `/icons/icon-512.png?v=${ICONS}`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `/icons/icon-maskable-512.png?v=${ICONS}`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    // Long-press the icon to jump straight into a game.
    shortcuts: listed(await getGames()).map((g) => ({ name: g.shortTitle, url: `/g/${g.id}`, icons: [{ src: `/icons/icon-192.png?v=${ICONS}`, sizes: '192x192' }] })),
  };
}
