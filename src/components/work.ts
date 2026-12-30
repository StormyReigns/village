'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { gatherConcerns, type ConcernRow } from '@/lib/concerns';
import { gatherReports, type ReportRow } from '@/lib/reports';
import { NOTHING, queued, unvoted, type WorkWaiting } from '@/lib/work-waiting';
import { canModerate, isStaff, useVillager, type Villager } from './useVillager';

// The number on the hammer (Build 61, docs/workshop.md, "The hammer"; the rules are in src/lib/work-waiting.ts). Read
// as the header of one of the game's screens shows, again after a vote or an answer of yours here, and on a new screen or on coming back to
// the tab once it's a few minutes old. No live line: nobody sits and watches this number (docs/database-use.md).

const STALE_MS = 3 * 60_000;
/** Longer than a vote takes to be saved. */
const SOON_MS = 400;
/** As many as are ever read: past that the badge says 99+ anyway. */
const MOST = 100;

interface Read { who: string; at: number; work: WorkWaiting }
const reads = new Map<string, Read>(), asking = new Map<string, Promise<void>>(), builds = new Map<string, boolean>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** Whether they build this game: they look after it, or an update of theirs is in it or waiting. */
async function buildsGame(db: NonNullable<ReturnType<typeof browserClient>>, me: Villager, game: string): Promise<boolean> {
  if (canModerate(me, game)) return true;
  const key = `${me.id}|${game}`;
  if (builds.get(key)) return true;
  const { data } = await db.from('drafts').select('id').eq('game_id', game).eq('author_id', me.id).in('status', ['open', 'checking', 'stable']).limit(1);
  const yes = Boolean(data?.length);
  builds.set(key, yes);
  return yes;
}

async function count(me: Villager, game: string): Promise<WorkWaiting | null> {
  const db = browserClient();
  if (!db) return null;
  const votes = async () => {
    if (!(await buildsGame(db, me, game))) return 0;
    const [drafts, batches] = await Promise.all([
      db.from('drafts').select('id, mine:draft_votes(voter_id)').eq('mine.voter_id', me.id).eq('game_id', game).in('status', ['open', 'checking']).is('batch_id', null).neq('author_id', me.id).limit(MOST),
      db.from('draft_batches').select('id, mine:batch_votes(voter_id)').eq('mine.voter_id', me.id).eq('game_id', game).eq('status', 'open').neq('author_id', me.id).limit(MOST),
    ]);
    if (drafts.error || batches.error) throw drafts.error ?? batches.error;
    return unvoted(drafts.data) + unvoted(batches.data);
  };
  const replies = async () => {
    const { data, error } = await db.from('inbox').select('id').eq('profile_id', me.id).eq('type', 'draft_activity').eq('game_id', game).is('read_at', null).limit(MOST);
    if (error) throw error;
    return data.length;
  };
  const staff = async () => {
    if (!isStaff(me) || !canModerate(me, game)) return 0;
    const rows = async <R,>(name: string, args?: object) => { const { data, error } = await db.rpc(name, args); if (error) throw error; return (data ?? []) as R[]; };
    const [reports, concerns, bans] = await Promise.all([
      rows<ReportRow>('staff_reports'), rows<ConcernRow>('staff_concerns', { p_done: false }), rows<{ id: number; game_id: string | null; can_review: boolean }>('staff_bans'),
    ]);
    const here = <R extends { game_id: string | null; can_act: boolean }>(r: R) => r.game_id === game && r.can_act;
    return gatherReports(reports.filter(here)).length + gatherConcerns(concerns.filter(here)).length + queued(bans, game, (b) => b.can_review, (b) => String(b.id));
  };
  const [v, r, s] = await Promise.all([votes(), replies(), staff()]);
  return { votes: v, replies: r, staff: s };
}

function read(me: Villager, game: string) {
  const key = `${me.id}|${game}`;
  if (asking.has(key)) return;
  asking.set(key, count(me, game).then((work) => { if (work) { reads.set(game, { who: me.id, at: Date.now(), work }); tell(); } })
    // One that couldn't be read keeps the number it had.
    .catch(() => {}).finally(() => { asking.delete(key); }));
}

const CHANGED = 'village:work-changed';
/** You voted, or looked at your update's news: count again. */
export const workChanged = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGED)); };

/** What waits for you in this game's Workshop. `screen`: the page you're on, so a new one looks again if the number is old. */
export function useWorkWaiting(game: string, screen: string): WorkWaiting {
  const me = useVillager();
  useSyncExternalStore(subscribe, () => reads.get(game), () => undefined);
  useEffect(() => {
    if (!me || me.practice) return;
    const look = () => {
      const had = reads.get(game);
      if (document.visibilityState === 'visible' && (had?.who !== me.id || Date.now() - had.at > STALE_MS)) read(me, game);
    };
    let soon: ReturnType<typeof setTimeout>;
    const again = () => { clearTimeout(soon); soon = setTimeout(() => read(me, game), SOON_MS); };
    look();
    document.addEventListener('visibilitychange', look);
    window.addEventListener(CHANGED, again);
    return () => { clearTimeout(soon); document.removeEventListener('visibilitychange', look); window.removeEventListener(CHANGED, again); };
  }, [me, game, screen]);
  const had = reads.get(game);
  return me && !me.practice && had?.who === me.id ? had.work : NOTHING;
}
