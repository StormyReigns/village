'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { EyeOff, ImageIcon, ShieldQuestion, Trash2, Undo2 } from 'lucide-react';
import { reportsChanged } from '@/components/chat/badge';
import { pictureNow } from '@/components/concern/store';
import { concernReason, fileOf, gatherConcerns, misplaced, type ConcernRow, type Decision, type PictureState } from '@/lib/concerns';
import { upFirst } from '@/lib/mod-log';
import { messageHref } from '@/lib/reports';
import { browserClient } from '@/lib/supabase/browser';

// Concerns in the Staff Room (docs/staff.md, "Concerns"): rights and legal issues, as a kind of their own beside reports. One tap
// decides; nothing is destroyed. A picture that's removed or swapped has its file moved to a private place, and moved back when restored.

const HELD = 'held-pictures', CHANGED = 'village:concerns-changed';
const NOW: Record<Exclude<Decision, 'close'>, PictureState | 'shown'> = { restore: 'shown', remove: 'removed', swap: 'swapped' };
const SAID: Record<Decision, string> = { restore: 'Restored', remove: 'Removed', swap: 'Swapped for a placeholder', close: 'Closed' };
const pill = 'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold disabled:opacity-50 pointer-coarse:min-h-11 ';

/** Puts a picture's file where its state says. The site's own files stay where they are: they're only not drawn. */
async function moveFile(ref: string, away: boolean): Promise<boolean> {
  const db = browserClient(), at = fileOf(ref);
  if (!at) return true;
  if (!db) return false;
  const { error } = away ? await db.storage.from(at.bucket).move(at.path, ref, { destinationBucket: HELD })
    : await db.storage.from(HELD).move(ref, at.path, { destinationBucket: at.bucket });
  return !error;
}

function useRows(done: boolean, on = true) {
  const [rows, setRows] = useState<ConcernRow[] | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await browserClient()?.rpc('staff_concerns', { p_done: done }) ?? { data: null, error: true };
    // One that couldn't be read keeps what it had.
    if (!error) setRows((data ?? []) as ConcernRow[]);
  }, [done]);
  useEffect(() => {
    if (!on) return;
    const look = () => { load().catch(() => {}); };
    look();
    const t = setInterval(look, 30_000);
    window.addEventListener(CHANGED, look);
    return () => { clearInterval(t); window.removeEventListener(CHANGED, look); };
  }, [load, on]);
  return useMemo(() => (rows ? gatherConcerns(rows) : null), [rows]);
}

interface Shared { gameName: (id: string) => string; ago: (iso: string) => string }

/** What's waiting, at the top of the Staff Room. */
export function OpenConcerns(p: Shared) {
  const list = useRows(false);
  if (!list?.length) return null;
  return (
    <section aria-label="Concerns" className="thin-scroll mb-3 shrink-0 rounded-2xl bg-card ring-2 ring-ink lg:max-h-[40%] lg:overflow-y-auto">
      <h2 className="flex items-center gap-2 px-4 pb-1 pt-3 font-display text-lg"><ShieldQuestion size={18} aria-hidden="true" /> {list.length === 1 ? '1 concern to look at' : `${list.length} concerns to look at`}</h2>
      <ul className="divide-y divide-line">{list.map((c) => <Concern key={c.key} rows={c.rows} {...p} />)}</ul>
    </section>
  );
}

/** The ones decided lately, to change a decision; read once it's opened. */
export function DecidedConcerns(p: Shared) {
  const [open, setOpen] = useState(false);
  const list = useRows(true, open);
  return (
    <div className="rounded-2xl bg-card ring-1 ring-line">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
        <ShieldQuestion size={17} className="shrink-0" aria-hidden="true" />
        <span className="min-w-0"><b className="block">Concerns decided</b><span className="block text-sm text-muted">See the latest, or change one</span></span>
      </button>
      {open && (!list ? <p className="px-3 pb-3 text-sm text-muted">Loading…</p> : !list.length ? <p className="px-3 pb-3 text-sm text-muted">None yet.</p>
        : <ul className="divide-y divide-line border-t border-line">{list.map((c) => <Concern key={c.key} rows={c.rows} done {...p} />)}</ul>)}
    </div>
  );
}

function Concern({ rows, done = false, gameName, ago }: { rows: ConcernRow[]; done?: boolean } & Shared) {
  const r = rows[0];
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const again = () => { window.dispatchEvent(new Event(CHANGED)); window.dispatchEvent(new Event('village:mods-changed')); reportsChanged(); };
  const lost = 'It’s decided, but the picture’s file couldn’t be moved. It’s under “Concerns decided”, to try again.';
  const run = async (fn: () => PromiseLike<{ error: { message: string; code?: string } | null }>, then: () => Promise<boolean> = async () => true) => {
    if (busy) return;
    setBusy(true);
    setError('');
    let e: { message: string; code?: string } | null;
    try { ({ error: e } = await fn()); } catch { e = { message: '' }; }
    if (e) setError(e.code === 'P0001' ? e.message : 'Couldn’t reach the village. Try again.');
    else if (!await then().catch(() => false)) setError(lost);
    setBusy(false);
    again();
  };
  const db = browserClient();
  const decide = (d: Decision) => db && run(() => db.rpc('decide_concern', { p_id: r.id, p_decision: d, p_note: null }), async () => {
    if (!r.ref || d === 'close') return true;
    pictureNow(r.ref, NOW[d]);
    const away = d !== 'restore';
    return away === r.put_away || moveFile(r.ref, away);
  });
  const blur = () => db && run(() => db.rpc('blur_picture', { p_ref: r.ref, p_card: r.card_id, p_message: r.message_id, p_page: null }), async () => { pictureNow(r.ref!, 'blurred'); return true; });
  const form = rows.filter((x) => x.kind === 'form');
  const people = rows.filter((x) => x.kind === 'quick').length;
  const names = [...new Set(rows.map((x) => x.reporter_name).filter(Boolean))].join(', ');
  const reasons = [...new Set(rows.flatMap((x) => concernReason(x.reason) ?? []))].join(', ');
  const where = r.ref || r.card_id ? r.place : r.described ?? 'Somewhere they described';
  const at = r.message_id ? messageHref(r.game_id, r.message_id) : r.page;
  const act = (d: Decision, words: string, Icon: typeof Undo2, main = false) => (
    <button key={d} type="button" disabled={busy} onClick={() => decide(d)} className={pill + (main ? 'btn-primary' : 'bg-card ring-1 ring-line hover:ring-ink')}><Icon size={15} aria-hidden="true" /> {words}</button>
  );
  return (
    <li data-concern={r.id} data-state={r.state ?? undefined} className="px-4 py-3">
      <div className="flex flex-wrap gap-3 sm:flex-nowrap">
        {r.ref && <Look row={r} />}
        <div className="min-w-0 flex-1 basis-48">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {form.length > 0 && <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-bold text-white">Rights holder’s form</span>}
            {reasons && <span className="rounded-full bg-card-2 px-2 py-0.5 text-xs font-bold ring-1 ring-line">{reasons}</span>}
            <span className="text-xs text-muted">{done && r.decided_at ? `${ago(r.decided_at)}` : ago(r.at)}</span>
          </p>
          <p className="mt-1 break-words font-bold">{upFirst(where ?? 'A picture')}</p>
          <p className="text-sm text-muted">
            {[r.game_id && gameName(r.game_id), r.owner_name && `added by ${r.owner_name}`, r.ref && !done && (r.state === 'blurred' ? 'blurred for everyone' : 'not blurred yet')].filter(Boolean).join(' · ')}
          </p>
          {names ? <p className="text-sm text-muted">Raised by <b className="text-ink">{names}</b></p> : people > 1 && <p className="text-sm text-muted">Raised by {people} people</p>}
          {form.map((f) => <FormWords key={f.id} f={f} place={where} />)}
          {done && r.decision && <p className="mt-1 text-sm"><b>{SAID[r.decision]}</b>{r.decided_name && ` by ${r.decided_name}`}{r.decision_note && `: “${r.decision_note}”`}</p>}
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {!r.can_act ? <span className="text-xs text-muted">{r.game_id ? `${gameName(r.game_id)}’s mods` : 'ArchMods'} can decide this one.</span> : r.ref ? (
          <>
            {r.state !== 'shown' ? act('restore', 'Restore', Undo2, !done) : !done && act('restore', 'Keep it', Undo2, true)}
            {!done && r.state === 'shown' && <button type="button" disabled={busy} onClick={blur} className={pill + 'bg-card ring-1 ring-line hover:ring-ink'}><EyeOff size={15} aria-hidden="true" /> Blur</button>}
            {r.state !== 'removed' && act('remove', 'Remove', Trash2)}
            {r.state !== 'swapped' && act('swap', 'Swap for placeholder', ImageIcon)}
            {done && misplaced(r) && (
              <button type="button" disabled={busy} onClick={() => run(async () => ({ error: null }), () => moveFile(r.ref!, !r.put_away))} className={pill + 'text-report ring-1 ring-report/40'}>Its file didn’t move. Try again</button>
            )}
          </>
        ) : !done && act('close', 'Close', Undo2, true)}
        {at && <Link href={at} className={pill + 'text-muted hover:text-ink'}>Open</Link>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-bold text-report">{error}</p>}
    </li>
  );
}

/** What the rights holder wrote. Who they are only reaches ArchMods and the Admin. */
function FormWords({ f, place }: { f: ConcernRow; place: string | null }) {
  return (
    <div className="mt-1.5 grid gap-0.5 break-words border-l-2 border-line pl-2.5 text-sm">
      {f.work && <p><b>Their work:</b> {f.work}</p>}
      {f.described && f.described !== place && <p><b>Where:</b> {f.described}</p>}
      {f.contact_email ? <p><b>From:</b> {f.contact_name}, <a href={`mailto:${f.contact_email}`} className="underline underline-offset-2">{f.contact_email}</a></p>
        : f.can_act && <p className="text-muted">An ArchMod can see who sent it and write to them.</p>}
    </div>
  );
}

/** The picture, covered until a tap: whoever decides has to see it, but not by surprise. */
function Look({ row }: { row: ConcernRow }) {
  const [src, setSrc] = useState<string | null>(null), [failed, setFailed] = useState(false);
  const ref = row.ref!, at = fileOf(ref);
  const see = async () => {
    const db = browserClient();
    if (!at) { setSrc(ref); return; }
    if (!db) return;
    if (!row.put_away) { setSrc(db.storage.from(at.bucket).getPublicUrl(at.path).data.publicUrl); return; }
    const { data } = await db.storage.from(HELD).createSignedUrl(ref, 60);
    if (data) setSrc(data.signedUrl); else setFailed(true);
  };
  const box = 'grid h-24 w-32 shrink-0 place-items-center overflow-hidden rounded-xl bg-card-2 text-center text-xs font-bold text-muted ring-1 ring-line';
  if (failed) return <span className={box}>The picture couldn’t be opened</span>;
  if (!row.can_act) return <span className={box}><EyeOff size={18} aria-hidden="true" /></span>;
  // eslint-disable-next-line @next/next/no-img-element -- a picture from our own storage, any size
  return src ? <a href={src} target="_blank" rel="noopener noreferrer" className={box}><img data-see src={src} alt="The picture this is about" onError={() => setFailed(true)} className="size-full object-contain" /></a>
    : <button type="button" onClick={see} className={box + ' hover:ring-ink'}><span className="grid justify-items-center gap-1"><EyeOff size={18} aria-hidden="true" /> See the picture</span></button>;
}
