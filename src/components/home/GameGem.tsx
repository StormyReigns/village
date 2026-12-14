'use client';

import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { Plus } from 'lucide-react';
import type { Game } from '@/data/games';
import type { Peek } from '@/lib/home';
import { shadeHex } from '@/lib/shades';
import { lookOf } from '@/lib/game-looks';
import { Piece } from '@/components/Piece';
import { BlockIcon } from '@/components/Icon';

// A game on the front page, as a gem (docs/home.md, "Pick your game"; Matt, 2026-12-13). A rounded square cut like a
// stone in the game's color: a faceted rim, a smooth face with Village's piece as a pale mark, and real entries from its
// app that rise out of a glow, hold, and dissolve, one random entry at a time in one of four corners (so pieces never
// touch and the mark shows through the middle). Under it, the name and what the Start form asked: played on, kind,
// out, look. The whole tile opens the app. The motion is CSS (`gem` styles in globals.css); this only picks what shows next.

/** Where a piece can appear: one per corner of the gem's face, as left/top in percent. */
const SPOTS = [[5, 6], [55, 9], [8, 55], [53, 57]] as const;
/** How many pieces are on their way in or out at once. */
const SLOTS = 3;
/** One piece's whole cycle in seconds, matching `gem-manifest` in globals.css. */
const CYCLE = 10;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-09-17" → "Sep 17, 2026", read straight from the date so it's the same on the server and every device. */
function dayOf(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? `${MONTHS[m - 1]} ${d}, ${y}` : iso;
}

interface Slot { peek: number; spot: number }

/** A random one of 0..n-1 that isn't taken, else any. */
function pick(n: number, taken: number[]) {
  const free = Array.from({ length: n }, (_, i) => i).filter((i) => !taken.includes(i));
  const from = free.length ? free : Array.from({ length: n }, (_, i) => i);
  return from[Math.floor(Math.random() * from.length)];
}

export function GameGem({ game, peeks }: { game: Game; peeks: Peek[] }) {
  // The first pieces in order, so the server's page and the first paint agree; after that each slot picks at random.
  const [slots, setSlots] = useState<Slot[]>(() =>
    Array.from({ length: Math.min(SLOTS, peeks.length) }, (_, k) => ({ peek: k, spot: k })));
  const reroll = (k: number) => setSlots((cur) => cur.map((s, j) => j !== k ? s : {
    peek: pick(peeks.length, cur.map((o) => o.peek)),
    spot: pick(SPOTS.length, cur.filter((_, i) => i !== k).map((o) => o.spot)),
  }));

  const facts: [string, string][] = [
    ['Played on', game.platform],
    ['Kind', game.genre],
    ['Out', dayOf(game.releaseDate)],
    ['Look', lookOf(game.shade).label],
  ];
  const full = game.title !== game.shortTitle;

  return (
    <Link href={`/g/${game.id}`} className="gem-tile flex h-full flex-col gap-4 text-ink">
      <span className="block pb-3">
        <span className="gem block" style={{ '--gem': shadeHex(game.hue, game.shade) } as CSSProperties} aria-hidden="true">
          <span className="gem-face">
            <span className="gem-mark"><Piece size="fill" color="#fff"><span /></Piece></span>
            {slots.map((s, k) => {
              const peek = peeks[s.peek];
              const [x, y] = SPOTS[s.spot];
              return (
                <span key={k} className="gem-ap" onAnimationIteration={() => reroll(k)}
                  style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(-(SLOTS - 1 - k) * CYCLE / SLOTS).toFixed(2)}s` }}>
                  <span className="gem-dim">
                    {/* Its picture, else its group symbol, else its initials, as everywhere on the front page. */}
                    <Piece size={96} color={peek.color} image={peek.image} style={{ width: '100%', height: 'auto', aspectRatio: '1772 / 1610' }}>
                      {peek.image ? null : peek.symbol ? <BlockIcon name={peek.symbol} size={24} strokeWidth={2.4} /> : peek.initials}
                    </Piece>
                  </span>
                </span>
              );
            })}
            <span className="gem-caustic" />
            <span className="gem-facet" />
          </span>
          <span className="gem-glint" />
          <span className="gem-shine" />
          <svg className="gem-spark" viewBox="0 0 20 20"><path fill="#fff" d="M10 0L11.6 8.4L20 10L11.6 11.6L10 20L8.4 11.6L0 10L8.4 8.4Z" /></svg>
        </span>
      </span>
      <span className="flex flex-col gap-1">
        <h3 className="font-display text-xl leading-tight sm:text-2xl">{game.shortTitle}</h3>
        {full && <span className="text-sm text-muted">{game.title}</span>}
      </span>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-[13px] leading-snug sm:gap-x-3 sm:text-sm">
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </Link>
  );
}

/** A game that isn't here yet: any Builder can start it (docs/games.md). An empty gem in the split outline, "not built yet". */
export function StartGem() {
  return (
    <Link href="/start" className="gem-tile flex h-full flex-col gap-4 text-ink">
      <span className="block pb-3">
        <span className="gem-ghost" aria-hidden="true">
          <span style={{ borderColor: '#ff2bd6', transform: 'translate(-4px, -2px)' }} />
          <span style={{ borderColor: '#8b3dff', transform: 'translate(4px, 2px)' }} />
          <span className="grid place-items-center" style={{ borderColor: 'var(--ink)' }}><Plus size={48} strokeWidth={2} /></span>
        </span>
      </span>
      <span className="flex flex-col gap-1">
        <h3 className="font-display text-xl leading-tight sm:text-2xl">Your game next?</h3>
        <span className="text-sm text-muted">Start it. Its Workshop opens right away, and it joins this page once players vote for it.</span>
      </span>
      <span className="btn-primary self-start rounded-full px-4 py-2 text-sm font-bold">Start a game</span>
    </Link>
  );
}
