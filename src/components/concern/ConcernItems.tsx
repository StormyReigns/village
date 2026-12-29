'use client';

import { useRouter } from 'next/navigation';
import { EyeOff, ShieldQuestion, Undo2 } from 'lucide-react';
import { MenuItem } from '@/app/g/[game]/workshop/chat/Popover';
import { mayDecide, useVillager } from '@/components/useVillager';
import { addedBy, formHref, type ConcernThing } from '@/lib/concerns';
import { concernAbout, raisedOn, undo, useConcerns } from './store';

/** "Report a concern" in a press-and-hold or "…" menu, apart from Report by a line, and for staff the blur (docs/staff.md, "Concerns"). */
export function ConcernItems({ things, gameId, own = false, onPick, onLeave }: {
  things: ConcernThing[]; gameId: string | null;
  /** Your own message: nothing to raise about it. */
  own?: boolean;
  /** Closes the menu. */
  onPick: () => void;
  /** Closes a menu that's a step in the browser's history, for a page that takes over that step (useHistorySheet). */
  onLeave?: () => void;
}) {
  const router = useRouter();
  const me = useVillager(), { mine, out } = useConcerns();
  if (!things.length || me === undefined) return null;
  const had = things.length === 1 ? raisedOn(mine, things[0]) : undefined;
  // One already out of sight has nothing left to blur, and nobody decides about their own but the Admin.
  const blurs = mayDecide(me, gameId) ? things.filter((t) => t.ref && !out.has(t.ref) && (me?.isFounder || addedBy(t.ref) !== me?.id)) : [];
  if (own && !blurs.length) return null;
  const start = () => {
    // Signed out: straight to the full form, which is for them too.
    if (!me && things.length === 1 && onLeave) { onLeave(); router.replace(formHref(things[0])); return; }
    onPick();
    concernAbout(things, me?.id ?? null, 'raise', (t) => router.push(formHref(t)));
  };
  return (
    <>
      <hr className="my-0.5 border-line" />
      {!own && (had
        ? <MenuItem onClick={() => { onPick(); if (had.id) undo(had.id); }} icon={<Undo2 size={15} aria-hidden="true" />} note="You raised a concern">Undo it</MenuItem>
        : <MenuItem onClick={start} icon={<ShieldQuestion size={15} aria-hidden="true" />}>Report a concern</MenuItem>)}
      {blurs.length > 0 && <MenuItem onClick={() => { onPick(); concernAbout(blurs, me?.id ?? null, 'blur'); }} icon={<EyeOff size={15} aria-hidden="true" />}>Blur for everyone</MenuItem>}
    </>
  );
}
