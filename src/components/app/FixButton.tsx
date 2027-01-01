import Link from 'next/link';
import { Pencil } from 'lucide-react';
import { Tip } from '@/components/Tip';

/** The yellow pencil's look, wherever an entry is fixed: no word on it (Matt, 2026-12-24), "Fix" is its name and tip. */
export const FIX_LOOK = 'tap btn-primary grid size-8 shrink-0 place-items-center rounded-full';
export const FixPencil = () => <Pencil size={15} strokeWidth={2.5} aria-hidden="true" />;

/**
 * Fix this entry: the yellow pencil at the top of an entry's card or profile, where a Block keeps its "+" Add
 * (Matt, 2026-12-20). Entries are fixed in yellow, Blocks are added to in the split outline (`btn-add`), in every skin.
 * The card's useFixSheet catches the click and opens the fix over the app; the address is the Workshop's fallback, so it isn't fetched ahead.
 */
export function FixButton({ href, className = '', editable = false }: {
  href: string; className?: string;
  /** While a ghost is open, the way into editing carries the "you can edit this" outline (Build 17). */
  editable?: boolean;
}) {
  return (
    <Tip text="Fix. Other players check it before it goes in" className={`shrink-0 ${className}`}>
      <Link prefetch={false} data-capture-hide data-tool="fix" href={href} aria-label="Fix" className={FIX_LOOK + (editable ? ' editable' : '')}><FixPencil /></Link>
    </Tip>
  );
}
