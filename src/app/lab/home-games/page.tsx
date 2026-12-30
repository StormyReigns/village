import type { Metadata } from 'next';
import type { Game } from '@/data/games';
import { HomeFind } from '@/components/home/HomeFind';
import { HomeTiles } from '@/components/home/HomeTiles';

export const metadata: Metadata = { title: 'Home with many games', robots: { index: false } };

// The home's stage once there are plenty of games, the search first (docs/home.md): made-up ones, only to see the shape. They open nothing.
const HUES = ['berry', 'sky', 'leaf', 'sun'] as const;
const NAMES = ['Lantern Vale', 'Star Couriers', 'Mossgate', 'Apex Drift', 'Hollow Tide', 'Paper Kingdoms', 'Ironroot', 'Cloudbreak', 'Night Orchard', 'Rune & Rye', 'Saltwind', 'Tiny Titans'];
const tiles = Array.from({ length: 24 }, (_, i) => ({
  game: {
    id: `made-up-${i + 1}`, title: `${NAMES[i % 12]}${i > 11 ? ' II' : ''}`, shortTitle: `${NAMES[i % 12]}${i > 11 ? ' II' : ''}`, platform: 'Switch 2', releaseDate: '2026-01-01',
    status: 'live', hue: HUES[i % 4], genre: ['Tactics RPG', 'Shooter', 'Open world', 'Racing'][i % 4], popularity: i,
  } satisfies Game,
  peeks: [], live: { entries: 40 + i * 37, waiting: 0 },
}));

export default function Page() {
  return <main className="w-full"><h1 className="p-4 font-display text-xl">The home with 24 games</h1><HomeFind first="search" games={tiles.map((t) => t.game)} gems={<HomeTiles tiles={tiles} />} /></main>;
}
