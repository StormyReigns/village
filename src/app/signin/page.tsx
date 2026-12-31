import { Suspense } from 'react';
import type { Metadata } from 'next';
import { TopBar } from '@/components/Logo';
import { privateMeta } from '@/lib/page-meta';
import { SignInPanel } from './SignInPanel';

export const metadata: Metadata = privateMeta('Sign in');

// A full page for signing in, used when a sign-in link fails or someone lands here directly.
export default function SignInPage() {
  return (
    <>
    <TopBar at={{ here: 'Sign in' }} />
    <main className="mx-auto w-full max-w-md px-4 pb-16 pt-6">
      <section className="surface rounded-2xl p-5 sm:p-6">
        <h1 className="font-display text-3xl">Join the village</h1>
        <div className="mt-4">
          <Suspense><SignInPanel /></Suspense>
        </div>
      </section>
    </main>
    </>
  );
}
