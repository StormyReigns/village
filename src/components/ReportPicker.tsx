'use client';

import { useEffect, useRef, useState } from 'react';
import { HELP_LINE, isSerious, PERSON_REASONS, REASONS, SERIOUS, seriousNote, type ReportReason } from '@/lib/reports';

const NAMED = 'named';

/** Pick what's wrong, add a note if you like, send (docs/staff.md, "Reports"). The four serious reasons stand apart: they go to the ArchMods
 *  and the Admin only. Once sent it says so for a few seconds, then goes by itself: whoever shows it keeps it until `onDone`.
 *  `named`: on a message, its writer's name or picture can be picked too, and that reports the person. */
export function ReportPicker({ about, named = false, send, onDone }: {
  about: 'message' | 'person' | 'other'; named?: boolean; send: (reason: ReportReason, note: string, person: boolean) => Promise<string | null>; onDone: () => void;
}) {
  const [picked, setPicked] = useState<ReportReason | typeof NAMED | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Opened from a menu, it may be below the end of the chat.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { form.current?.scrollIntoView({ block: 'nearest' }); }, []);
  // What's said about a serious one makes the form taller: Send stays in view.
  useEffect(() => { if (seriousNote(picked)) form.current?.scrollIntoView({ block: 'nearest' }); }, [picked]);
  if (sent) {
    return (
      <div role="status" className="mt-2 rounded-2xl bg-leaf-soft px-3 py-2 text-sm text-leaf">
        <p>{isSerious(picked) ? 'Sent. The people who run the village will look at it.' : 'Sent. The moderators will look at it.'}</p>
        {picked === 'self_harm' && <p className="mt-1 font-bold">{HELP_LINE}</p>}
      </div>
    );
  }
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!picked || busy) return;
    setBusy(true);
    const err = await send(picked === NAMED ? 'rude' : picked, note, about === 'person' || picked === NAMED);
    setBusy(false);
    setError(err ?? '');
    // The help line is there to be read: that one stays until they leave.
    if (!err) { setSent(true); if (picked !== 'self_harm') setTimeout(onDone, 6000); }
  };
  const chip = (key: ReportReason | typeof NAMED, label: string) => (
    <button key={key} type="button" role="radio" aria-checked={picked === key} onClick={() => { setPicked(key); setError(''); }}
      className={'tap rounded-full px-3 py-1 text-sm font-bold ring-1 ' + (picked === key ? 'bg-berry text-paper ring-berry' : 'bg-card ring-line hover:ring-berry')}>
      {label}
    </button>
  );
  const everyday = about === 'person' ? PERSON_REASONS : REASONS, said = seriousNote(picked, about === 'message');
  return (
    <form ref={form} onSubmit={go} className="mt-2 grid gap-2 rounded-2xl bg-card-2 p-3 text-ink ring-1 ring-line">
      <p className="text-sm font-bold">{about === 'person' ? 'What’s wrong with their name or picture?' : 'What’s wrong with it?'}</p>
      <div role="radiogroup" aria-label="Reason" className="grid gap-2">
        <span className="flex flex-wrap gap-1.5">{everyday.slice(0, -1).map((r) => chip(r.key, r.label))}{named && chip(NAMED, 'Their name or picture')}{chip('other', 'Something else')}</span>
        <span className="text-xs font-bold text-muted">Serious</span>
        <span className="flex flex-wrap gap-1.5">{SERIOUS.map((r) => chip(r.key, r.label))}</span>
      </div>
      {said && <p role="status" className="text-sm">{said}</p>}
      {picked === 'self_harm' && <p role="note" className="rounded-xl bg-card px-3 py-2 text-sm font-bold ring-1 ring-line">{HELP_LINE}</p>}
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Anything they should know (optional)" aria-label="Anything they should know"
        className="rounded-2xl bg-card px-3 py-2 text-sm ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-sky" />
      <div className="flex items-center gap-2">
        <button disabled={!picked || busy} className="rounded-full bg-berry px-4 py-1.5 text-sm font-bold text-paper disabled:opacity-50">Send report</button>
        <button type="button" onClick={onDone} className="rounded-full px-3 py-1.5 text-sm font-bold text-muted hover:text-ink">Cancel</button>
      </div>
      {error && <p role="status" className="text-sm text-berry">{error}</p>}
    </form>
  );
}
