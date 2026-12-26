'use client';

import { useCallback, useEffect, useState } from 'react';
import { MicOff } from 'lucide-react';
import { useGames } from '@/components/GamesProvider';
import { isArchMod, useVillager } from '@/components/useVillager';
import { browserClient } from '@/lib/supabase/browser';

interface Mute { id: number; game_id: string | null; until: string | null; reason: string; by_name: string | null; can_lift: boolean }

type Length = number | 'hour' | null;
/** The hour is a ban for something that can't wait: it opens a review in the Staff Room. The rest are the ArchMods' own. */
const LENGTHS: { days: Length; label: string }[] = [{ days: 'hour', label: '1 hour' }, { days: 1, label: '1 day' }, { days: 7, label: '7 days' }, { days: 30, label: '30 days' }, { days: null, label: 'Until lifted' }];
const EVERYWHERE = '';
const SHORT = { hour: 'numeric', minute: '2-digit' } as const;
/** "14:05" for one that ends today or tomorrow, else "12 Jan". */
const ends = (iso: string) => { const d = new Date(iso), soon = d.getTime() - Date.now() < 86400000; return soon ? d.toLocaleTimeString(undefined, SHORT) : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };

/**
 * Bans or mutes a villager (docs/staff.md, "Muting" and "1-hour bans"): where, how long and why, which they'll read when they
 * try to post. A game's mod bans for 1 hour; ArchMods and the Admin choose. On a report (`gameId`, null outside a game) it
 * starts on that place; on a profile, `list` also shows the mutes in force, to lift them. `onClose`: it was opened from a menu,
 * so it's open already and has no button of its own.
 * What a moderator may do is decided in the database (20270101000000_mod_team.sql); this only offers the places that can work.
 */
export function MuteControl({ id, name, gameId, list = false, onClose }: { id: string; name: string; gameId?: string | null; list?: boolean; onClose?: () => void }) {
  const me = useVillager();
  const games = useGames();
  const village = isArchMod(me);
  const mine = games.filter((g) => village || me?.modGames.includes(g.id));
  const [open, setOpen] = useState(Boolean(onClose));
  const [place, setPlace] = useState<string | null>(null);
  const [days, setDays] = useState<Length>('hour');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [mutes, setMutes] = useState<Mute[]>([]);
  const where = place ?? gameId ?? (village ? EVERYWHERE : mine[0]?.id ?? EVERYWHERE);
  const placeName = (g: string | null) => (g ? games.find((x) => x.id === g)?.shortTitle ?? g : 'everywhere');

  const load = useCallback(async () => {
    const { data } = await browserClient()?.rpc('villager_mutes', { who: id }) ?? { data: null };
    setMutes((data ?? []) as Mute[]);
  }, [id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the mutes in force, from the database
  useEffect(() => { if (list && me) load().catch(() => {}); }, [list, me, load]);

  if (!me || me.id === id || (!village && !mine.length)) return null;

  const run = async (call: string, args: Record<string, unknown>, done: string) => {
    const db = browserClient();
    if (!db || busy) return;
    setBusy(true);
    const { error } = await db.rpc(call, args);
    setBusy(false);
    // PGRST202: the function isn't there yet (its SQL hasn't been run).
    if (error) { setNote({ ok: false, text: error.code === 'PGRST202' ? 'Muting is almost ready: the database needs one more update.' : /fetch|network/i.test(error.message) ? "Couldn't reach the village. Try again." : error.message }); return; }
    setNote({ ok: true, text: done });
    setOpen(false);
    setWhy('');
    // The Staff Room's bans and log, if it's what's open.
    window.dispatchEvent(new Event('village:mods-changed'));
    if (list) await load().catch(() => {});
  };
  const hour = !village || days === 'hour';
  const send = () => {
    const at = where ? `in ${placeName(where)}` : 'everywhere', args = { who: id, g: where || null, why: why.trim() };
    if (hour) run('ban_villager', args, `${name} is banned ${at} for 1 hour. ${village ? 'It’s in the Staff Room to review.' : 'An ArchMod will review it.'}`);
    else run('mute_villager', { ...args, days }, `${name} is muted ${at}.`);
  };
  const pill = 'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold disabled:opacity-50 ';

  return (
    <>
      {!open && !onClose && (
        <button type="button" onClick={() => { setOpen(true); setNote(null); }} className={pill + 'bg-card text-ink ring-1 ring-line hover:ring-ink'}>
          <MicOff size={15} aria-hidden="true" /> {village ? `Ban or mute${list ? '' : ` ${name}`}` : `Ban${list ? '' : ` ${name}`} for 1 hour`}
        </button>
      )}
      {open && (
        <form className="grid w-full gap-3 rounded-2xl bg-card-2 p-3 text-ink ring-1 ring-line" aria-label={`${village ? 'Ban or mute' : 'Ban'} ${name}`}
          onSubmit={(e) => { e.preventDefault(); send(); }}>
          <p className="text-sm">{village ? '' : 'For 1 hour, '}{name} can still read, but can’t post, vote or send changes.{hour && ' An ArchMod reviews it in the Staff Room.'}</p>
          <label className="grid gap-1 text-sm font-bold">
            Where
            <select value={where} onChange={(e) => setPlace(e.target.value)} className="h-10 rounded-xl bg-card px-3 font-normal ring-1 ring-line">
              {village && <option value={EVERYWHERE}>Everywhere</option>}
              {mine.map((g) => <option key={g.id} value={g.id}>{g.shortTitle}</option>)}
            </select>
          </label>
          {village && <fieldset className="grid gap-1">
            <legend className="mb-1 text-sm font-bold">How long</legend>
            <span className="flex flex-wrap gap-2">
              {LENGTHS.map((l) => (
                <button key={l.label} type="button" aria-pressed={days === l.days} onClick={() => setDays(l.days)}
                  className={pill + (days === l.days ? 'bg-ink text-white' : 'bg-card ring-1 ring-line hover:ring-ink')}>{l.label}</button>
              ))}
            </span>
          </fieldset>}
          <label className="grid gap-1 text-sm font-bold">
            Why? {name} will read this
            <input value={why} onChange={(e) => { setWhy(e.target.value); setNote(null); }} maxLength={300} placeholder="Insulting other players" className="h-10 rounded-xl bg-card px-3 font-normal outline-none ring-1 ring-line focus:ring-2 focus:ring-ink" />
          </label>
          <span className="flex gap-2">
            <button type="submit" disabled={busy || why.trim().length < 3} className={pill + 'btn-primary'}>{busy ? 'Sending…' : hour ? 'Ban for 1 hour' : 'Mute'}</button>
            <button type="button" onClick={() => { setOpen(false); onClose?.(); }} className={pill + 'text-muted hover:text-ink'}>Cancel</button>
          </span>
        </form>
      )}
      {note && <p role={note.ok ? 'status' : 'alert'} className={`w-full text-sm font-bold ${note.ok ? 'text-leaf' : 'text-berry'}`}>{note.text}</p>}
      {list && mutes.map((m) => (
        <p key={m.id} className="flex w-full flex-wrap items-center gap-2 rounded-2xl bg-card-2 px-3 py-2 text-sm ring-1 ring-line">
          <span className="min-w-0 flex-1 basis-48 break-words">
            <b>Muted {m.game_id ? `in ${placeName(m.game_id)}` : 'everywhere'}</b>{' '}
            {m.until ? `until ${ends(m.until)}` : 'until lifted'}
            {m.by_name && `, by ${m.by_name}`}: {m.reason}
          </span>
          {m.can_lift && <button type="button" disabled={busy} onClick={() => run('unmute_villager', { p_mute: m.id }, `${name} can post again.`)} className={pill + 'bg-card ring-1 ring-line hover:ring-ink'}>Lift</button>}
        </p>
      ))}
    </>
  );
}
