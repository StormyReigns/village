import { Suspense, type ReactNode } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { FRESH } from '@/lib/fresh';

/** A page drawn for this visit and kept nowhere, for an address the site wasn't built with (src/lib/fresh.ts). */
export function Fresh({ params, fallback, children }: { params: Promise<{ fresh: string }>; fallback: ReactNode; children: ReactNode }) {
  return <Suspense fallback={fallback}><Visit params={params}>{children}</Visit></Suspense>;
}

async function Visit({ params, children }: { params: Promise<{ fresh: string }>; children: ReactNode }) {
  await connection();
  if ((await params).fresh !== FRESH) notFound();
  return children;
}
