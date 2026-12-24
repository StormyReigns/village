import type { Metadata } from 'next';
import { HomeFeed } from '@/components/home/HomeFeed';

export const metadata: Metadata = { title: 'Home feed', robots: { index: false } };

// The new home's feed with no fresh builds (docs/home.md): only threads, and not there at all when there are none either.
// The real page always has builds, so e2e/home-new.spec.ts checks that here.
export default function Page() {
  return <main className="mx-auto w-full max-w-3xl px-4 py-6"><h1 className="font-display text-xl">The feed with no builds</h1><HomeFeed builds={[]} /></main>;
}
