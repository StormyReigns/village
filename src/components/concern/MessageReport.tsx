'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { useMessage } from '@/components/forum/linked';
import { callStaff } from '@/lib/call-staff';
import { browserClient } from '@/lib/supabase/browser';
import { isSerious, seriousNote, VISITOR_REASONS, type ReportReason } from '@/lib/reports';
import { useAccount } from '../useVillager';
import { device } from './device';
import { CHECK_KEY, HumanCheck, type Check } from './HumanCheck';

const AGAIN = 'It couldn’t be sent. What you wrote is still here: try again in a moment.';
const BOX = 'w-full rounded-xl bg-card px-3 py-2.5 text-base font-normal outline-none ring-1 ring-line placeholder:text-muted focus:ring-2 focus:ring-signal';

/** Report a message without an account (docs/staff.md, "Reports"): opened from the message's own menu, with the message already in it. */
export function MessageReport({ id }: { id: number }) {
  const { state, data: m } = useMessage(id);
  const account = useAccount(), visitor = account === null, checks = visitor && Boolean(CHECK_KEY);
  const [picked, setPicked] = useState<ReportReason | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false);
  // One check is good for one try.
  const [check, setCheck] = useState<Check>('waiting'), [tries, setTries] = useState(0);
  const back = m?.href ?? '/forums';

  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    if (!picked) { setError('Pick what’s wrong with it first.'); return; }
    if (checks && check === 'waiting') { setError('The check above Send isn’t done yet. Once it shows its tick, send again.'); return; }
    const reason = picked, f = new FormData(e.currentTarget), said = (k: string) => String(f.get(k) ?? '').trim();
    setBusy(true);
    setError('');
    let wrong = '';
    if (account) {
      const { error: err } = await browserClient()?.from('flags').insert({ message_id: id, reason, note: said('note') || null, reporter_id: account.id }) ?? { error: { code: '', message: '' } };
      if (err) wrong = err.code === '23505' ? 'You’ve reported this one already.' : err.code === 'P0001' ? err.message : AGAIN;
    } else {
      const r = await fetch('/api/report', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: id, reason, note: said('note'), email: said('email'), device: device(), token: typeof check === 'object' ? check.token : null }),
      }).catch(() => null);
      if (!r?.ok) wrong = (await r?.json().catch(() => null) as { error?: string } | null)?.error || AGAIN;
    }
    setBusy(false);
    if (wrong) { setError(wrong); setCheck('waiting'); setTries((n) => n + 1); return; }
    callStaff(reason);
    setSent(true);
    window.scrollTo({ top: 0 });
  };

  const head = <h1 className="font-display text-3xl leading-tight">Report this message</h1>;
  if (sent) {
    return (
      <section role="status" className="rounded-2xl bg-card p-5 ring-1 ring-line">
        <h1 className="flex items-center gap-2 font-display text-xl"><CircleCheck size={20} className="shrink-0 text-leaf" aria-hidden="true" /> Sent.</h1>
        <p className="mt-2">{isSerious(picked) ? 'The people who run the village will look at it.' : 'The moderators will look at it.'}</p>
        <Link href={back} className="btn-primary mt-4 inline-flex min-h-11 items-center rounded-full px-5 font-bold">Back to the chat</Link>
      </section>
    );
  }
  if (state === 'gone') return <>{head}<p className="mt-2 text-muted">This message isn’t here any more, so there’s nothing to report.</p><Link href={back} className="btn-primary mt-4 inline-flex min-h-11 items-center rounded-full px-5 font-bold">To the forums</Link></>;
  const note = seriousNote(picked);
  return (
    <>
      {head}
      <p className="mt-2 text-muted">You don’t need an account.</p>
      <div data-reported className="mt-4 min-h-16 rounded-2xl bg-card-2 px-4 py-3 ring-1 ring-line">
        {m ? <><p className="text-sm text-muted"><b className="text-ink">{m.author.name}</b>, in {m.chat}</p><p className="mt-0.5 line-clamp-4 break-words">{m.line}</p></>
          : state === 'offline' ? <p className="text-sm text-muted">The message couldn’t be shown here. You can still report it.</p>
            : <div className="shimmer h-10 rounded-lg" />}
      </div>
      <form onSubmit={send} className="mt-5 grid gap-5">
        <fieldset>
          <legend className="font-bold">What’s wrong with it?</legend>
          <div role="radiogroup" aria-label="What’s wrong with it?" className="mt-2 flex flex-wrap gap-2">
            {VISITOR_REASONS.map((r) => (
              <button key={r.key} type="button" role="radio" aria-checked={picked === r.key} onClick={() => { setPicked(r.key); setError(''); }}
                className={'min-h-11 rounded-full px-4 font-bold ring-1 ' + (picked === r.key ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line hover:ring-ink')}>{r.label}</button>
            ))}
          </div>
          {note && <p role="status" className="mt-2 text-sm text-muted">{note}</p>}
        </fieldset>
        <label className="grid gap-1.5 font-bold"><span>Anything to add? <span className="font-normal text-muted">Optional</span></span>
          <textarea name="note" maxLength={500} rows={2} className={BOX} />
        </label>
        {visitor && (
          <label className="grid gap-1.5 font-bold"><span>Your email <span className="font-normal text-muted">Optional, if you’d like to hear back</span></span>
            <input type="email" name="email" maxLength={200} autoComplete="email" className={BOX} />
            <span className="text-sm font-normal text-muted">Only the people who run Village see it.</span>
          </label>
        )}
        {checks && <HumanCheck key={tries} onChange={setCheck} />}
        {error && <p role="alert" className="font-bold text-berry">{error}</p>}
        <button type="submit" disabled={busy || account === undefined} className="btn-primary min-h-12 rounded-full px-6 text-lg font-bold disabled:opacity-60">{busy ? 'Sending…' : 'Send report'}</button>
      </form>
    </>
  );
}
