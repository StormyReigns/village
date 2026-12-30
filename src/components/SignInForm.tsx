'use client';

import { useState } from 'react';
import { Mail } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase/config';

function callbackUrl(next: string) {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

/** The pop-up's card: clear of every edge of a phone, never taller than the screen. */
export const SIGN_IN_CARD = 'rise m-3 max-h-[calc(100dvh-1.5rem)] w-full min-w-0 max-w-sm overflow-y-auto rounded-[1.75rem] bg-card p-5 shadow-soft mb-[max(0.75rem,env(safe-area-inset-bottom))]';

/** Asks Supabase which sign-in methods are switched on (a public settings endpoint). */
async function discordEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY } });
    const json = await res.json();
    return Boolean(json?.external?.discord);
  } catch {
    return true; // can't tell: let Supabase decide
  }
}

/** Supabase's answer when an email has no account and email links may not make one. */
function newHere(error: { message: string; code?: string }): boolean {
  return error.code === 'otp_disabled' || /signups? not allowed|user not found/i.test(error.message);
}

/** Discord sign-in, which is how new accounts are made, and an emailed one-time link for someone who has one. Used in the pop-up and on /signin. */
export function SignInForm({ next }: { next: string }) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<{ kind: 'idle' | 'busy' | 'sent' | 'error'; text?: string }>({ kind: 'idle' });

  const discord = async () => {
    const db = browserClient();
    if (!db) return setStatus({ kind: 'error', text: "Sign-in isn't connected on this copy of the site." });
    setStatus({ kind: 'busy' });
    if (!(await discordEnabled())) return setStatus({ kind: 'error', text: "Discord sign-in isn't switched on yet. If you already have an account, use the email link." });
    const { error } = await db.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: callbackUrl(next) } });
    if (error) setStatus({ kind: 'error', text: /not enabled|provider/i.test(error.message) ? "Discord sign-in isn't switched on yet. If you already have an account, use the email link." : error.message });
  };

  const emailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setStatus({ kind: 'error', text: 'Enter your email address, like name@example.com.' });
    const db = browserClient();
    if (!db) return setStatus({ kind: 'error', text: "Sign-in isn't connected on this copy of the site." });
    setStatus({ kind: 'busy' });
    // Email links land on /auth/confirm, which waits for a tap before signing in.
    const emailRedirectTo = `${window.location.origin}/auth/confirm?next=${encodeURIComponent(next)}`;
    // Email links only sign in villagers who already have an account. New accounts come from Discord
    // (launch audit, 2026-12-20), so nobody can make a pile of accounts from throwaway addresses.
    const { error } = await db.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo, shouldCreateUser: false } });
    if (error) setStatus({ kind: 'error', text: newHere(error) ? 'New here? Join with Discord.'
      : /rate limit/i.test(error.message) ? 'Too many links sent recently. Try again in a little while.' : error.message });
    else setStatus({ kind: 'sent', text: `Check ${email.trim()} for a sign-in link. It works once, on this device.` });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <button onClick={discord} disabled={status.kind === 'busy'}
        className="rounded-full bg-[#5865F2] px-5 py-3 font-bold text-white hover:brightness-105">
        New here? Join with Discord
      </button>
      <form onSubmit={emailLink} className="grid grid-cols-[minmax(0,1fr)] gap-1.5 border-t border-line pt-3">
        <label htmlFor="signin-email" className="text-sm text-muted">Already a villager? <span className="font-bold text-ink">Email me a link</span></label>
        <div className="flex gap-2">
          <input id="signin-email" type="email" autoComplete="email" value={email}
            onChange={(e) => { setEmail(e.target.value); if (status.kind === 'error') setStatus({ kind: 'idle' }); }}
            placeholder="name@example.com" aria-invalid={status.kind === 'error' || undefined}
            className="min-w-0 flex-1 rounded-full bg-card-2 px-3.5 py-2 outline-none ring-1 ring-line placeholder:text-muted focus:ring-2 focus:ring-sky" />
          <button disabled={status.kind === 'busy'} className="btn-quiet inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-bold">
            <Mail size={16} aria-hidden="true" /> Send
          </button>
        </div>
      </form>
      {status.text && (
        <p role="status" className={'rounded-2xl px-4 py-3 text-sm ' + (status.kind === 'error' ? 'bg-berry-soft text-berry' : 'bg-leaf-soft text-leaf')}>{status.text}</p>
      )}
      <p className="text-xs text-muted">Signing in makes you a villager. You can chat, vote and suggest fixes, and your contributions earn credit.</p>
    </div>
  );
}
