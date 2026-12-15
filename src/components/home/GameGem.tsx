'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type AnimationEvent, type CSSProperties } from 'react';
import { Plus } from 'lucide-react';
import type { Game } from '@/data/games';
import type { Peek } from '@/lib/home';
import { shadeHex } from '@/lib/shades';
import { lookOf } from '@/lib/game-looks';
import { Piece } from '@/components/Piece';

// A game on the front page, as a gem (docs/home.md, "Pick your game"; Matt, 2026-12-13, emerald cut 2026-12-14). An
// emerald cut in the game's color: a square with clipped corners, two stepped rings of facets around a flat table, each
// facet its own shade (lit from the top left), one sharp white highlight on the upper-left facets, and the game's name
// set into the middle. Inside the table, like a crystal ball, the app's real pictures drift up like wisps: a blurred
// ghost gathers, the picture clears for a moment, then thins out upward, two at a time, overlapping. Each next one is a random picture at
// a random place, above or below the name. A game with no pictures shows a sparkle in its color. Under the stone, two
// soft shapes on the page: a dark contact shadow and a wider glow in the gem's color. Under it, the full name and what
// the Start form asked: played on, kind, out, look. The whole tile opens the app.
// Motion is CSS (`gem` styles in globals.css), transform and opacity only: the blur is a still, pre-blurred copy that
// fades out as the sharp one fades in. Gems off screen are paused; with reduced motion one picture stands still.

/* ---- The cut, in a 100 x 100 box. ---- */

/** How far each corner is clipped, in percent of the stone. */
const CUT = 17;
/** The outer edge, the step between the two rings of facets, and the table's edge: how far each is from the outside. */
const RINGS = [0, 6.5, 13];
const r1 = (n: number) => Math.round(n * 100) / 100;
/** The octagon `d` in from the outside, clockwise from the top edge's left end. */
function octagon(d: number): [number, number][] {
  const a = CUT + d * (Math.SQRT2 - 1), b = 100 - a, e = 100 - d;
  return [[a, d], [b, d], [e, a], [e, b], [b, e], [a, e], [d, b], [d, a]];
}
const points = (p: [number, number][]) => p.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');

/** Light comes from the upper left: a facet facing it is lighter, one facing away darker. */
const LIGHT = [-0.55, -0.835];
/** Each of the eight sides' outward direction, top first, clockwise. */
const SIDES = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([x, y]) => [x / Math.hypot(x, y), y / Math.hypot(x, y)]);
/** A facet's shade of the gem color. The outer ring is steeper (more contrast); the inner one flatter and a little
 *  lighter, so the two steps read apart. */
function shadeOf(light: number, ring: number) {
  const s = ring === 0 ? light : light * 0.5 + 0.1;
  return s >= 0 ? `color-mix(in oklab, var(--gem), white ${Math.round(s * 54)}%)` : `color-mix(in oklab, var(--gem), black ${Math.round(-s * 60)}%)`;
}
const FACETS = [0, 1].flatMap((ring) => {
  const out = octagon(RINGS[ring]), inn = octagon(RINGS[ring + 1]);
  return SIDES.map(([x, y], i) => ({
    points: points([out[i], out[(i + 1) % 8], inn[(i + 1) % 8], inn[i]]),
    fill: shadeOf(x * LIGHT[0] + y * LIGHT[1], ring),
  }));
});
const STONE = points(octagon(0));
const TABLE = points(octagon(RINGS[2]));
/** The table's outline as a clip-path, in percent of the table's own box. */
const T = RINGS[2], TW = 100 - 2 * T;
const TABLE_CLIP = `polygon(${octagon(T).map(([x, y]) => `${r1(((x - T) / TW) * 100)}% ${r1(((y - T) / TW) * 100)}%`).join(', ')})`;
const STONE_CLIP = `polygon(${octagon(0).map(([x, y]) => `${r1(x)}% ${r1(y)}%`).join(', ')})`;
const STAR = 'M10 0L11.6 8.4L20 10L11.6 11.6L10 20L8.4 11.6L0 10L8.4 8.4Z';

/** The stone's facets, drawn once and crisp at any size. */
function Cut() {
  return (
    <svg className="gem-cut" viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={TABLE} fill="var(--gem)" />
      {FACETS.map((f, i) => <polygon key={i} points={f.points} style={{ fill: f.fill }} />)}
      {/* Hairlines where facets meet, and a dark edge so the stone holds its shape on any page. */}
      <g fill="none">
        {FACETS.map((f, i) => <polygon key={i} points={f.points} stroke="rgb(255 255 255 / 0.2)" strokeWidth={0.7} vectorEffect="non-scaling-stroke" />)}
        <polygon points={STONE} stroke="color-mix(in oklab, var(--gem), black 50%)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}

/** Over the pictures: the table's edge catching light, and the one sharp highlight on the upper-left facets. */
function Glass() {
  return (
    <svg className="gem-glass" viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={TABLE} fill="none" stroke="rgb(255 255 255 / 0.32)" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
      <path d="M1.7 18.9Q9 9 18.9 1.7Q10.6 11 1.7 18.9Z" fill="#fff" />
      <path d="M21.5 2.3Q30 1.6 39 2.4Q30 3.5 21.5 2.3Z" fill="#fff" opacity={0.55} />
      <path d="M2.3 21.5Q1.6 28 2.4 35Q3.4 28 2.3 21.5Z" fill="#fff" opacity={0.4} />
    </svg>
  );
}

/* ---- The pictures inside. ---- */

/** Seconds for one picture's whole life, from a wisp to a wisp. Two run half a life apart, so they overlap softly. */
const LIFE = 7;
/** Pictures are this wide, in percent of the table, at random in between. */
const SIZE = [42, 50];
/** And tilted up to this many degrees either way. */
const TILT = 9;
/** A piece's height over its width (the piece's outline). */
const ASPECT = 1610 / 1772;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-09-17" → "Sep 17, 2026", read straight from the date so it's the same on the server and every device. */
function dayOf(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? `${MONTHS[m - 1]} ${d}, ${y}` : iso;
}

/** One picture's turn: which, where its middle comes to rest (percent of the table), how wide and how tilted. */
interface Slot { peek: number; x: number; y: number; w: number; tilt: number }

/** The first turns are fixed, so the server's page and the first paint agree: one above the name, one below. */
const START: Omit<Slot, 'peek'>[] = [{ x: 38, y: 29, w: 46, tilt: -6 }, { x: 62, y: 71, w: 44, tilt: 7 }];

/** A random one of 0..n-1 that isn't taken, else any. */
function pick(n: number, taken: number[]) {
  const free = Array.from({ length: n }, (_, i) => i).filter((i) => !taken.includes(i));
  const from = free.length ? free : Array.from({ length: n }, (_, i) => i);
  return from[Math.floor(Math.random() * from.length)];
}

/** A random spot on the other side of the name from `other`, so the two never sit on each other. */
function place(other: Omit<Slot, 'peek'> | undefined): Omit<Slot, 'peek'> {
  const above = other ? other.y > 50 : Math.random() < 0.5;
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  return {
    w: rand(SIZE[0], SIZE[1]), x: rand(32, 68), y: above ? rand(25, 33) : rand(67, 75),
    tilt: Math.round(rand(-TILT, TILT)),
  };
}

/** A steady number from the game's id, so each gem runs a little out of step with the others (and the server agrees). */
const phaseOf = (id: string) => ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 25) / 10;

/** A picture drifting up through the table like a wisp of smoke (Matt, 2026-12-15: wispy and fading, not blooming): a
 *  blurred ghost gathers from below, the picture clears for a moment, then thins out upward, its ghost rising ahead of
 *  it. Its edges are feathered, so it never shows a hard outline. */
function Rising({ peek, slot, delay, onTurn }: { peek: Peek; slot: Slot; delay: number; onTurn: () => void }) {
  const left = slot.x - slot.w / 2, top = slot.y - slot.w * ASPECT / 2;
  const style = {
    left: `${r1(left)}%`, top: `${r1(top)}%`, width: `${r1(slot.w)}%`,
    '--gem-life': `${LIFE}s`, '--gem-delay': `${delay.toFixed(2)}s`,
  } as CSSProperties;
  // Only the slot's own clock turns it over (its two copies' clocks bubble up too).
  const turn = (e: AnimationEvent) => { if (e.target === e.currentTarget) onTurn(); };
  const piece = <Piece size={96} color="var(--gem)" image={peek.image} style={{ width: '100%', height: 'auto', aspectRatio: '1772 / 1610' }} />;
  return (
    <span className="gem-ap" aria-hidden="true" style={style} onAnimationIteration={turn}>
      <span className="gem-tilt" style={{ transform: `rotate(${slot.tilt}deg)` }}>
        <span className="gem-soft">{piece}</span>
        <span className="gem-sharp">{piece}</span>
      </span>
    </span>
  );
}
export function GameGem({ game, peeks }: { game: Game; peeks: Peek[] }) {
  const [slots, setSlots] = useState<Slot[]>(() => START.map((s, k) => ({ ...s, peek: k % Math.max(1, peeks.length) })));
  const reroll = (k: number) => setSlots((cur) => cur.map((s, j) => j !== k ? s : {
    peek: pick(peeks.length, cur.map((o) => o.peek)),
    ...place(cur[1 - k]),
  }));

  // Gems off screen hold still: nothing animates that nobody can see.
  const stone = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    const el = stone.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: '80px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const facts: [string, string][] = [
    ['Played on', game.platform],
    ['Kind', game.genre],
    ['Out', dayOf(game.releaseDate)],
    ['Look', lookOf(game.shade).label],
  ];
  const full = game.title !== game.shortTitle;
  const phase = phaseOf(game.id);

  return (
    <Link href={`/g/${game.id}`} className="gem-tile flex h-full flex-col text-ink" style={{ '--gem': shadeHex(game.hue, game.shade) } as CSSProperties}>
      <span className={`gem block${seen ? '' : ' gem-still'}`}>
        {/* On the page under the stone: a dark contact shadow and a wider glow in its color, like light through glass. */}
        <span className="gem-glow" aria-hidden="true" />
        <span className="gem-contact" aria-hidden="true" />
        <span ref={stone} className="gem-stone">
          <Cut />
          {/* The table: clipped by its own outline (clip-path, on a box that never moves), so nothing inside can
              show a square corner past it, in iPhone Safari too. */}
          <span className="gem-table" style={{ left: `${T}%`, top: `${T}%`, width: `${TW}%`, height: `${TW}%`, clipPath: TABLE_CLIP }}>
            {peeks.length ? slots.map((s, k) => (
              <Rising key={k} peek={peeks[s.peek]} slot={s} delay={-(phase + 2.6 + k * LIFE / 2)} onTurn={() => reroll(k)} />
            )) : (
              <svg className="gem-sparkle" viewBox="0 0 100 100" aria-hidden="true">
                {/* Clear of the name: one up and to the left, two smaller toward the other corners. */}
                <g transform="translate(14 10) scale(1.2)"><path d={STAR} /></g>
                <g transform="translate(70 66) scale(0.8)"><path d={STAR} /></g>
                <g transform="translate(74 14) scale(0.5)"><path d={STAR} /></g>
              </svg>
            )}
            <span className="gem-tint" aria-hidden="true" />
          </span>
          {/* The name, set into the stone: over the pictures, on a darker hollow so it reads over any of them. */}
          <h3 className="gem-title font-display"><span>{game.shortTitle}</span></h3>
          <Glass />
          <span className="gem-clip" style={{ clipPath: STONE_CLIP }} aria-hidden="true"><span className="gem-shine" /></span>
          <svg className="gem-spark" viewBox="0 0 20 20" aria-hidden="true"><path fill="#fff" d={STAR} /></svg>
        </span>
      </span>
      {/* Its stand (Matt, 2026-12-15): the details on a white label edged in the gem's color, the stone resting on
          its top edge, so they read as one thing without boxing the stone in. On a phone each fact's name sits
          above it, so values don't break up in the narrow column. */}
      <span className="gem-label">
        {full && <span className="text-[15px] font-bold leading-snug">{game.title}</span>}
        <dl className="grid grid-cols-1 gap-y-0.5 text-[13px] leading-snug sm:grid-cols-[auto_1fr] sm:gap-x-3 sm:gap-y-1 sm:text-sm">
          {facts.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-xs text-muted sm:text-sm">{k}</dt>
              <dd className="mb-1.5 font-medium last:mb-0 sm:mb-0">{v}</dd>
            </div>
          ))}
        </dl>
      </span>
    </Link>
  );
}

/** A game that isn't here yet: any Builder can start it (docs/games.md). An empty emerald cut in the split outline,
 *  "not built yet", with its name in the middle like the others, on a stand in the same split outline. */
export function StartGem() {
  return (
    <Link href="/start" className="gem-tile flex h-full flex-col text-ink">
      <span className="gem block">
        <span className="gem-ghost">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            {/* Filled, so the stand's edge doesn't show through the empty stone. */}
            <polygon points={STONE} fill="var(--card)" />
            <g fill="none" strokeWidth={2} strokeLinejoin="round">
              <polygon points={STONE} stroke="#8b3dff" transform="translate(-2 1)" vectorEffect="non-scaling-stroke" />
              <polygon points={STONE} stroke="#ff2bd6" transform="translate(2 -1)" vectorEffect="non-scaling-stroke" />
              <polygon points={STONE} stroke="var(--ink)" vectorEffect="non-scaling-stroke" />
            </g>
          </svg>
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-[14%] text-center">
            <Plus className="size-[18cqw]" strokeWidth={2} aria-hidden="true" />
            <h3 className="font-display text-[11cqw] leading-[1.05]">Your game next?</h3>
          </span>
        </span>
      </span>
      <span className="gem-label gem-label-new">
        <span className="text-sm text-muted">Start it. Its Workshop opens right away, and it joins this page once players vote for it.</span>
        <span className="btn-primary self-start rounded-full px-4 py-2 text-sm font-bold">Start a game</span>
      </span>
    </Link>
  );
}
