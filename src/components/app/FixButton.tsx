import Link from 'next/link';
import { Pencil } from 'lucide-react';
import { Tip } from '@/components/Tip';

/**
 * Fix this entry: the yellow pencil at the top of an entry's card or profile, where a Block keeps its "+" Add
 * (Matt, 2026-12-20). Entries are fixed in yellow, Blocks are added to in the split outline (`btn-add`), in every skin.
 * The card's useFixSheet catches the click and opens the fix over the app; the address is the Workshop's fallback.
 */
export function FixButton({ href, className = '', editable = false }: {
  href: string; className?: string;
  /** While a ghost is open, the way into editing carries the "you can edit this" outline (Build 17). */
  editable?: boolean;
}) {
  return (
    <Tip text="Say what's wrong and fix it here. Other players check it before it goes in" className={`shrink-0 ${className}`}>
      <Link data-capture-hide href={href} aria-label="Suggest a fix"
        className={'btn-primary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-bold' + (editable ? ' editable' : '')}>
        <Pencil size={14} strokeWidth={2.5} aria-hidden="true" /> Fix
      </Link>
    </Tip>
  );
}
