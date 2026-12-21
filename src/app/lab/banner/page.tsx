import type { Metadata } from 'next';
import { getGames } from '@/lib/games-data';
import { listed } from '@/data/games';
import { withCovers } from '@/lib/pictures';
import { LiveBanner } from '@/components/home/BannerParts';
// The Fantasy skin's styles load with the game app; the sample shows it too.
import '@/app/skins/fantasy.css';

export const metadata: Metadata = { title: 'Banner in each skin', robots: { index: false } };

const LOOKS = [
  { skin: undefined, label: 'Clean' },
  { skin: 'pixel', label: 'Pixel' },
  { skin: 'fantasy', label: 'Fantasy' },
] as const;

// The front page's banner (Build 19, docs/home.md) in each skin, to check it keeps to the skin's colors. The front
// page itself has no skin today; skins are picked per game. Not linked from the site.
export default async function BannerLab() {
  const games = withCovers(listed(await getGames())).sort((a, b) => a.popularity - b.popularity);
  return (
    <main className="grid gap-8 pb-16">
      {LOOKS.map((l) => (
        <section key={l.label} aria-label={`${l.label} look`} data-skin={l.skin} className="bg-paper pb-6 text-ink">
          <h2 className="mx-auto max-w-6xl px-4 py-2 text-sm font-bold uppercase tracking-wide text-muted sm:px-6">{l.label}</h2>
          <LiveBanner games={games} />
        </section>
      ))}
    </main>
  );
}
