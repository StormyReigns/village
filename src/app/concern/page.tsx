import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AccountButton } from '@/components/AccountButton';
import { TopBar } from '@/components/Logo';
import { siteMeta } from '@/lib/page-cards';
import { ConcernForm } from '@/components/concern/ConcernForm';

export const metadata: Metadata = siteMeta('concern');

// The full form for rights holders (docs/staff.md, "Concerns"). What it was opened from is in the address, so it's read inside <Suspense>.
export default function ConcernPage() {
  return (
    <>
      <TopBar at={{ here: 'Report a concern' }} actions={<AccountButton quiet dark />} />
      <main className="mx-auto w-full max-w-xl px-4 pb-20 pt-6">
        <h1 className="font-display text-3xl leading-tight">Report a concern</h1>
        <p className="mt-2 text-muted">Is something on Village your work, or about you? Tell us here. You don’t need an account.</p>
        <Suspense fallback={<div className="shimmer mt-6 h-[40rem] rounded-2xl" />}><ConcernForm /></Suspense>
      </main>
    </>
  );
}
