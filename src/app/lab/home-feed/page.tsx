import type { Metadata } from 'next';
import { HomeFeed } from '@/components/home/HomeFeed';

export const metadata: Metadata = { title: 'Home feed', robots: { index: false } };

// The new home's feed with no fresh builds and one made-up pin (docs/home.md): what it shows when it's quiet.
// The real page's builds and pins are read on the server, so e2e/home-new.spec.ts checks that here.
export default function Page() {
  return <main className="mx-auto w-full max-w-3xl px-4 py-6"><h1 className="font-display text-xl">The feed with no builds</h1><HomeFeed builds={[]} pins={[800021]} /></main>;
}
