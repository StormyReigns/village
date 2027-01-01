'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, Flag, Pencil, ShieldCheck } from 'lucide-react';
import { useGames } from '@/components/GamesProvider';
import { Avatar } from '@/components/Avatar';
import { Tip } from '@/components/Tip';
import { hasPowers, useVillager } from '@/components/useVillager';
import { GameBadges, TitleChip, draftHref, titleOf, useStanding, type Standing, type TheirDraft } from '@/components/profile/standing';
import { BadgeChips, VillageBadgeTiles, useVillageBadges } from '@/components/profile/VillageBadges';
import { BuilderHeadline } from '@/components/profile/BuilderHeadline';
import { LoadFailed, useTries } from '@/components/profile/LoadFailed';
import { MuteControl } from '@/components/staff/MuteControl';
import { NameReset } from '@/components/staff/NameReset';
import { ReportPicker } from '@/components/ReportPicker';
import { SignInPrompt } from '@/components/SignInPrompt';
import { browserClient } from '@/lib/supabase/browser';
import { twice } from '@/lib/twice';
import { AVATAR_BUCKET, avatarOf } from '@/lib/avatar';
import { pictureKey } from '@/lib/concerns';
import type { ReportReason } from '@/lib/reports';
import { ConcernButton } from '@/components/concern/ConcernButton';

interface Person { id: string; username: string; name: string; avatarUrl: string | null; picture: string | null; isFounder: boolean; joined: string }

/** Who has this username, or null if nobody does (undefined while looking, or when it couldn't be read: `failed`). */
function usePerson(username: string) {
  const { key, again } = useTries(username);
  const [person, setPerson] = useState<Person | null | undefined>(undefined);
  const [lost, setLost] = useState<string | null>(null);
  useEffect(() => {
    const db = browserClient();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- no database configured: nobody to find
    if (!db) { setPerson(null); return; }
    let cancelled = false;
    twice(() => db.from('profiles').select('*').eq('username', username.toLowerCase()).maybeSingle())
      .then(({ data: p, error }) => {
        if (cancelled) return;
        if (error) { setLost(key); return; }
        setPerson(p ? {
          id: p.id as string, username: p.username as string, name: (p.display_name as string) || (p.username as string),
          avatarUrl: avatarOf(p), picture: (p.picture as string) ?? null, isFounder: Boolean(p.is_founder), joined: p.created_at as string,
        } : null);
      });
    return () => { cancelled = true; };
  }, [username, key]);
  return { person, failed: lost === key, again };
}

const REPORT = 'tap inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-bold text-muted hover:text-ink';

/** Reports a villager for their name, username or picture. Returns an error in plain words, or null. */
async function reportPerson(who: string, by: string, reason: ReportReason, note: string): Promise<string | null> {
  const db = browserClient();
  if (!db) return 'Sign in first.';
  const { error } = await db.from('flags').insert({ profile_id: who, reason, note: note.trim() || null, reporter_id: by });
  return !error ? null : /duplicate key|unique/i.test(error.message) ? 'You already reported them. The Village Staff will take a look.' : error.code === 'P0001' ? error.message : 'Couldn’t send it. Try again.';
}

/** A short list of Drafts: published ones open their entry in the app, others the Draft itself. */
function DraftList({ drafts, data, tag }: { drafts: TheirDraft[]; data: Standing | null; tag: (d: TheirDraft) => React.ReactNode }) {
  const games = useGames();
  const gameName = (id: string) => games.find((g) => g.id === id)?.shortTitle ?? id;
  return (
    <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-1.5">
      {drafts.map((d) => (
        <li key={d.id}>
          <Link href={draftHref(d, data)} className="flex items-center gap-3 rounded-2xl bg-card-2 px-3 py-2 ring-1 ring-line hover:ring-ink">
            <span className="min-w-0 flex-1 truncate font-bold">{d.title}</span>
            <span className="shrink-0 text-xs text-muted">{gameName(d.game_id)}</span>
            {tag(d)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * For moderators: take down someone's picture, with a reason they'll read in their inbox. Their
 * initials show instead, and they can upload another (remove_picture, supabase/not-run).
 */
function TakeDown({ person, onDone }: { person: Person; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    const db = browserClient();
    if (!db) return;
    setBusy(true);
    const { error: err } = await db.rpc('remove_picture', { who: person.id, reason });
    if (!err && person.picture && person.picture !== 'none') await db.storage.from(AVATAR_BUCKET).remove([person.picture]);
    setBusy(false);
    // PGRST202: the function isn't there yet (its SQL hasn't been run).
    if (err) setError(err.code === 'PGRST202' ? 'Taking pictures down is almost ready: the database needs one more update.' : err.message);
    else onDone();
  };
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="btn-quiet inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold">
        <ShieldCheck size={15} aria-hidden="true" /> Take down picture
      </button>
    );
  }
  return (
    <form onSubmit={go} className="grid w-full gap-2 rounded-2xl bg-card-2 p-3 ring-1 ring-line">
      <label className="grid gap-1 text-sm">
        <span className="font-bold">Why? {person.name} will read this in their inbox.</span>
        <input autoFocus value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }} maxLength={300}
          placeholder="Not suitable for everyone" className="rounded-2xl bg-card px-3 py-2 ring-1 ring-line outline-none focus:ring-2 focus:ring-ink" />
      </label>
      {error && <p role="alert" className="text-sm text-berry">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn-quiet rounded-full px-4 py-1.5 text-sm font-bold">Cancel</button>
        <button disabled={busy || reason.trim().length < 3} className="btn-primary rounded-full px-4 py-1.5 text-sm font-bold disabled:opacity-60">
          {busy ? 'Taking it down…' : 'Take it down'}
        </button>
      </div>
    </form>
  );
}

/**
 * A villager's public page: who they are, their title and badges, and what they've built. Anyone
 * can open it, signed in or not, by tapping a name in a Workshop chat. Your own shows a way to
 * edit it (on /me, which also has your settings).
 */
export function PublicProfile({ username }: { username: string }) {
  const { person, failed: noPerson, again: findAgain } = usePerson(username);
  const me = useVillager(), router = useRouter();
  const [reporting, setReporting] = useState(false);
  const [data, , standing] = useStanding(person?.id);
  const { badges, ...village } = useVillageBadges(person?.id);
  const [joined, setJoined] = useState('');
  // A moderator just took their picture down.
  const [takenDown, setTakenDown] = useState(false);
  // Dates are worked out in the browser, so the page can be prerendered.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- formatting a date in the visitor's language
    if (person) setJoined(new Date(person.joined).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
  }, [person]);

  if (noPerson) return <section className="surface mt-6 rounded-2xl p-5 sm:p-6"><LoadFailed what={`@${username}`} again={findAgain} /></section>;
  if (person === undefined) return <div className="mt-6 h-64 animate-pulse rounded-2xl bg-card" />;
  if (person === null) {
    return (
      <section className="surface mt-6 rounded-2xl p-8 text-center">
        <h1 className="font-display text-3xl">No villager by that name</h1>
        <p className="mx-auto mt-2 max-w-md text-muted">Nobody goes by @{username} here. They may have changed their username.</p>
        <Link href="/" className="btn-quiet mt-5 inline-flex rounded-full px-4 py-2 text-sm font-bold">Village square</Link>
      </section>
    );
  }

  const you = me?.id === person.id;
  const { harvests, title, stars } = titleOf(data);
  // A removal that went through is a harvest, but not something to show as in the app.
  const shipped = data?.drafts.filter((d) => d.status === 'stable' && d.action !== 'remove' && d.action !== 'remove_block') ?? [];
  const waiting = data?.drafts.filter((d) => ['checking', 'open', 'approved', 'preview'].includes(d.status)) ?? [];
  // Hiding the Planted count hides what's waiting from everyone else, not from you.
  const showWaiting = you || !data?.hidePlanted;

  return (
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-7">
      <section className="surface flex flex-wrap items-center gap-4 rounded-2xl p-5 sm:p-6">
        <Avatar name={person.name} url={takenDown ? null : person.avatarUrl} size={72} />
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="font-display text-3xl leading-tight">{person.name}</h1>
          <p className="text-muted">@{person.username}{joined && ` · in the village since ${joined}`}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            {!standing.failed && <TitleChip data={data} tip="Their title: how long they've been around, then what they've built" />}
            {person.isFounder && (
              <Tip text="Matt, who started the village. He earns his title like everyone else">
                <span className="rounded-full bg-sun-soft px-2.5 py-1 text-xs font-bold text-sun">Founder</span>
              </Tip>
            )}
            <BadgeChips badges={badges} />
          </p>
        </div>
        {you && (
          <Link href="/me" className="btn-quiet inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold">
            <Pencil size={15} aria-hidden="true" /> Edit your profile
          </Link>
        )}
        {me?.isModerator && !you && person.avatarUrl && !takenDown && (
          <TakeDown person={person} onDone={() => setTakenDown(true)} />
        )}
        {!you && !takenDown && pictureKey(person.avatarUrl) && <ConcernButton thing={{ ref: pictureKey(person.avatarUrl), where: `The picture of ${person.name}` }} />}
        {me !== undefined && !you && !reporting && (me ? <button type="button" onClick={() => setReporting(true)} className={REPORT}><Flag size={14} aria-hidden="true" /> Report</button>
          : <SignInPrompt forWhat="report a villager" className={REPORT}><Flag size={14} aria-hidden="true" /> Report</SignInPrompt>)}
        {me && reporting && <div className="w-full"><ReportPicker about="person" onDone={() => setReporting(false)} send={(reason, note) => reportPerson(person.id, me.id, reason, note)} /></div>}
        {/* A reset username moves the page, so it goes along. */}
        {!you && <NameReset id={person.id} name={person.name} onDone={async () => {
          const { data: p } = await browserClient()?.from('profiles').select('username').eq('id', person.id).maybeSingle() ?? { data: null };
          if (p && p.username !== person.username) router.replace(`/u/${p.username}`); else findAgain();
        }} />}
        {hasPowers(me) && !you && <MuteControl id={person.id} name={person.name} list />}
      </section>

      {/* What they built leads (docs/rewards.md): what of theirs is live, then credit from others. */}
      <BuilderHeadline profileId={person.id} name={person.name} title={data ? title : null} stars={stars} badges={badges} founder={person.isFounder} you={you} />

      <section className="surface rounded-2xl p-5 sm:p-6">
        <h2 className="font-display text-2xl">Badges</h2>
        {standing.failed || village.failed ? <LoadFailed what={you ? 'your badges' : 'their badges'} again={() => { if (standing.failed) standing.again(); if (village.failed) village.again(); }} className="mt-3 text-muted" />
          : !data ? <p className="mt-3 text-sm text-muted">Loading…</p>
          : <div className="mt-3"><VillageBadgeTiles badges={badges} /><GameBadges data={data} planted={showWaiting} only you={you} /></div>}
        {data && !data.drafts.some((d) => d.status !== 'removed') && (
          <p className="mt-3 text-sm text-muted">{you ? 'You haven’t' : `${person.name} hasn’t`} added to a game yet.</p>
        )}
      </section>

      {/* Only on your own: votes cast and active weeks stay out of the headline (docs/rewards.md). */}
      {you && data && (
        <dl className="grid grid-cols-3 gap-3 text-center" aria-label="Just for you">
          {[
            { n: harvests, label: harvests === 1 ? 'change in the app' : 'changes in the app' },
            { n: data.weeks, label: data.weeks === 1 ? 'active week' : 'active weeks' },
            { n: data.votes, label: data.votes === 1 ? 'vote cast' : 'votes cast' },
          ].map((x) => (
            <div key={x.label} className="surface rounded-2xl px-2 py-3">
              <dt className="sr-only">{x.label}</dt>
              <dd><span className="block font-display text-2xl">{x.n}</span><span className="text-xs text-muted">{x.label}</span></dd>
            </div>
          ))}
        </dl>
      )}

      {shipped.length > 0 && (
        <section className="surface rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-2xl">In the app</h2>
          <p className="text-sm text-muted">Their newest changes that reached a game&apos;s app.</p>
          <DraftList drafts={shipped.slice(0, 10)} data={data} tag={(d) => data?.live.has(d.id) && (
            <Tip text="This version is the one in the app right now"><span className="shrink-0 rounded-full bg-leaf-soft px-2 py-0.5 text-xs font-bold text-leaf">Live</span></Tip>
          )} />
        </section>
      )}

      {showWaiting && waiting.length > 0 && (
        <section className="surface rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-2xl">Waiting in the Workshop</h2>
          <p className="text-sm text-muted">Suggestions open for votes. A vote or a source helps them along.</p>
          <DraftList drafts={waiting.slice(0, 10)} data={data} tag={() => <span className="shrink-0 rounded-full bg-sky-soft px-2 py-0.5 text-xs font-bold text-sky">Open</span>} />
        </section>
      )}

      <Link href="/" className="inline-flex items-center gap-1 text-sm font-bold text-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" /> Village square
      </Link>
    </div>
  );
}
