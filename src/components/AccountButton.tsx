'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { usePathname } from 'next/navigation';
import { LogOut, UserPen, X } from 'lucide-react';
import { hasPowers, isStaff, seenAs, signOut, useAccount, type Villager } from './useVillager';
import { setViewAs, useViewAsSetting, type ViewAs } from './viewAs';
import { ModPowers, ViewAsReminder } from './ModPowers';
import { SignInForm } from './SignInForm';
import { Avatar } from './Avatar';
import { Overlay } from './Overlay';

/** The inbox bell. Only someone signed in has one, and it shows once its news is in, so its code comes after the page's own.
 *  Fetched here, not with lazy() and Suspense: React holds updates back while those wait, and the front page's banner
 *  is one of them (2026-12-24). */
let loaded: ComponentType<{ dark?: boolean }> | null = null;
function LateBell({ dark }: { dark: boolean }) {
  const [Bell, setBell] = useState(() => loaded);
  useEffect(() => {
    if (Bell) return;
    let gone = false;
    // Without a connection there's no news either: the next page tries again.
    import('./Inbox').then((m) => { loaded = m.InboxBell; if (!gone) setBell(() => m.InboxBell); }, () => {});
    return () => { gone = true; };
  }, [Bell]);
  return Bell && <Bell dark={dark} />;
}

/**
 * "Sign in" when signed out; your avatar with a small menu when signed in. Moderators find their
 * powers (the Staff room, "see the site as") in that menu, and see what the "see it as" choice shows.
 */
/**
 * `quiet` shows "Sign in" as a plain text link, for headers where it shouldn't compete.
 * `dark` suits it to the ink top bar.
 * `next`: where signing in comes back to, if not this page.
 */
export function AccountButton({ quiet = false, dark = false, next }: { quiet?: boolean; dark?: boolean; next?: string }) {
  const real = useAccount();
  const view = useViewAsSetting();
  if (!hasPowers(real)) return <Account villager={real} quiet={quiet} dark={dark} next={next} />;
  return (
    <>
      <Account villager={seenAs(real, view)} quiet={quiet} dark={dark} next={next} powers={view} staff={isStaff(real)} />
      <ViewAsReminder view={view} />
    </>
  );
}

function Account({ villager, quiet, dark, next, powers, staff = false }: { villager: Villager | null | undefined; quiet: boolean; dark: boolean; next?: string; powers?: ViewAs; staff?: boolean }) {
  const path = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open && !menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); setMenu(false); } };
    const onClick = (e: MouseEvent) => { if (menu && !box.current?.contains(e.target as Node)) setMenu(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', onClick); };
  }, [open, menu]);

  if (villager === undefined) return <span className={'inline-block h-9 w-10 rounded-full sm:w-20 ' + (dark ? 'bg-white/10' : 'bg-card-2')} aria-hidden="true" />;

  if (!villager) {
    // A moderator seeing the site as a visitor is still signed in: "Sign in" just brings them back.
    const signIn = () => (powers === 'visitor' ? setViewAs('self') : setOpen(true));
    return (
      <>
        <button onClick={signIn} className={quiet ? 'shrink-0 whitespace-nowrap rounded-full px-2 py-2 text-sm font-bold ' + (dark ? 'text-white/85 hover:text-white' : 'text-muted hover:text-ink') : 'btn-primary rounded-full px-4 py-2 text-sm font-bold'}>Sign in</button>
        {open && (
          <Overlay onClose={() => setOpen(false)}>
            <div role="dialog" aria-modal="true" aria-label="Sign in" onClick={(e) => e.stopPropagation()}
              className="rise w-full max-w-md rounded-t-[2rem] bg-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-soft sm:rounded-[2rem] sm:pb-6">
              <div className="mb-4 flex items-center gap-3">
                <h2 className="font-display text-2xl">Join the village</h2>
                <button onClick={() => setOpen(false)} className="ml-auto grid size-9 place-items-center rounded-full bg-card-2" aria-label="Close"><X size={18} aria-hidden="true" /></button>
              </div>
              <SignInForm next={next ?? path} />
            </div>
          </Overlay>
        )}
      </>
    );
  }

  // A new account still has its placeholder name (villager_1a2b3c4d) until they pick one.
  const fresh = villager.username.startsWith('villager_');
  return (
    <div ref={box} className="relative flex items-center sm:gap-1">
      {/* Replies to your questions, and other news for you (src/components/Inbox.tsx). */}
      <LateBell dark={dark} />
      <button onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={`Signed in as ${villager.displayName}`}
        className="btn-quiet flex items-center gap-2 rounded-full p-1 text-sm font-bold sm:pr-3">
        <span className="relative">
          <Avatar name={villager.displayName} url={villager.avatarUrl} />
          {fresh && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-berry ring-2 ring-card" aria-hidden="true" />}
        </span>
        {/* On phones just the avatar, so the bar has room for the bell; the name is in the menu. */}
        <span className="hidden max-w-28 truncate sm:inline">{villager.displayName}</span>
      </button>
      {menu && (
        <div className={'surface pop absolute right-0 top-full z-40 mt-2 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl p-2 text-sm text-ink ' + (powers ? 'w-72' : 'w-56')}>
          <p className="px-3 py-2">
            <span className="block font-bold">{villager.displayName}</span>
            <span className="block text-muted">@{villager.username}{villager.isFounder ? ' · Founder' : ''}</span>
          </p>
          <Link href="/me" onClick={() => setMenu(false)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left font-bold hover:bg-card-2">
            <UserPen size={16} aria-hidden="true" /> {fresh ? 'Choose your name' : 'Your profile'}
            {fresh && <span className="ml-auto size-2 rounded-full bg-berry" aria-hidden="true" />}
          </Link>
          <button onClick={async () => { await signOut(); setMenu(false); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left font-bold hover:bg-card-2">
            <LogOut size={16} aria-hidden="true" /> Sign out
          </button>
          {powers && <ModPowers view={powers} staff={staff} close={() => setMenu(false)} />}
        </div>
      )}
    </div>
  );
}
