'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Check, EyeOff, ImageIcon, ShieldQuestion, X } from 'lucide-react';
import { Overlay } from '@/components/Overlay';
import { useAccount } from '@/components/useVillager';
import { CONCERN_REASONS, formHref, type ConcernThing } from '@/lib/concerns';
import { optimizedPicture } from '@/components/Piece';
import { SUPABASE_URL } from '@/lib/supabase/config';
import { blurForAll, closeDesk, giveReason, lookAtMine, lookAtPictures, raise, undo, useConcerns } from './store';

const address = (ref: string) => (ref.startsWith('/') ? ref : `${SUPABASE_URL}/storage/v1/object/public/${ref}`);

/** Keeps the blur up to date on every page, and answers a quick concern (docs/staff.md, "Concerns"): one tap has already sent it,
 *  so the box only thanks, takes it back, or hears why. */
export function ConcernDesk() {
  const me = useAccount(), id = me === undefined ? undefined : me?.id ?? null;
  const { desk } = useConcerns();
  useEffect(() => {
    lookAtPictures();
    const back = () => { if (document.visibilityState === 'visible') lookAtPictures(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  useEffect(() => { if (id !== undefined) lookAtMine(id); }, [id]);
  const said = desk?.kind === 'said' ? desk.text : null;
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(closeDesk, 6000);
    return () => clearTimeout(t);
  }, [said]);
  if (!desk) return null;
  if (desk.kind === 'pick') return <Pick things={desk.things} act={desk.act} me={desk.me} />;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-(--z-toast) grid justify-items-center px-3 lg:bottom-6">
      <div role="status" data-concern-desk className="rise pointer-events-auto w-full max-w-md rounded-2xl bg-card p-4 text-ink shadow-soft ring-1 ring-line">
        {desk.kind === 'said' ? (
          <p className={'flex items-start gap-3 ' + (desk.bad ? 'font-bold text-berry' : '')}><span className="min-w-0 flex-1">{desk.text}</span><Close /></p>
        ) : <Raised thing={desk.thing} id={desk.id} reason={desk.reason} />}
      </div>
    </div>
  );
}

const Close = () => <button type="button" onClick={closeDesk} aria-label="Close" className="tap -mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><X size={17} aria-hidden="true" /></button>;

function Raised({ thing, id, reason }: { thing: ConcernThing; id: number | null; reason: string | null }) {
  const router = useRouter();
  return (
    <>
      <div className="flex items-start gap-2.5">
        <EyeOff size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
        <p className="min-w-0 flex-1 leading-snug"><b>Thanks. Staff will look at it.</b> {thing.ref && 'It’s blurred for you. '}
          <button type="button" disabled={!id} onClick={() => undo(id!)} className="tap font-bold underline underline-offset-2 disabled:opacity-50">Undo</button></p>
        <Close />
      </div>
      <p className="mt-2 text-sm text-muted">Want to say why? You don’t have to.</p>
      <div role="group" aria-label="Why" className="mt-1.5 flex flex-wrap gap-2">
        {CONCERN_REASONS.map((r) => (
          <button key={r.key} type="button" disabled={!id} aria-pressed={reason === r.key} onClick={() => giveReason(id!, r.key)}
            className={'inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-bold ring-1 pointer-coarse:min-h-11 ' + (reason === r.key ? 'bg-signal text-ink ring-signal' : 'bg-card ring-line hover:ring-ink')}>
            {reason === r.key && <Check size={14} strokeWidth={3} aria-hidden="true" />}{r.label}
          </button>
        ))}
      </div>
      {(reason === 'mine' || reason === 'copyright') && (
        <button type="button" onClick={() => { closeDesk(); router.push(formHref(thing)); }} className="tap mt-3 text-sm font-bold underline underline-offset-2">I own the rights: send the full form</button>
      )}
    </>
  );
}

/** Several pictures in one message or guide: which one. */
function Pick({ things, act, me }: { things: ConcernThing[]; act: 'raise' | 'blur'; me: string | null }) {
  const router = useRouter();
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeDesk(); } };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, []);
  const choose = (t: ConcernThing) => {
    closeDesk();
    if (act === 'blur') blurForAll(t); else if (me) raise(t); else router.push(formHref(t));
  };
  return (
    <Overlay onClose={closeDesk}>
      <div role="dialog" aria-modal="true" aria-label="Which one?" onClick={(e) => e.stopPropagation()} className="rise w-full max-w-md rounded-t-[2rem] bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink shadow-soft sm:rounded-[2rem]">
        <div className="flex items-start gap-3"><h2 className="flex-1 font-display text-xl">Which one?</h2><Close /></div>
        <ul className="thin-scroll mt-3 grid max-h-[55dvh] gap-2 overflow-y-auto p-0.5">
          {things.map((t, i) => (
            <li key={i}>
              <button type="button" autoFocus={i === 0} onClick={() => choose(t)} className="flex min-h-14 w-full items-center gap-3 rounded-xl p-2 text-left font-bold ring-1 ring-line hover:ring-ink">
                {t.ref && !t.covered
                  // eslint-disable-next-line @next/next/no-img-element -- a small copy of a picture from our own storage
                  ? <img src={optimizedPicture(address(t.ref), 128) ?? address(t.ref)} alt="" className="h-12 w-16 shrink-0 rounded-lg bg-card-2 object-cover" />
                  : <span className="grid h-12 w-16 shrink-0 place-items-center rounded-lg bg-card-2 text-muted">{t.ref ? <ImageIcon size={18} aria-hidden="true" /> : <ShieldQuestion size={18} aria-hidden="true" />}</span>}
                <span className="min-w-0 break-words">{t.label ?? `Picture ${i + 1}`}{t.covered && <span className="block text-sm font-normal text-muted">Spoiler</span>}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Overlay>
  );
}
