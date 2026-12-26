'use client';

import { useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { browserClient } from '@/lib/supabase/browser';
import { avatarOf } from '@/lib/avatar';
import { useViewAsSetting, type ViewAs } from './viewAs';

export interface Villager {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  /** The profile's picture setting: null (Discord picture), 'none' (initials), or an uploaded file. */
  picture?: string | null;
  /** Their Discord picture, if they signed in with Discord (offered back on the profile). */
  discordUrl?: string;
  isFounder: boolean;
  /** A moderator for any game, or the whole village. */
  isModerator: boolean;
  /** Games they moderate; null means every game. */
  modGames: (string | null)[];
  /** Chosen as a mod by an ArchMod or the Admin, not only the starter of a game: one of the staff (docs/staff.md, "The team"). */
  appointed?: boolean;
  /** A moderator seeing the site as a villager: their own posts are treated as someone else's. */
  practice?: boolean;
}

/**
 * Who's really signed in, if anyone. `undefined` while checking, `null` when signed out.
 * Sign-in happens in the browser, so pages stay prerendered and fast.
 */
export function useAccount(): Villager | null | undefined {
  const [villager, setVillager] = useState<Villager | null | undefined>(undefined);

  useEffect(() => {
    const db = browserClient();
    if (!db) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no database configured: signed out
      setVillager(null);
      return;
    }
    let cancelled = false;
    let signedIn = false;
    const load = async (user: User | null) => {
      signedIn = Boolean(user);
      if (!user) { if (!cancelled) setVillager(null); return; }
      const [{ data }, mods] = await Promise.all([
        db.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        db.from('moderators').select('game_id, appointed_at').eq('profile_id', user.id),
      ]);
      const meta = user.user_metadata ?? {};
      if (!cancelled) setVillager({
        id: user.id,
        username: data?.username ?? 'villager',
        displayName: data?.display_name || meta.full_name || meta.name || data?.username || 'Villager',
        avatarUrl: avatarOf(data, meta.avatar_url) ?? undefined,
        picture: (data?.picture as string | null) ?? null,
        discordUrl: (data?.avatar_url as string) || meta.avatar_url || undefined,
        isFounder: Boolean(data?.is_founder),
        isModerator: Boolean(mods.data?.length),
        modGames: (mods.data ?? []).map((m) => m.game_id as string | null),
        appointed: (mods.data ?? []).some((m) => Boolean(m.appointed_at)),
      });
    };
    db.auth.getUser().then(({ data }) => load(data.user));
    const { data: sub } = db.auth.onAuthStateChange((_event, session) => { load(session?.user ?? null); });
    // Reload after the villager changes their name.
    const reload = () => { db.auth.getUser().then(({ data }) => load(data.user)); };
    window.addEventListener('village:profile-changed', reload);
    // Signed out, coming back to this tab: an emailed link may have signed in from another tab (the sign-in sheet
    // keeps the player on their page, CLAUDE.md "Workshop simplicity"), so look again.
    const back = () => { if (!signedIn && document.visibilityState === 'visible') reload(); };
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', back);
    return () => {
      cancelled = true; sub.subscription.unsubscribe(); window.removeEventListener('village:profile-changed', reload);
      window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back);
    };
  }, []);

  return villager;
}

/** Whether this account can use moderator powers (the Founder always can). */
export function hasPowers(v: Villager | null | undefined): v is Villager {
  return Boolean(v && (v.isModerator || v.isFounder));
}

/** The mod team: the Admin, the ArchMods and the game mods they chose, not someone who only started a game (is_staff in the
 *  database, docs/staff.md). They have the Staff Room. */
export function isStaff(v: Villager | null | undefined): v is Villager {
  return Boolean(v && (isArchMod(v) || (!v.practice && v.appointed)));
}

/** An ArchMod, who looks after every game, or the Admin (runs_village in the database). */
export function isArchMod(v: Villager | null | undefined): boolean {
  return Boolean(v && !v.practice && (v.isFounder || v.modGames.includes(null)));
}

/** Applies a moderator's "see it as" choice to their real account. */
export function seenAs(real: Villager | null | undefined, view: ViewAs): Villager | null | undefined {
  if (!hasPowers(real) || view === 'self') return real;
  if (view === 'visitor') return null;
  return { ...real, isModerator: false, modGames: [], appointed: false, practice: true };
}

/** Whether these moderator tools apply on this game (never while seeing the site as someone else). */
export function canModerate(v: Villager | null | undefined, gameId: string): boolean {
  return Boolean(v && !v.practice && v.modGames.some((g) => g === null || g === gameId));
}

/**
 * Who the page should treat you as. Usually your account; for a moderator using
 * "see it as", a regular villager or a signed-out visitor.
 */
export function useVillager(): Villager | null | undefined {
  const real = useAccount();
  const view = useViewAsSetting();
  return useMemo(() => seenAs(real, view), [real, view]);
}

export async function signOut() {
  await browserClient()?.auth.signOut();
}
