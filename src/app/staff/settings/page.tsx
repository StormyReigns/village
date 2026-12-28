import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AccountButton } from '@/components/AccountButton';
import { TopBar } from '@/components/Logo';
import { StaffSettings } from '@/components/staff/StaffSettings';

export const metadata: Metadata = { title: 'Settings', robots: { index: false, follow: false } };

// The village's settings, and each game's (docs/staff.md, "Settings"), for ArchMods and the Admin. The database decides who may read
// and change them (staff_limits, set_limit), so this page is only a shell.
export default function StaffSettingsPage() {
  return (
    <>
      <TopBar at={{ here: 'Settings' }} actions={<AccountButton quiet dark />}>
        <span className="hidden h-6 w-px bg-white/20 sm:block" aria-hidden="true" />
        <span className="min-w-0 truncate font-bold">Settings</span>
      </TopBar>
      <Suspense fallback={<main className="mx-auto h-96 w-full max-w-2xl px-4 pt-6" />}><StaffSettings /></Suspense>
    </>
  );
}
