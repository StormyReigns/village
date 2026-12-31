import { Suspense } from 'react';
import type { Metadata } from 'next';
import { LongListSample } from './LongListSample';
// The Fantasy skin's styles load with the game app; the sample shows it too.
import '@/app/skins/fantasy.css';

export const metadata: Metadata = { title: 'Long list sample', robots: { index: false } };

// A made-up Page with 394 creatures, in the app's own frame (docs/blocks/characters.md, "A long cast"), to try, test and measure a
// long list without putting anything in a database. In the address: `n` how many (40 is a short one), `two` a second, short
// Block under it, `skin`, `view` the view its Builders chose, `bare` nobody has a picture. Not linked from the site.
export default function LongListLab() {
  return <Suspense><LongListSample /></Suspense>;
}
