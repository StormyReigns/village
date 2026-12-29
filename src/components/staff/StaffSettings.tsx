'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, RotateCcw } from 'lucide-react';
import { useGames } from '@/components/GamesProvider';
import { isArchMod, useAccount } from '@/components/useVillager';
import { browserClient } from '@/lib/supabase/browser';
import { amountText, changes, highest, inForce, lowest, mayBeUnlimited, otherwise, readAmount, ROLE_HINTS, ROLE_NAMES, ROLES, rolesOf, sections, setHere, summary, type Amount, type Limit, type Role } from '@/lib/limits';

/**
 * Settings for the whole village or one game (docs/staff.md, "Settings"): how much each role may post, upload and vote. Someone comes
 * here because they just ran into a limit, or because someone is flooding a game: find the one thing, change a number, go back. Each
 * limit says in one line what holds now, and opens into its roles. A change counts from the next post on.
 */
export function StaffSettings() {
  const me = useAccount(), games = useGames(), asked = useSearchParams().get('game');
  const game = games.find((g) => g.id === asked) ?? null, place = game?.id ?? null;
  const [list, setList] = useState<{ of: string | null; limits: Limit[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const allowed = isArchMod(me);

  const load = useCallback(async () => {
    const { data, error } = await browserClient()?.rpc('staff_limits', { p_game: place }) ?? { data: null, error: { message: 'network' } };
    if (error) {
      setProblem(/schema cache|does not exist/i.test(error.message) ? 'Settings need a database update first (20270104000000_limit_settings.sql).'
        : /fetch|network/i.test(error.message) ? "Couldn't reach the village. Check your connection and try again." : error.message);
      return;
    }
    setProblem(null);
    setList({ of: place, limits: (data ?? []) as Limit[] });
  }, [place]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the settings, from the database
  useEffect(() => { if (allowed) load().catch(() => setProblem("Couldn't reach the village. Check your connection and try again.")); }, [allowed, load]);

  if (me === undefined) return <main className="mx-auto h-96 w-full max-w-2xl px-4 pt-6" />;
  if (!allowed) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-10 text-center">
        <h1 className="font-display text-2xl">Settings are for ArchMods and the Admin</h1>
        <p className="mt-2 text-muted">They look after the whole village.</p>
        {!me && <Link href="/signin?next=/staff/settings" className="btn-primary mt-4 inline-flex rounded-full px-4 py-2 font-bold">Sign in</Link>}
      </main>
    );
  }
  const limits = list?.of === place ? list.limits : null;
  const go = (g: string) => window.history.replaceState(null, '', g ? `/staff/settings?game=${g}` : '/staff/settings');

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-16 pt-4">
      <Link href="/staff" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-bold text-muted hover:text-ink"><ArrowLeft size={15} aria-hidden="true" /> Staff room</Link>
      <h1 className="font-display text-2xl">Limits</h1>
      <p className="mt-1 text-sm text-muted">How much each role can post, upload and vote. A change counts straight away.</p>
      <label className="mt-4 grid gap-1 text-sm font-bold">
        Where
        <select value={place ?? ''} onChange={(e) => go(e.target.value)} className="h-11 rounded-xl bg-card px-3 font-normal ring-1 ring-line">
          <option value="">The whole village</option>
          {games.map((g) => <option key={g.id} value={g.id}>{g.shortTitle}</option>)}
        </select>
      </label>
      {game && <p className="mt-2 text-sm text-muted">Anything you don’t change here follows the village. Once you do, only what’s done in {game.shortTitle} counts toward it.</p>}
      {problem && (
        <p role="alert" className="mt-4 rounded-2xl bg-card px-4 py-3 text-sm font-bold text-berry ring-1 ring-line">
          {problem} <button type="button" onClick={() => { load().catch(() => {}); }} className="underline underline-offset-2">Try again</button>
        </p>
      )}
      {!limits && !problem && <div className="shimmer mt-6 h-96 rounded-2xl" />}
      {limits && sections(limits).map((s) => (
        <section key={s.title} aria-label={s.title} className="mt-6">
          <h2 className="px-1 font-display text-lg">{s.title}</h2>
          <ul className="mt-2 grid gap-2">
            {s.of.map((l) => <LimitRow key={`${place}:${l.kind}`} l={l} place={place} admin={me!.isFounder} nameOf={(g) => games.find((x) => x.id === g)?.shortTitle ?? g} onSaved={load} />)}
          </ul>
        </section>
      ))}
    </main>
  );
}

function LimitRow({ l, place, admin, nameOf, onSaved }: { l: Limit; place: string | null; admin: boolean; nameOf: (g: string) => string; onSaved: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const inGame = place !== null, changed = Object.keys(setHere(l, inGame)).length > 0, elsewhere = inGame ? [] : l.games;
  return (
    <li data-limit={l.kind} className="rounded-2xl bg-card ring-1 ring-line">
      <button type="button" aria-expanded={open} onClick={() => { setOpen(!open); setSaved(false); }} className="flex w-full items-start gap-2 rounded-2xl px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 font-bold">{l.title}
            {changed && <span className="rounded-full bg-signal/25 px-2 py-0.5 text-xs text-ink ring-1 ring-signal">Changed</span>}
          </span>
          <span className="block text-sm text-muted">{summary(l, inGame)}</span>
          {elsewhere.length > 0 && <span className="block text-sm text-muted">Different in {elsewhere.map(nameOf).join(', ')}</span>}
        </span>
        <ChevronDown size={18} aria-hidden="true" className={'mt-1 shrink-0 text-muted ' + (open ? 'rotate-180' : '')} />
      </button>
      {saved && !open && <p role="status" className="px-4 pb-3 text-sm font-bold text-leaf">Saved. It counts from now on.</p>}
      {open && <Editor l={l} place={place} admin={admin} onClose={() => setOpen(false)} onSaved={async () => { await onSaved(); setOpen(false); setSaved(true); }} />}
    </li>
  );
}

/** One limit's roles: a number each, or Off, or No limit for the people chosen by hand. A single one is just its number. */
function Editor({ l, place, admin, onClose, onSaved }: { l: Limit; place: string | null; admin: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const inGame = place !== null, roles = rolesOf(l), low = lowest(l), high = highest(l);
  // What's typed; "none" stands for no limit.
  const start = (of: (r: Role) => Amount) => Object.fromEntries(ROLES.map((r) => { const a = of(r); return [r, a === null ? 'none' : String(a)]; })) as Record<Role, string>;
  const [typed, setTyped] = useState(() => start((r) => inForce(l, r, inGame)));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const put = (r: Role, v: string) => { setTyped({ ...typed, [r]: v }); setNote(null); };
  const mine = (r: Role) => r !== 'admin' || admin;
  const amounts = Object.fromEntries(ROLES.map((r) => [r, typed[r] === 'none' ? null : readAmount(typed[r], low, high)])) as Record<Role, Amount | undefined>;
  const wrong = roles.filter((r) => amounts[r] === undefined);
  const send = wrong.length ? {} : changes(l, inGame, amounts as Record<Role, Amount>);
  const back = roles.some((r) => mine(r) && amounts[r] !== otherwise(l, r, inGame));

  const save = async () => {
    const db = browserClient();
    if (!db || busy) return;
    setBusy(true);
    const { error } = await db.rpc('set_limit', { p_kind: l.kind, p_game: place, p_amounts: send });
    if (error) { setBusy(false); setNote(/fetch|network/i.test(error.message) ? "Couldn't reach the village. Try again." : error.message); return; }
    await onSaved().catch(() => {});
  };
  const pill = (on: boolean) => 'inline-flex h-10 items-center rounded-full px-3 text-xs font-bold ring-1 disabled:opacity-50 ' + (on ? 'bg-signal text-ink ring-signal' : 'bg-card ring-line hover:ring-ink');

  return (
    <form aria-label={l.title} className="grid gap-3 border-t border-line px-4 py-3" onSubmit={(e) => { e.preventDefault(); if (Object.keys(send).length) save(); }}>
      {l.note && <p className="text-sm text-muted">{l.note}</p>}
      <ul className="grid gap-2.5">
        {roles.map((r) => (
          <li key={r} data-role={r} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-28 flex-1 text-sm">
              <b className="block">{l.single ? 'Everywhere' : ROLE_NAMES[r]}</b>
              <span className="block text-xs text-muted">{!l.single && ROLE_HINTS[r] && !(r === 'new' && l.kind.startsWith('video')) ? `${ROLE_HINTS[r]} · ` : ''}{inGame ? 'village' : 'normally'} {amountText(otherwise(l, r, inGame))}</span>
            </span>
            {mine(r) ? (
              <span className="flex items-center gap-1.5">
                <input value={typed[r] === 'none' ? '' : typed[r]} onChange={(e) => put(r, e.target.value)} inputMode="numeric" maxLength={4} autoComplete="off"
                  aria-label={l.single ? l.title : `${l.title}, ${ROLE_NAMES[r]}`} aria-invalid={amounts[r] === undefined || undefined} placeholder="–"
                  className={'h-10 w-16 rounded-xl bg-card-2 px-2 text-center font-bold outline-none ring-1 focus:ring-2 focus:ring-signal ' + (amounts[r] === undefined ? 'ring-berry' : 'ring-line')} />
                {!l.single && <button type="button" aria-pressed={amounts[r] === 0} onClick={() => put(r, '0')} className={pill(amounts[r] === 0)}>Off</button>}
                {l.single ? null : mayBeUnlimited(r)
                  ? <button type="button" aria-pressed={amounts[r] === null} onClick={() => put(r, 'none')} className={pill(amounts[r] === null)}>No limit</button>
                  : <span className="hidden w-[4.6rem] sm:block" aria-hidden="true" />}
              </span>
            ) : <span className="text-sm text-muted">{amountText(inForce(l, r, inGame))} · only the Admin changes this</span>}
          </li>
        ))}
      </ul>
      {wrong.length > 0 && <p role="alert" className="text-sm font-bold text-berry">{l.single ? 'Use' : `${wrong.map((r) => ROLE_NAMES[r]).join(', ')}:`} a whole number from {low} to {high}.</p>}
      {note && <p role="alert" className="text-sm font-bold text-berry">{note}</p>}
      <span className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy || !Object.keys(send).length} className="btn-primary inline-flex h-10 items-center rounded-full px-5 text-sm font-bold disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" onClick={onClose} className="inline-flex h-10 items-center rounded-full px-3 text-sm font-bold text-muted hover:text-ink">Cancel</button>
        {back && (
          <button type="button" onClick={() => { const to = start((r) => (mine(r) ? otherwise(l, r, inGame) : inForce(l, r, inGame))); setTyped(to); setNote(null); }}
            className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-muted hover:text-ink">
            <RotateCcw size={14} aria-hidden="true" /> {inGame ? 'Same as the village' : 'Back to normal'}
          </button>
        )}
      </span>
    </form>
  );
}
