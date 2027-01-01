import type { Page } from '@/data/pages';
import { TINT } from './tint';

/**
 * A Page on its way: its search, its row of Blocks and its first Block, where PageView puts them, so nothing moves as they arrive.
 * Without `page` only its place is known: no color, and no row of Blocks.
 */
export function PagePlace({ page }: { page?: Page }) {
  return (
    <div role="status" aria-label="Loading" data-page-place
      style={page && { '--tint': `var(--${page.tint})` } as React.CSSProperties}
      className={'-mx-4 -mt-4 px-4 pb-6 pt-1.5 sm:mx-0 sm:mt-0 sm:rounded-3xl sm:p-5 ' + (page ? `page-place ${TINT[page.tint].soft}` : '')}>
      <div className="shimmer mb-2.5 h-10 w-44 rounded-full max-sm:hidden" />
      <div className="shimmer h-10 rounded-full" />
      {page && page.blocks.length > 1 && <div className="h-9.5 sm:h-12" />}
      <div className="shimmer mt-1.5 h-dvh rounded-2xl sm:mt-3" />
    </div>
  );
}
