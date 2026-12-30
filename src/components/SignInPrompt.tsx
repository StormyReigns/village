'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { Overlay } from './Overlay';
import { SignInForm } from './SignInForm';

/**
 * "Sign in to …" for visitors: a sheet over the page (CLAUDE.md, "Workshop simplicity"), so a player halfway through
 * a fix never leaves it. What they wrote stays on the page (and on this device). An emailed link signs this tab in
 * when they come back to it (useAccount looks again); Discord comes back to the return address.
 * `back` adds to the return address, e.g. "?resume=1" to reopen a form afterwards; `next` is a whole return address
 * instead. `forWhat` says why, e.g. "send your fix to Hingosh".
 */
export function SignInPrompt({ children, back = '', next, forWhat, className = 'btn-primary inline-flex rounded-full px-4 py-2 text-sm font-bold' }: {
  children: React.ReactNode; back?: string; next?: string; forWhat?: string; className?: string;
}) {
  const here = usePathname() || '/';
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>{children}</button>
      {open && <SignInSheet next={next ?? here + back} forWhat={forWhat} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The sign-in sheet: Discord or an emailed link, over whatever the player was doing. */
export function SignInSheet({ next, forWhat, title = 'Sign in to send', kept = 'What you wrote stays right here.', onClose }: {
  next: string; forWhat?: string; /** With `forWhat`: the heading, and what happens to what they did. */ title?: string; kept?: string; onClose: () => void;
}) {
  // Escape closes this sheet only, never the chat or form under it, wherever the keyboard is: the button that opened it is
  // often still the one with it. Heard first, before anything on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <Overlay onClose={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Sign in" onClick={(e) => e.stopPropagation()}
        className="rise w-full max-w-md rounded-t-[2rem] bg-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-soft sm:rounded-[2rem] sm:pb-6">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="font-display text-2xl">{forWhat ? title : 'Join the village'}</h2>
          <button type="button" onClick={onClose} className="ml-auto grid size-9 place-items-center rounded-full bg-card-2" aria-label="Close"><X size={18} aria-hidden="true" /></button>
        </div>
        {forWhat && <p className="mb-4 rounded-2xl bg-leaf-soft px-4 py-3 text-sm text-leaf">Sign in to {forWhat}. {kept}</p>}
        <SignInForm next={next} />
      </div>
    </Overlay>
  );
}
