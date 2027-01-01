import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AccountButton } from '@/components/AccountButton';
import { TopBar } from '@/components/Logo';
import { siteMeta } from '@/lib/page-cards';
import { ConcernForm } from '@/components/concern/ConcernForm';

export const metadata: Metadata = siteMeta('concern');

// The full form for rights holders (docs/staff.md, "Concerns"), and a message reported without an account ("Reports"). What it was opened from is in the address, so it's read inside <Suspense>.
export default function ConcernPage() {
  return (
    <>
      <TopBar at={{ here: 'Report a concern' }} actions={<AccountButton quiet dark />} />
      <main className="mx-auto w-full max-w-xl px-4 pb-20 pt-6">
        <Suspense fallback={<div className="shimmer h-[46rem] rounded-2xl" />}><ConcernForm /></Suspense>
      </main>
    </>
  );
}
