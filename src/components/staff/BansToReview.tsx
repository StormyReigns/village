'use client';

import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';

interface Ban {
  id: number; at: string; who: string; who_name: string; game_id: string | null; reason: string; until: string; in_force: boolean;
  lifted_at: string | null; by_name: string | null; earlier: number; can_review: boolean;
}
type Decision = 'extend' | 'keep' | 'retract';
const LENGTHS = [{ days: 1, label: '1 day' }, { days: 7, label: '7 days' }, { days: 30, label: '30 days' }, { days: null, label: 'Until lifted' }];
const DO: Record<Decision, { label: string; says: string; send: string }> = {
  extend: { label: 'Extend', says: 'They stay out for longer, counted from now.', send: 'Extend it' },
  keep: { label: 'Keep', says: 'It ends after its hour, and stays on their record.', send: 'Keep it' },
  retract: { label: 'Retract', says: 'It ends now if it hasn’t yet, and is marked as a mistake.', send: 'Retract it' },
};

/** 1-hour bans nobody has decided on yet (docs/staff.md, "1-hour bans"). A game's mod sees them; an ArchMod or the Admin decides. */
export function BansToReview({ gameName, ago }: { gameName: (id: string) => string; ago: (iso: string) => string }) {
  const [bans, setBans] = useState<Ban[] | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await browserClient()?.rpc('staff_bans') ?? { data: null, error: true };
    if (!error) setBans((data ?? []) as Ban[]);
  }, []);
  useEffect(() => {
    const look = () => { load().catch(() => {}); };
    look();
    const t = setInterval(look, 30_000);
    window.addEventListener('village:mods-changed', look);
    return () => { clearInterval(t); window.removeEventListener('village:mods-changed', look); };
  }, [load]);
  if (!bans?.length) return null;
  return (
    <section aria-label="Bans to review" className="thin-scroll mb-3 shrink-0 rounded-2xl bg-card ring-2 ring-report lg:max-h-[30%] lg:overflow-y-auto">
      <h2 className="flex items-center gap-2 px-4 pb-1 pt-3 font-display text-lg text-report">
        <ShieldAlert size={18} aria-hidden="true" /> {bans.length === 1 ? '1 ban to review' : `${bans.length} bans to review`}
      </h2>
      <ul className="divide-y divide-line">{bans.map((b) => <Review key={b.id} ban={b} where={b.game_id ? gameName(b.game_id) : 'Everywhere'} ago={ago} />)}</ul>
    </section>
  );
}

function Review({ ban: b, where, ago }: { ban: Ban; where: string; ago: (iso: string) => string }) {
  const [doing, setDoing] = useState<Decision | null>(null);
  const [days, setDays] = useState<number | null>(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pill = 'inline-flex h-9 items-center rounded-full px-3.5 text-sm font-bold disabled:opacity-50 ';
  const decide = async () => {
    const db = browserClient();
    if (!db || !doing || busy) return;
    setBusy(true);
    setError(null);
    const { error: e } = await db.rpc('review_ban', { p_ban: b.id, p_decision: doing, p_days: doing === 'extend' ? days : null, p_note: note.trim() || null });
    setBusy(false);
    if (e) setError(/fetch|network/i.test(e.message) ? "Couldn't reach the village. Try again." : e.message);
    // The list, and the log, read themselves again.
    window.dispatchEvent(new Event('village:mods-changed'));
  };
  const until = new Date(b.until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return (
    <li data-ban={b.id} className="px-4 py-3">
      <p className="break-words"><b>{b.who_name}</b>: {b.reason}</p>
      <p className="mt-0.5 text-xs text-muted">
        {where} · by {b.by_name ?? 'someone who left'} · {ago(b.at)} · {b.lifted_at ? 'lifted early' : b.in_force ? `ends at ${until}` : 'its hour is over'}
        {b.earlier > 0 && ` · ${b.earlier} earlier ban${b.earlier === 1 ? '' : 's'} or mute${b.earlier === 1 ? '' : 's'}`}
      </p>
      {b.can_review ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(DO) as Decision[]).map((d) => (
            <button key={d} type="button" aria-expanded={doing === d} onClick={() => { setDoing(doing === d ? null : d); setError(null); }}
              className={pill + (doing === d ? 'bg-ink text-white' : 'bg-card ring-1 ring-line hover:ring-ink')}>{DO[d].label}</button>
          ))}
        </div>
      ) : <p className="mt-1 text-xs text-muted">An ArchMod will extend, keep or retract it.</p>}
      {doing && (
        <form className="mt-2 grid gap-2 rounded-xl bg-card-2 p-3 ring-1 ring-line" onSubmit={(e) => { e.preventDefault(); decide(); }}>
          <p className="text-sm">{DO[doing].says}</p>
          {doing === 'extend' && (
            <span role="group" aria-label="How long" className="flex flex-wrap gap-2">
              {LENGTHS.map((l) => (
                <button key={l.label} type="button" aria-pressed={days === l.days} onClick={() => setDays(l.days)}
                  className={pill + (days === l.days ? 'bg-ink text-white' : 'bg-card ring-1 ring-line hover:ring-ink')}>{l.label}</button>
              ))}
            </span>
          )}
          <label className="grid gap-1 text-sm font-bold">
            Why? (optional, only staff see it)
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="h-10 rounded-xl bg-card px-3 font-normal outline-none ring-1 ring-line focus:ring-2 focus:ring-signal" />
          </label>
          <span className="flex gap-2">
            <button type="submit" disabled={busy} className={pill + 'btn-primary'}>{busy ? 'Sending…' : DO[doing].send}</button>
            <button type="button" onClick={() => setDoing(null)} className={pill + 'text-muted hover:text-ink'}>Cancel</button>
          </span>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-sm font-bold text-report">{error}</p>}
    </li>
  );
}
