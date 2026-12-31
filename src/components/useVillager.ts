'use client';

import { useMemo, useSyncExternalStore } from 'react';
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
  /** Where an ArchMod or the Admin chose them as a mod, not only as the starter of a game: that makes them staff (docs/staff.md, "The team"). */
  chosenIn?: (string | null)[];
  /** A moderator seeing the site as a villager: their own posts are treated as someone else's. */
  practice?: boolean;
}

// Who's signed in is looked up once for the whole page and handed to everything that asks. Each part of a page used to ask
// for itself, again on every page and every coming back to the tab: 41 of the 122 questions of a two-minute visit
// (2026-12-27, docs/database-use.md).
interface Account { villager: Villager | null | undefined; /** This device has been asked who's signed in; the database may still be answering. */ looked: boolean }
const LOOKING: Account = { villager: undefined, looked: false };
let account = LOOKING;
const listeners = new Set<() => void>();
const tell = (villager: Villager | null | undefined) => {
  if (account.looked && JSON.stringify(account.villager) === JSON.stringify(villager)) return;
  account = { villager, looked: true };
  listeners.forEach((fn) => fn());
};

/** Asking again this soon would only get the same answer: a browser says "signed in" again whenever its tab is come back to. */
const AGAIN_MS = 60_000;

/** You, as this device last saw you, so a page needn't wait to know. The database's answer replaces it a moment later. */
export const KEPT = 'village:me';
function remembered(id: string): Villager | undefined {
  try {
    const had = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Villager | null;
    return had?.id === id && Array.isArray(had.modGames) ? had : undefined;
  } catch { return undefined; }
}
function remember(v: Villager | null) {
  try { if (v) localStorage.setItem(KEPT, JSON.stringify(v)); else localStorage.removeItem(KEPT); } catch { /* asked afresh each time */ }
}

let started = false;
function start() {
  if (started) return;
  started = true;
  const db = browserClient();
  // No database configured: signed out.
  if (!db) { tell(null); return; }
  let turn = 0, who: string | null = null, readAt = -Infinity;
  const load = async (user: User | null) => {
    const mine = ++turn;
    who = user?.id ?? null;
    if (!user) { remember(null); tell(null); return; }
    readAt = performance.now();
    // Powers are only ever the database's word. Someone who had them waits for it, and so does what depends on who they are.
    const had = account.villager?.id === user.id ? undefined : remembered(user.id);
    if (had ? !had.isModerator && !had.isFounder : !account.looked) tell(had);
    const [{ data, error }, mods] = await Promise.all([
      db.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      db.from('moderators').select('game_id, appointed_at').eq('profile_id', user.id),
    ]);
    if (mine !== turn) return;
    // Couldn't be read: what's known stands, and the next chance to ask is taken.
    if (error || mods.error) { readAt = -Infinity; if (account.villager?.id === user.id) return; }
    const meta = user.user_metadata ?? {};
    const villager: Villager = {
      id: user.id,
      username: data?.username ?? 'villager',
      // As everyone else sees them. What Discord calls them stands in only while their profile couldn't be read.
      displayName: data ? data.display_name || data.username : meta.full_name || meta.name || 'Villager',
      avatarUrl: avatarOf(data, meta.avatar_url) ?? undefined,
      picture: (data?.picture as string | null) ?? null,
      discordUrl: (data?.avatar_url as string) || meta.avatar_url || undefined,
      isFounder: Boolean(data?.is_founder),
      isModerator: Boolean(mods.data?.length),
      modGames: (mods.data ?? []).map((m) => m.game_id as string | null),
      chosenIn: (mods.data ?? []).filter((m) => m.appointed_at).map((m) => m.game_id as string | null),
    };
    if (!error && !mods.error) remember(villager);
    tell(villager);
  };
  // The first of these comes at once, from what this browser kept of the sign-in.
  db.auth.onAuthStateChange((_event, session) => {
    const user = session?.user ?? null;
    if (user && user.id === who && performance.now() - readAt < AGAIN_MS) return;
    load(user);
  });
  // Asks the database whether that sign-in still stands. One it refuses is signed out; no answer changes nothing.
  db.auth.getUser().then(({ error }) => { if (who && (error?.status === 401 || error?.status === 403)) load(null); }, () => {});
  // Reload after the villager changes their name.
  const reload = () => { db.auth.getUser().then(({ data }) => load(data.user)).catch(() => {}); };
  window.addEventListener('village:profile-changed', reload);
  // Signed out, coming back to this tab: an emailed link may have signed in from another tab (the sign-in sheet
  // keeps the player on their page, CLAUDE.md "Workshop simplicity"), so look again.
  const back = () => { if (!who && document.visibilityState === 'visible') reload(); };
  window.addEventListener('focus', back);
  document.addEventListener('visibilitychange', back);
}
const subscribe = (fn: () => void) => { listeners.add(fn); start(); return () => { listeners.delete(fn); }; };

/**
 * Who's really signed in, if anyone. `undefined` while checking, `null` when signed out.
 * Sign-in happens in the browser, so pages stay prerendered and fast.
 */
export function useAccount(): Villager | null | undefined {
  return useSyncExternalStore(subscribe, () => account.villager, () => undefined);
}

/**
 * Whether it's worth asking the database for something that depends on who you are. Almost at once: by then you're known,
 * or known to be signed out, except on a device's first page after signing in. For a moderator, once the database has said so.
 */
export function useAccountLooked(): boolean {
  return useSyncExternalStore(subscribe, () => account.looked, () => false);
}

/** Whether this account can use moderator powers (the Founder always can). */
export function hasPowers(v: Villager | null | undefined): v is Villager {
  return Boolean(v && (v.isModerator || v.isFounder));
}

/** The mod team: the Admin, the ArchMods and the game mods they chose, not someone who only started a game (is_staff in the
 *  database, docs/staff.md). They have the Staff Room. */
export function isStaff(v: Villager | null | undefined): v is Villager {
  return Boolean(v && (isArchMod(v) || (!v.practice && v.chosenIn?.length)));
}

/** An ArchMod, who looks after every game, or the Admin (runs_village in the database). */
export function isArchMod(v: Villager | null | undefined): boolean {
  return Boolean(v && !v.practice && (v.isFounder || v.modGames.includes(null)));
}

/** Applies a moderator's "see it as" choice to their real account. */
export function seenAs(real: Villager | null | undefined, view: ViewAs): Villager | null | undefined {
  if (!hasPowers(real) || view === 'self') return real;
  if (view === 'visitor') return null;
  return { ...real, isModerator: false, modGames: [], chosenIn: [], practice: true };
}

/** Whether these moderator tools apply on this game (never while seeing the site as someone else). */
export function canModerate(v: Villager | null | undefined, gameId: string): boolean {
  return Boolean(v && !v.practice && v.modGames.some((g) => g === null || g === gameId));
}

/** Whether you may read and close reports here, blur a picture and decide concerns about it (may_close_report and may_decide_concern in the
 *  database): an ArchMod or the Admin anywhere, a game's chosen mods in their game. */
export const mayDecide = (v: Villager | null | undefined, gameId: string | null): boolean => isArchMod(v) || Boolean(gameId && v && !v.practice && v.chosenIn?.includes(gameId));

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
