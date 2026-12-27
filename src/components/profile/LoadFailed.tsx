'use client';

import { useCallback, useState } from 'react';

/** For something read once per person: a key that changes with the person, or when they tap Try again. */
export function useTries(id: string | null | undefined) {
  const [tries, setTries] = useState(0);
  const again = useCallback(() => setTries((n) => n + 1), []);
  return { key: `${id ?? ''}:${tries}`, again };
}

/** Said in place of a part of a profile that couldn't be read, so it never looks like there's nothing there. */
export function LoadFailed({ what, again, className = '' }: { what: string; again: () => void; className?: string }) {
  return (
    <div role="status" data-load-failed className={'flex flex-wrap items-center gap-x-3 gap-y-2 text-sm ' + className}>
      <span>Couldn&apos;t load {what} just now.</span>
      <button type="button" onClick={again} className="tap btn-primary rounded-full px-3 py-1.5 font-bold">Try again</button>
    </div>
  );
}
