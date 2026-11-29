'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useVillager } from '@/components/useVillager';

/**
 * The way between the app and the Workshop keeps your place: from a Page in the app, the
 * Workshop opens on that Page; from a Page in the Workshop, the app opens on it.
 */
export function WorkshopLink({ gameId, className, children }: { gameId: string; className?: string; children: React.ReactNode }) {
  const page = useParams<{ page?: string }>().page;
  return <Link href={`/g/${gameId}/workshop${page ? `?page=${encodeURIComponent(page)}` : ''}`} className={className}>{children}</Link>;
}

/**
 * The game app's Workshop button in the ink bar. Yellow (act on this) only for someone signed in, who can build;
 * a visitor gets a quiet outline, so the bright button on a player's screen isn't a builder's tool (newcomer
 * review, 2026-11-28). It always says "Workshop": the hammer alone meant nothing to new players.
 */
export function WorkshopButton({ gameId, children }: { gameId: string; children: React.ReactNode }) {
  const me = useVillager();
  const base = 'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 py-2 text-sm font-bold sm:px-4 ';
  return (
    <WorkshopLink gameId={gameId} className={base + (me ? 'btn-primary' : 'text-white ring-1 ring-white/35 hover:bg-white/10')}>
      {children}
    </WorkshopLink>
  );
}

/** The Workshop's "Open the app": the Page picked in the Workshop (?page=), else the app's front. */
export function OpenAppLink({ gameId, pageIds, className, label, children }: {
  gameId: string; pageIds: string[]; className?: string; label?: string; children: React.ReactNode;
}) {
  const page = useSearchParams().get('page');
  const href = page && pageIds.includes(page) ? `/g/${gameId}/${page}` : `/g/${gameId}`;
  return <Link href={href} aria-label={label} className={className}>{children}</Link>;
}
