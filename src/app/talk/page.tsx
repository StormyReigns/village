import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AccountButton } from '@/components/AccountButton';
import { TopBar } from '@/components/Logo';
import { ListLoading } from '@/components/forum/parts';
import { VillageForum } from '@/components/forum/VillageForum';

export const metadata: Metadata = {
  title: 'Village talk',
  description: 'Ideas, bugs and feedback for Village itself.',
};

// Village talk: feedback on the site (docs/forums.md). The address says which topic or chat is open, so it's read inside <Suspense>.
export default function Page() {
  return (
    <>
      <TopBar actions={<AccountButton quiet dark />} />
      <main className="mx-auto w-full max-w-3xl px-4 pb-10 pt-4 sm:px-6">
        <Suspense fallback={<ListLoading />}><VillageForum scope="talk" /></Suspense>
      </main>
    </>
  );
}
