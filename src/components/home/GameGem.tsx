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
// stone in the game's color: a faceted rim, a smooth face with Village's piece as a pale mark, the game's name set into
// the face in white, and real entries from its app that rise out of a glow, hold, and dissolve behind the name. Each
// next piece takes a random entry, place, size and tilt, and the three slots run on uneven clocks, so the pattern never
// settles into a loop. Under it, the full name and what the Start form asked: played on, kind, out, look. The whole tile
// opens the app. The motion is CSS (`gem` styles in globals.css); this only picks what shows next.

/** Each slot's whole cycle in seconds: uneven, so the three drift in and out of step and never repeat a pattern. */
const CYCLES = [9.4, 10.8, 12.2];
/** Pieces are this wide, in percent of the gem's face, at random in between. */
const SIZE = [32, 42];
/** And tilted up to this many degrees either way. */
const TILT = 18;
/** A piece's height over its width (the piece's outline). */
const ASPECT = 1610 / 1772;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-09-17" → "Sep 17, 2026", read straight from the date so it's the same on the server and every device. */
function dayOf(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? `${MONTHS[m - 1]} ${d}, ${y}` : iso;
}

/** One piece's turn: which entry, where (left/top in percent of the face), how wide and how tilted. */
interface Slot { peek: number; x: number; y: number; w: number; tilt: number }

/** The first turn is fixed, so the server's page and the first paint agree. */
const START: Omit<Slot, 'peek'>[] = [
  { x: 6, y: 7, w: 38, tilt: -9 }, { x: 56, y: 16, w: 34, tilt: 12 }, { x: 28, y: 58, w: 40, tilt: -4 },
];

/** A random one of 0..n-1 that isn't taken, else any. */
function pick(n: number, taken: number[]) {
  const free = Array.from({ length: n }, (_, i) => i).filter((i) => !taken.includes(i));
  const from = free.length ? free : Array.from({ length: n }, (_, i) => i);
  return from[Math.floor(Math.random() * from.length)];
}

const centerOf = (s: Omit<Slot, 'peek'>) => [s.x + s.w / 2, s.y + (s.w * ASPECT) / 2];

/** A random place, size and tilt that keeps clear of the other pieces (and of where this one just was), so pieces never
 *  touch and the same spot doesn't come back twice in a row. */
function place(avoid: Omit<Slot, 'peek'>[]): Omit<Slot, 'peek'> {
  let best: Omit<Slot, 'peek'> | null = null;
  let bestRoom = -Infinity;
  for (let i = 0; i < 30; i++) {
    const w = SIZE[0] + Math.random() * (SIZE[1] - SIZE[0]);
    const s = { w, x: Math.random() * (100 - w), y: Math.random() * (100 - w * ASPECT), tilt: Math.round((Math.random() * 2 - 1) * TILT) };
    const [cx, cy] = centerOf(s);
    // How far it stays from the nearest other piece, past touching.
    const room = Math.min(...avoid.map((o) => { const [ox, oy] = centerOf(o); return Math.hypot(cx - ox, cy - oy) - (w + o.w) / 2; }));
    if (room > 2) return s;
    if (room > bestRoom) { best = s; bestRoom = room; }
  }
  return best!;
}

export function GameGem({ game, peeks }: { game: Game; peeks: Peek[] }) {
  const [slots, setSlots] = useState<Slot[]>(() =>
    START.slice(0, Math.min(START.length, peeks.length)).map((s, k) => ({ ...s, peek: k })));
  const reroll = (k: number) => setSlots((cur) => cur.map((s, j) => j !== k ? s : {
    peek: pick(peeks.length, cur.map((o) => o.peek)),
    ...place(cur),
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
        <span className="gem block" style={{ '--gem': shadeHex(game.hue, game.shade) } as CSSProperties}>
          <span className="gem-face">
            <span className="gem-mark" aria-hidden="true"><Piece size="fill" color="#fff"><span /></Piece></span>
            {slots.map((s, k) => {
              const peek = peeks[s.peek];
              return (
                <span key={k} className="gem-ap" aria-hidden="true" onAnimationIteration={() => reroll(k)}
                  style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, animationDuration: `${CYCLES[k]}s`, animationDelay: `${(-(START.length - 1 - k) * 3.3).toFixed(1)}s` }}>
                  <span className="gem-dim" style={{ transform: `rotate(${s.tilt}deg)` }}>
                    {/* Its picture, else its group symbol, else its initials, as everywhere on the front page. */}
                    <Piece size={96} color={peek.color} image={peek.image} style={{ width: '100%', height: 'auto', aspectRatio: '1772 / 1610' }}>
                      {peek.image ? null : peek.symbol ? <BlockIcon name={peek.symbol} size={24} strokeWidth={2.4} /> : peek.initials}
                    </Piece>
                  </span>
                </span>
              );
            })}
            {/* The name, set into the stone: under the glass's facets, over the pieces, on a darker hollow. */}
            <h3 className="gem-title font-display"><span>{game.shortTitle}</span></h3>
            <span className="gem-caustic" aria-hidden="true" />
            <span className="gem-facet" aria-hidden="true" />
          </span>
          <span className="gem-glint" aria-hidden="true" />
          <span className="gem-shine" aria-hidden="true" />
          <svg className="gem-spark" viewBox="0 0 20 20" aria-hidden="true"><path fill="#fff" d="M10 0L11.6 8.4L20 10L11.6 11.6L10 20L8.4 11.6L0 10L8.4 8.4Z" /></svg>
        </span>
      </span>
      {full && <span className="text-sm font-bold leading-snug">{game.title}</span>}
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

/** A game that isn't here yet: any Builder can start it (docs/games.md). An empty gem in the split outline, "not built
 *  yet", with its name in the middle like the others. */
export function StartGem() {
  return (
    <Link href="/start" className="gem-tile flex h-full flex-col gap-4 text-ink">
      <span className="block pb-3">
        <span className="gem-ghost">
          <span aria-hidden="true" style={{ borderColor: '#ff2bd6', transform: 'translate(-4px, -2px)' }} />
          <span aria-hidden="true" style={{ borderColor: '#8b3dff', transform: 'translate(4px, 2px)' }} />
          <span className="flex flex-col items-center justify-center gap-2 p-[12%] text-center" style={{ borderColor: 'var(--ink)' }}>
            <Plus className="size-[18cqw]" strokeWidth={2} aria-hidden="true" />
            <h3 className="font-display text-[11cqw] leading-[1.05]">Your game next?</h3>
          </span>
        </span>
      </span>
      <span className="text-sm text-muted">Start it. Its Workshop opens right away, and it joins this page once players vote for it.</span>
      <span className="btn-primary self-start rounded-full px-4 py-2 text-sm font-bold">Start a game</span>
    </Link>
  );
}
