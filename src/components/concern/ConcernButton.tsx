'use client';

import { useRouter } from 'next/navigation';
import { ShieldQuestion, Undo2 } from 'lucide-react';
import { useVillager } from '@/components/useVillager';
import { formHref, type ConcernThing } from '@/lib/concerns';
import { concernAbout, raisedOn, undo, useConcerns } from './store';

/** "Report a concern" where there's no menu to put it in: a villager's page, about their picture. */
export function ConcernButton({ thing }: { thing: ConcernThing }) {
  const me = useVillager(), router = useRouter(), had = raisedOn(useConcerns().mine, thing);
  if (me === undefined) return null;
  const look = 'tap inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-bold text-muted hover:text-ink';
  return had ? <button type="button" onClick={() => { if (had.id) undo(had.id); }} className={look}><Undo2 size={14} aria-hidden="true" /> You reported this · Undo</button>
    : <button type="button" onClick={() => concernAbout([thing], me?.id ?? null, 'raise', (t) => router.push(formHref(t)))} className={look}><ShieldQuestion size={14} aria-hidden="true" /> Report a concern</button>;
}
