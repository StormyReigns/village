'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useId, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { formMessage, formThing, RIGHTS_STATEMENT, RIGHTS_TICK, type ConcernThing } from '@/lib/concerns';
import { SUPABASE_URL } from '@/lib/supabase/config';
import { useAccount } from '../useVillager';
import { device } from './device';
import { CHECK_KEY, HumanCheck, type Check } from './HumanCheck';
import { MessageReport } from './MessageReport';
import { pictureNow } from './store';

const AGAIN = 'It couldn’t be sent. What you wrote is still here: try again in a moment.';
const BROKEN = 'The check above Send didn’t work here, so this wasn’t sent. Something in your browser may be blocking it. You can also sign in and send it without the check.';
const BOX = 'w-full rounded-xl bg-card px-3 py-2.5 text-base outline-none ring-1 ring-line placeholder:text-muted focus:ring-2 focus:ring-signal';

/** The full form (docs/staff.md, "Concerns"): who, how to answer them, which work, where it shows, and that it's theirs. */
export function ConcernForm() {
  const at = useSearchParams(), message = formMessage(at), thing = formThing(at);
  const key = [thing?.ref, thing?.card, thing?.message].join();
  // Opened on a message alone: that's the message reported, by anyone.
  if (message) return <MessageReport key={message} id={message} />;
  // Opened from something else: a fresh form.
  return (
    <>
      <h1 className="font-display text-3xl leading-tight">Report a concern</h1>
      <p className="mt-2 text-muted">Is something on Village your work, or about you? Tell us here. You don’t need an account.</p>
      <Form key={key} thing={thing} />
    </>
  );
}

function Form({ thing }: { thing: ConcernThing | null }) {
  // The boxes keep their own words: on a slow phone someone may start typing before this page is ready to listen.
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [sent, setSent] = useState<{ blurred: boolean; email: string } | null>(null);
  const ids = useId();
  // Only without an account: a check that a person is here. One is good for one form, so each try starts a new one.
  const visitor = useAccount() === null, checks = visitor && Boolean(CHECK_KEY);
  const [check, setCheck] = useState<Check>('waiting'), [tries, setTries] = useState(0);
  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget), said = (k: string) => String(f.get(k) ?? '').trim();
    if (!f.has('mine')) { setError('Tick the box under the statement first.'); return; }
    if (checks && check === 'waiting') { setError('The check above Send isn’t done yet. Once it shows its tick, send again.'); return; }
    setBusy(true);
    setError('');
    const statement = `${RIGHTS_TICK}\n\n${RIGHTS_STATEMENT}`;
    let wrong = '', blurred = false;
    if (visitor) {
      const r = await fetch('/api/concern', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: said('name'), email: said('email'), work: said('work'), place: said('place'), statement, device: device(),
          ref: thing?.ref ?? null, card: thing?.card ?? null, message: thing?.message ?? null, token: typeof check === 'object' ? check.token : null,
        }),
      }).catch(() => null);
      const got = await r?.json().catch(() => null) as { blurred?: boolean; error?: string } | null;
      if (r?.ok && got) blurred = Boolean(got.blurred); else wrong = got?.error || AGAIN;
      if (wrong && check === 'broken' && r?.status === 400) wrong = BROKEN;
    } else {
      const { data, error: err } = await browserClient()?.rpc('raise_rights_concern', {
        p_name: said('name'), p_email: said('email'), p_work: said('work'), p_place: said('place'), p_statement: statement, p_device: device(),
        p_ref: thing?.ref ?? null, p_card: thing?.card ?? null, p_message: thing?.message ?? null,
      }) ?? { data: null, error: { message: '', code: '' } };
      if (err) wrong = err.code === 'P0001' ? err.message : AGAIN;
      blurred = Boolean((data as { blurred?: boolean } | null)?.blurred);
    }
    setBusy(false);
    if (wrong) { setError(wrong); setCheck('waiting'); setTries((n) => n + 1); return; }
    if (blurred && thing?.ref) pictureNow(thing.ref, 'blurred');
    setSent({ blurred, email: said('email') });
    window.scrollTo({ top: 0 });
  };

  if (sent) {
    return (
      <section role="status" className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-line">
        <h2 className="flex items-center gap-2 font-display text-xl"><CircleCheck size={20} className="shrink-0 text-leaf" aria-hidden="true" /> It’s sent. Thank you.</h2>
        <p className="mt-2">{sent.blurred ? 'The picture is blurred for everyone while staff look.' : thing?.ref ? 'Staff have it now. They’ll look at the picture, and blur it if they need to.' : 'Staff have it now, and will look at it.'} If they need to know more, they’ll write to {sent.email}.</p>
        <Link href="/" className="btn-primary mt-4 inline-flex rounded-full px-5 py-2.5 font-bold">To the village square</Link>
      </section>
    );
  }
  return (
    <>
      <section aria-labelledby={`${ids}-next`} className="mt-6 rounded-2xl bg-card-2 p-4 ring-1 ring-line">
        <h2 id={`${ids}-next`} className="font-display text-lg">What happens next</h2>
        <ol className="mt-1.5 grid list-decimal gap-1.5 pl-5">
          <li>{thing?.ref && !(visitor && !CHECK_KEY) ? 'Staff get it right away. The picture usually blurs for everyone as soon as you send this, unless staff have looked at it before and put it back.' : 'Staff get it right away, and can blur what it’s about while they look.'}</li>
          <li>Village’s staff look at it, and put it back, take it down, or show a placeholder in its place.</li>
          <li>If they need to know more, they write to your email. Only the people who run Village see your name and email. Whoever added it is told it’s being looked at, never by whom.</li>
        </ol>
      </section>
      <form onSubmit={send} className="mt-6 grid gap-5">
        {thing?.ref && (
          <div className="flex items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-line">
            {/* eslint-disable-next-line @next/next/no-img-element -- a picture from our own storage, any size */}
            <img src={thing.ref.startsWith('/') ? thing.ref : `${SUPABASE_URL}/storage/v1/object/public/${thing.ref}`} alt="The picture this is about" className="h-16 w-20 shrink-0 rounded-lg bg-card-2 object-cover" />
            <p className="min-w-0 text-sm"><b className="block">About this picture</b><span className="text-muted">Staff get it with your form.</span></p>
          </div>
        )}
        <label className="grid gap-1.5 font-bold">Your name
          <input required name="name" minLength={2} maxLength={120} autoComplete="name" className={BOX + ' font-normal'} />
        </label>
        <label className="grid gap-1.5 font-bold">Your email
          <input required type="email" name="email" maxLength={200} autoComplete="email" className={BOX + ' font-normal'} />
        </label>
        <label className="grid gap-1.5 font-bold">What’s yours
          <textarea required name="work" minLength={3} maxLength={1000} rows={3} placeholder="The drawing, photo or text, and where you first published it" className={BOX + ' font-normal'} />
        </label>
        <label className="grid gap-1.5 font-bold">Where it shows on Village
          <textarea required={!thing} name="place" defaultValue={thing?.where ?? ''} minLength={3} maxLength={1000} rows={2} placeholder="A link, or the game and page" className={BOX + ' font-normal'} />
        </label>
        <div className="grid gap-3 rounded-2xl bg-card p-4 ring-1 ring-line">
          <p data-legal className="whitespace-pre-line text-sm text-muted">{RIGHTS_STATEMENT}</p>
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" name="mine" onChange={() => setError('')} className="mt-0.5 size-5 shrink-0 accent-(--ink)" />
            <span>{RIGHTS_TICK}</span>
          </label>
        </div>
        {checks && <HumanCheck key={tries} onChange={setCheck} />}
        {error && <p role="alert" className="font-bold text-berry">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary min-h-12 rounded-full px-6 text-lg font-bold disabled:opacity-60">{busy ? 'Sending…' : 'Send'}</button>
      </form>
    </>
  );
}
