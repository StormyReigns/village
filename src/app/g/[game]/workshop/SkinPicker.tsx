'use client';

import type { CSSProperties } from 'react';
// Fantasy's own stylesheet, which otherwise only the game app loads. GameSettings loads this file when it opens, so the
// Workshop itself doesn't wait for it.
import '@/app/skins/fantasy.css';
import type { Game } from '@/data/games';
import { PIXEL_MASKS, Piece } from '@/components/Piece';
import { SKINS, wordColor, type Skin } from '@/lib/skins';

/**
 * The skin a visitor sees until they pick their own (docs/skins.md, "The game's default"), chosen from small pictures of
 * each: a header, a card with a piece, and the main button, drawn by the skin itself. `color`: the game's own.
 */
export function SkinPicker({ value, color, onPick }: { value: Skin; color: Game['hue']; onPick: (id: Skin) => void }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-bold">Default skin <span className="font-normal text-muted">(what new visitors see; anyone can pick their own)</span></legend>
      <div role="radiogroup" aria-label="Default skin" className="grid grid-cols-[repeat(auto-fit,minmax(6.25rem,1fr))] gap-3">
        {SKINS.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={value === s.id} onClick={() => onPick(s.id)}
            className={'grid gap-1.5 rounded-2xl p-1.5 text-left ring-1 ' + (value === s.id ? 'bg-signal ring-signal' : 'bg-card ring-line hover:ring-ink')}>
            <Sample skin={s.id} color={color} />
            <span className="px-1 text-sm font-bold">{s.label}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The app in one skin, thumb-sized. Its header is marked away, so the page around it keeps its own colors. */
function Sample({ skin, color }: { skin: Skin; color: Game['hue'] }) {
  const tint = `var(--${color})`;
  return (
    <span aria-hidden="true" data-skin={skin === 'clean' ? undefined : skin} style={{ ...PIXEL_MASKS, '--tint': tint } as CSSProperties}
      className={'skin-sample relative block overflow-hidden rounded-xl text-ink ' + (skin === 'clean' ? 'bg-paper ring-1 ring-line' : '')}>
      <span data-away="" className="top-bar relative block h-4 bg-ink" />
      <span className="block p-2.5">
        <span className="app-block surface flex items-center gap-2 rounded-xl px-2 py-2.5">
          <Piece size={26} color={tint} />
          <span className="min-w-0 truncate font-display text-xs font-bold" style={{ color: wordColor(tint) }}>Ivy</span>
        </span>
        <span className="btn-primary mt-2.5 block h-3.5 w-10 rounded-full" />
      </span>
    </span>
  );
}
