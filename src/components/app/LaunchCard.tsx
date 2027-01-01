'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Rocket, Trash2 } from 'lucide-react';
import { SoonLink } from '@/components/SoonLink';
import { Piece, GLITCH } from '@/components/Piece';
import { wordColor } from '@/lib/skins';
import { useVillager } from '@/components/useVillager';
import { browserClient } from '@/lib/supabase/browser';
import { gameLaunchCheck } from '@/app/actions';
import { waitingVotes } from '@/lib/votes';
import { GameDown } from '@/components/staff/GameDown';

/** How many "I'd use this" votes that count launch a game (launch_by_votes in 20270127000000_votes_that_count.sql). */
export const LAUNCH_VOTES = 5;

/**
 * A game a Builder started, before it launches (docs/games.md, slice 3): how many players have said they'd use
 * it, and the vote. Five launch it onto the front page. Its starter can't vote for it; Village moderators can
 * launch it now or take it down. Five pieces show the votes that count: solid for each one in, split outlines for the rest.
 * A vote from someone with no change in an app yet waits, and the card says so.
 */
export function LaunchCard({ gameId, shortTitle, createdBy }: { gameId: string; shortTitle: string; createdBy?: string }) {
  const router = useRouter();
  const me = useVillager();
  const [count, setCount] = useState<number | null>(null);
  const [votes, setVotes] = useState(0);
  const [mine, setMine] = useState(false);
  const [villageMod, setVillageMod] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [taking, setTaking] = useState(false);
  const [done, setDone] = useState<'launched' | 'down' | null>(null);
  const starter = Boolean(me && createdBy && me.id === createdBy);

  const load = useCallback(async () => {
    const db = browserClient();
    if (!db) return;
    // Who voted is private, so the totals come from their own function.
    const [all, own, mod] = await Promise.all([
      db.rpc('launch_votes', { g: gameId }).maybeSingle<{ votes: number; counted: number }>(),
      me ? db.from('game_votes').select('voter_id').eq('game_id', gameId).eq('voter_id', me.id).maybeSingle() : Promise.resolve({ data: null }),
      me && !me.practice ? db.rpc('is_village_moderator') : Promise.resolve({ data: false }),
    ]);
    // The totals couldn't be read: the card says what it can and offers no vote.
    const counted = all.data?.counted ?? null;
    setCount(counted);
    if (counted === null) return;
    setVotes(all.data!.votes);
    setMine(Boolean(own.data));
    setVillageMod(Boolean(mod.data));
    return counted;
  }, [gameId, me]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loading the votes from the database once signed-in state is known
  useEffect(() => { void load(); }, [load]);

  const launched = async () => {
    await gameLaunchCheck(gameId);
    setDone('launched');
    router.refresh();
  };

  const vote = async () => {
    const db = browserClient();
    if (!db || !me) return;
    setBusy(true);
    setNote('');
    const { error } = mine
      ? await db.from('game_votes').delete().eq('game_id', gameId).eq('voter_id', me.id)
      : await db.from('game_votes').insert({ game_id: gameId });
    // Whether it counts is the database's to say.
    const now = error ? null : await load();
    setBusy(false);
    if (error) { setNote(error.message); return; }
    if (!mine && (now ?? 0) >= LAUNCH_VOTES) await launched();
  };

  const launch = async () => {
    const db = browserClient();
    if (!db) return;
    setBusy(true);
    const { error } = await db.rpc('launch_game', { gid: gameId });
    setBusy(false);
    if (error) { setNote(error.message); return; }
    await launched();
  };

  if (done) {
    return (
      <div role="status" className="rounded-2xl bg-card p-4 ring-1 ring-line">
        <p className="font-bold">{done === 'launched' ? `${shortTitle} has launched. It's on the front page now.` : `${shortTitle} was taken down.`}</p>
      </div>
    );
  }

  const n = count ?? 0, waiting = count === null ? null : waitingVotes(votes, n);
  return (
    <section aria-label={`Launching ${shortTitle}`} className="rounded-2xl bg-card p-4 ring-1 ring-line">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
          <p className="text-xs font-bold uppercase tracking-wide" style={{ color: wordColor(GLITCH.violet) }}>Not launched yet</p>
          <p className="font-display text-xl leading-tight">
            {count === null ? `${shortTitle} launches when ${LAUNCH_VOTES} players say they'd use it` : `${n} of ${LAUNCH_VOTES} players would use ${shortTitle}`}
          </p>
          <p className="mt-0.5 text-sm text-muted">
            {starter ? 'You started it. Share its link: once five players say they’d use it, it joins the front page.'
              : 'Once five players say they’d use it, it joins the front page. Until then, only people with its link find it.'}{waiting && ` ${waiting}`}
          </p>
        </div>
        {/* The votes as five pieces, never touching: solid for each one in, the split outline for the rest. */}
        <div className="flex gap-1.5" aria-hidden="true">
          {Array.from({ length: LAUNCH_VOTES }, (_, i) => <Piece key={i} size={28} color="var(--leaf)" outline={i >= n} />)}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {count !== null && !starter && (me ? (
          <button type="button" onClick={vote} disabled={busy} aria-pressed={mine}
            className={'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60 ' + (mine ? 'bg-card ring-1 ring-line hover:ring-ink' : 'btn-primary')}>
            {mine ? <><Check size={15} aria-hidden="true" /> You&apos;d use it · Take it back</> : 'I’d use this'}
          </button>
        ) : me === null ? (
          <Link href={`/signin?next=${encodeURIComponent(`/g/${gameId}`)}`} className="btn-primary rounded-full px-4 py-2 text-sm font-bold">Sign in to vote</Link>
        ) : null)}
        <SoonLink href={`/g/${gameId}/workshop`} className="rounded-full bg-card px-4 py-2 text-sm font-bold ring-1 ring-line hover:ring-ink">Help build it</SoonLink>
        {villageMod && count !== null && (
          <span className="ml-auto flex flex-wrap items-center gap-2">
            <button type="button" onClick={launch} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-leaf disabled:opacity-60">
              <Rocket size={14} aria-hidden="true" /> Launch now
            </button>
            <button type="button" onClick={() => setTaking(!taking)} aria-expanded={taking} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold text-berry ring-1 ring-line hover:ring-berry disabled:opacity-60">
              <Trash2 size={14} aria-hidden="true" /> Take it down
            </button>
          </span>
        )}
      </div>
      {taking && <div className="mt-3"><GameDown gameId={gameId} title={shortTitle} down={false} onDone={() => setDone('down')} onCancel={() => setTaking(false)} /></div>}
      {note && <p role="status" className="mt-2 text-sm font-bold text-berry">{note}</p>}
    </section>
  );
}
