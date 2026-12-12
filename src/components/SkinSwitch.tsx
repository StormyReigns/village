'use client';

import { useSkin } from '@/components/useSkin';
import { SKINS } from '@/lib/skins';

/**
 * "Look: Clean · Pixel" (docs/skins.md): this device's skin for one game. The whole app changes at once, so
 * the switch itself is the preview, and the other choice is always one tap away.
 */
export function SkinSwitch({ gameId, className = '' }: { gameId: string; className?: string }) {
  const [skin, setSkin] = useSkin(gameId);
  return (
    <div role="group" aria-label="Look" className={'flex items-center gap-2 ' + className}>
      <span className="text-xs font-bold text-muted">Look</span>
      <div className="flex rounded-full bg-card-2 p-0.5 text-sm font-bold ring-1 ring-line">
        {SKINS.map((s) => (
          <button key={s.id} type="button" aria-pressed={skin === s.id} title={s.hint} onClick={() => setSkin(s.id)}
            className={'rounded-full px-3 py-1 ' + (skin === s.id ? 'bg-card text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink')}>
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
