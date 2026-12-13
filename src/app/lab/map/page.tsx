import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MapSample } from './MapSample';
// The Fantasy skin's styles load with the game app; the sample shows it too.
import '@/app/skins/fantasy.css';

export const metadata: Metadata = { title: 'Map sample', robots: { index: false } };

// The World map (docs/blocks/world.md) with a made-up picture and places, so it can be tried on
// a computer and a phone before any game has a map picture. Not linked from the site.
export default function MapLab() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="font-display text-2xl">Map sample</h1>
      <p className="text-sm text-muted">A made-up world. Tap a pin; zoom with two fingers, Ctrl + wheel or the buttons. &ldquo;On a table&rdquo; is the same map photographed at a slant: straighten it, then add labels and zones (kept on this device).</p>
      <Suspense><MapSample /></Suspense>
    </main>
  );
}
