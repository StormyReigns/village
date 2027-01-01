'use client';

import { useState } from 'react';
import { UserPen } from 'lucide-react';
import { isArchMod, useVillager } from '@/components/useVillager';
import { browserClient } from '@/lib/supabase/browser';

const WHAT = [{ key: 'both', label: 'Both' }, { key: 'name', label: 'Name' }, { key: 'username', label: 'Username' }] as const;

/** ArchMods and the Admin: gives a villager the village's own name back (docs/staff.md, "Names"), with a reason they'll read. `flag`: from a
 *  report about them, which it closes too. Who may is decided in the database (reset_name, 20270128000000_serious_reports.sql). */
export function NameReset({ id, name, flag, onDone }: { id: string; name: string; flag?: number; onDone?: (called: string) => void }) {
  const me = useVillager();
  const [open, setOpen] = useState(false);
  const [what, setWhat] = useState<(typeof WHAT)[number]['key']>('both');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  if (!isArchMod(me) || me?.id === id) return null;

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    const db = browserClient();
    if (!db || busy) return;
    setBusy(true);
    const { data, error } = await db.rpc('reset_name', { who: id, what, why: why.trim() });
    // The name is reset either way: a report that didn't close is still there to close.
    if (!error && flag) await db.rpc('handle_report', { p_flag: flag, p_hide: false, p_why: why.trim() });
    setBusy(false);
    if (error) { setNote({ ok: false, text: error.code === 'PGRST202' ? 'Resetting names is almost ready: the database needs one more update.' : /fetch|network/i.test(error.message) ? 'Couldn’t reach the village. Try again.' : error.message }); return; }
    setNote({ ok: true, text: `They’re ${data} now. They can pick another name in 7 days.` });
    setOpen(false);
    setWhy('');
    window.dispatchEvent(new Event('village:mods-changed'));
    onDone?.(String(data));
  };
  const pill = 'tap inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold disabled:opacity-50 ';

  return (
    <>
      {!open && (
        <button type="button" onClick={() => { setOpen(true); setNote(null); }} className={pill + 'bg-card text-ink ring-1 ring-line hover:ring-ink'}>
          <UserPen size={15} aria-hidden="true" /> Reset name
        </button>
      )}
      {open && (
        <form onSubmit={go} aria-label={`Reset the name of ${name}`} className="grid w-full gap-3 rounded-2xl bg-card-2 p-3 text-ink ring-1 ring-line">
          <p className="text-sm">{name} becomes “Villager” with the next free number, and can pick another name in 7 days.</p>
          <span role="group" aria-label="What to reset" className="flex flex-wrap gap-2">
            {WHAT.map((w) => (
              <button key={w.key} type="button" aria-pressed={what === w.key} onClick={() => setWhat(w.key)}
                className={pill + (what === w.key ? 'bg-ink text-white' : 'bg-card ring-1 ring-line hover:ring-ink')}>{w.label}</button>
            ))}
          </span>
          <label className="grid gap-1 text-sm font-bold">
            Why? They’ll read this
            <input autoFocus value={why} onChange={(e) => { setWhy(e.target.value); setNote(null); }} maxLength={300} placeholder="That name is hurtful"
              className="h-10 rounded-xl bg-card px-3 font-normal outline-none ring-1 ring-line focus:ring-2 focus:ring-signal" />
          </label>
          <span className="flex gap-2">
            <button type="submit" disabled={busy || why.trim().length < 3} className={pill + 'btn-primary'}>{busy ? 'Resetting…' : flag ? 'Reset and close' : 'Reset'}</button>
            <button type="button" onClick={() => setOpen(false)} className={pill + 'text-muted hover:text-ink'}>Cancel</button>
          </span>
        </form>
      )}
      {note && <p role={note.ok ? 'status' : 'alert'} className={`w-full text-sm font-bold ${note.ok ? 'text-leaf' : 'text-berry'}`}>{note.text}</p>}
    </>
  );
}
