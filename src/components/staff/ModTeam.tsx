'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { launchesCheck } from '@/app/actions';
import { useGames } from '@/components/GamesProvider';
import { usePeople, type Taggable } from '@/components/chat/people';
import { isArchMod, type Villager } from '@/components/useVillager';
import { browserClient } from '@/lib/supabase/browser';

interface Member { profile_id: string; name: string; username: string; game_id: string | null; role: 'admin' | 'archmod' | 'mod' | 'starter'; since: string; by_name: string | null; can_remove: boolean }
/** The choice for "ArchMod" beside the games. */
const ARCHMOD = 'archmod';

/**
 * Who's on the mod team (docs/staff.md, "The team"), and choosing them: ArchMods and the Admin choose game mods, only the Admin
 * chooses ArchMods. Someone who started a game is listed under it too, to be made a mod with one press.
 */
export function ModTeam({ me }: { me: Villager }) {
  const games = useGames();
  const [team, setTeam] = useState<Member[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const chooses = isArchMod(me);

  const load = useCallback(async () => {
    const { data, error } = await browserClient()?.rpc('staff_team') ?? { data: null, error: true };
    if (!error) setTeam((data ?? []) as Member[]);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the team, from the database
  useEffect(() => { load().catch(() => {}); }, [load]);

  const run = async (call: 'appoint_moderator' | 'remove_moderator', who: string, g: string | null, done: string): Promise<boolean> => {
    const db = browserClient();
    if (!db || busy) return false;
    setBusy(true);
    const { error } = await db.rpc(call, { who, g });
    setBusy(false);
    setNote(error ? { ok: false, text: /fetch|network/i.test(error.message) ? "Couldn't reach the village. Try again." : error.message } : { ok: true, text: done });
    await load().catch(() => {});
    // A game they voted for may have launched by it.
    if (!error && call === 'appoint_moderator') await launchesCheck().catch(() => {});
    window.dispatchEvent(new Event('village:mods-changed'));
    return !error;
  };
  const gameName = (g: string) => games.find((x) => x.id === g)?.shortTitle ?? g;
  const roleName = (g: string | null) => (g ? `a mod of ${gameName(g)}` : 'an ArchMod');
  const groups = [
    { key: 'admin', title: 'Admin', of: team?.filter((m) => m.role === 'admin') ?? [] },
    { key: ARCHMOD, title: 'ArchMods', of: team?.filter((m) => m.role === 'archmod') ?? [] },
    ...[...new Set((team ?? []).flatMap((m) => (m.game_id ? [m.game_id] : [])))].map((g) => ({ key: g, title: gameName(g), of: team!.filter((m) => m.game_id === g) })),
  ].filter((g) => g.of.length || g.key === ARCHMOD);

  return (
    <section aria-label="Mod team">
      <h2 className="px-1 font-display text-lg">Mod team</h2>
      {!team ? <div className="mt-2 h-20 animate-pulse rounded-2xl bg-card" /> : (
        <div className="mt-2 grid gap-2.5 rounded-2xl bg-card px-3 py-2.5 ring-1 ring-line">
          {groups.map((g) => (
            <div key={g.key} data-team={g.key}>
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{g.title}</h3>
              {!g.of.length && <p className="text-sm text-muted">None yet.</p>}
              <ul>{g.of.map((m) => (
                <Row key={m.profile_id} m={m} busy={busy}
                  onRemove={m.can_remove ? () => run('remove_moderator', m.profile_id, m.game_id, `${m.name} isn’t ${roleName(m.game_id)} any more.`) : undefined}
                  onAppoint={chooses && m.role === 'starter' ? () => run('appoint_moderator', m.profile_id, m.game_id, `${m.name} is ${roleName(m.game_id)} now.`) : undefined} />
              ))}</ul>
            </div>
          ))}
          {note && <p role={note.ok ? 'status' : 'alert'} className={'text-sm font-bold ' + (note.ok ? 'text-leaf' : 'text-berry')}>{note.text}</p>}
          {chooses && (adding
            ? <Appoint admin={me.isFounder} me={me.id} busy={busy} onClose={() => setAdding(false)}
                onSend={async (p, g) => { if (await run('appoint_moderator', p.id, g, `${p.name} is ${roleName(g)} now. They’ve been told.`)) setAdding(false); }} />
            : <button type="button" onClick={() => { setAdding(true); setNote(null); }} className="inline-flex min-h-9 items-center gap-2 justify-self-start rounded-full px-3 text-sm font-bold ring-1 ring-line hover:ring-ink">
                <UserPlus size={15} aria-hidden="true" /> Add a mod
              </button>)}
        </div>
      )}
    </section>
  );
}

function Row({ m, busy, onRemove, onAppoint }: { m: Member; busy: boolean; onRemove?: () => Promise<boolean>; onAppoint?: () => Promise<boolean> }) {
  const [sure, setSure] = useState(false);
  const small = 'inline-flex min-h-8 items-center rounded-full px-2.5 text-xs font-bold disabled:opacity-50 ';
  return (
    <li data-member={m.username} className="flex flex-wrap items-center gap-x-2 py-1 text-sm">
      <Link href={`/u/${m.username}`} className="min-w-0 truncate font-bold hover:underline">{m.name}</Link>
      {m.role === 'starter' && <span className="text-xs text-muted">started it</span>}
      <span className="ml-auto flex items-center gap-1">
        {sure ? (
          <>
            <button type="button" disabled={busy} onClick={() => { setSure(false); onRemove!(); }} className={small + 'bg-berry text-paper'}>Remove {m.name}</button>
            <button type="button" onClick={() => setSure(false)} className={small + 'text-muted hover:text-ink'}>Cancel</button>
          </>
        ) : (
          <>
            {onAppoint && <button type="button" disabled={busy} onClick={onAppoint} className={small + 'ring-1 ring-line hover:ring-ink'}>Make a mod</button>}
            {onRemove && <button type="button" onClick={() => setSure(true)} aria-label={`Remove ${m.name}`} className="tap grid size-8 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><X size={14} aria-hidden="true" /></button>}
          </>
        )}
      </span>
    </li>
  );
}

/** Choosing someone: find them by name, then what they look after. */
function Appoint({ admin, me, busy, onSend, onClose }: { admin: boolean; me: string; busy: boolean; onSend: (p: Taggable, g: string | null) => void; onClose: () => void }) {
  const games = useGames();
  const [find, setFind] = useState('');
  const [who, setWho] = useState<Taggable | null>(null);
  const [as, setAs] = useState('');
  const found = usePeople(who ? null : find).filter((p) => p.id !== me);
  const pill = 'inline-flex h-9 items-center rounded-full px-3.5 text-sm font-bold disabled:opacity-50 ';
  return (
    <form aria-label="Add a mod" className="grid gap-2.5 rounded-xl bg-card-2 p-3 ring-1 ring-line" onSubmit={(e) => { e.preventDefault(); if (who && as) onSend(who, as === ARCHMOD ? null : as); }}>
      <label className="grid gap-1 text-sm font-bold">
        Who
        <input value={who ? who.name : find} onChange={(e) => { setWho(null); setFind(e.target.value); }} autoFocus autoComplete="off" placeholder="Their name in the village"
          className="h-10 rounded-xl bg-card px-3 font-normal outline-none ring-1 ring-line focus:ring-2 focus:ring-signal" />
      </label>
      {!who && found.length > 0 && (
        <ul aria-label="Villagers" className="grid rounded-xl bg-card p-1 ring-1 ring-line">
          {found.map((p) => (
            <li key={p.id}><button type="button" onClick={() => setWho(p)} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm hover:bg-card-2">
              <b className="min-w-0 truncate">{p.name}</b><span className="min-w-0 truncate text-xs text-muted">@{p.username}</span>
            </button></li>
          ))}
        </ul>
      )}
      <label className="grid gap-1 text-sm font-bold">
        Looks after
        <select value={as} onChange={(e) => setAs(e.target.value)} className="h-10 rounded-xl bg-card px-3 font-normal ring-1 ring-line">
          <option value="" disabled>Choose</option>
          {games.map((g) => <option key={g.id} value={g.id}>{g.shortTitle}</option>)}
          {admin && <option value={ARCHMOD}>Every game (ArchMod)</option>}
        </select>
      </label>
      <p className="text-xs text-muted">{as === ARCHMOD ? 'An ArchMod has every mod tool in every game, and chooses game mods.' : 'A game mod handles that game’s reports, can ban for 1 hour there, and comes into the Staff Room.'}</p>
      <span className="flex gap-2">
        <button type="submit" disabled={busy || !who || !as} className={pill + 'btn-primary'}>{busy ? 'Adding…' : 'Add to the team'}</button>
        <button type="button" onClick={onClose} className={pill + 'text-muted hover:text-ink'}>Cancel</button>
      </span>
    </form>
  );
}
