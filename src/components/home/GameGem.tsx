'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type AnimationEvent, type CSSProperties, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import type { Game } from '@/data/games';
import type { Peek } from '@/lib/home';
import { shadeHex } from '@/lib/shades';
import { gemLines, type GameLive } from '@/lib/home';
import { hexagon } from '@/lib/piece';
import { pieceImage } from '@/components/Piece';

// A game on the front page, as a gem (docs/home.md, "Pick your game"; Matt, 2026-12-13, step cut 2026-12-14; the
// logo's hexagon from Build 54). A step cut in the game's color: two stepped rings of facets around a flat table, each
// facet its own shade (lit from the top left), one sharp white highlight on the upper-left facets. Nothing is
// written on it (Build 79, Matt: "the text looks out of place"): the name leads the box under it. Inside the table, like a crystal ball, one of the app's real pictures at a time: a blurred
// ghost gathers, the picture clears and stays, then thins out upward as a random next one gathers. A game with no pictures shows a sparkle in its color. Under the stone, two
// soft shapes on the page: a dark contact shadow and a wider glow in the gem's color. The whole tile opens the app.
// Everything with an edge is SVG (2026-12-29): no clip-path and no picture of a gem anywhere, so it's as smooth as the logo.
// Motion is CSS (`gem` styles in globals.css), transform and opacity only: the blur is a still, pre-blurred copy that
// fades out as the sharp one fades in. Gems off screen are paused; with reduced motion one picture stands still.

/* ---- The cut, in a 100 x 100 box. ---- */

/** The outer edge, the step between the two rings of facets, and the table's edge: how far each is from the outside. */
const RINGS = [0, 6.5, 13];
const r1 = (n: number) => Math.round(n * 100) / 100;
/** Village's hexagon `d` in from the outside, clockwise from the top. */
const cut = (d: number) => hexagon(50, 50, 50 - (d * 2) / Math.sqrt(3));
const points = (p: [number, number][]) => p.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');

/** Light comes from the upper left: a facet facing it is lighter, one facing away darker. */
const LIGHT = [-0.55, -0.835];
/** Each side's outward direction, upper right first, clockwise. */
const SIDES = [-60, 0, 60, 120, 180, 240].map((a) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]);
/** A facet's shade of the gem color. The outer ring is steeper (more contrast); the inner one flatter and a little
 *  lighter, so the two steps read apart. */
function shadeOf(light: number, ring: number) {
  const s = ring === 0 ? light : light * 0.5 + 0.1;
  return s >= 0 ? `color-mix(in oklab, var(--gem), white ${Math.round(s * 54)}%)` : `color-mix(in oklab, var(--gem), black ${Math.round(-s * 60)}%)`;
}
/** The facets start a hair inside the outline, so only the outline meets the page: edges stacked on one line blend with
 *  the page one by one, and that hardens into steps (2026-12-29). */
const ringOf = (from: number, to: number, ring: number) => {
  const out = cut(from), inn = cut(to);
  return SIDES.map(([x, y], i) => ({
    points: points([out[i], out[(i + 1) % SIDES.length], inn[(i + 1) % SIDES.length], inn[i]]),
    fill: shadeOf(x * LIGHT[0] + y * LIGHT[1], ring),
  }));
};
const FACETS = [...ringOf(0.3, RINGS[1], 0), ...ringOf(RINGS[1], RINGS[2], 1)];
/** A small gem's: one ring, as two would be lines a pixel apart. */
const SMALL_FACETS = ringOf(0.3, RINGS[2], 0);
const STONE = points(cut(0));
const TABLE = points(cut(RINGS[2]));
/** Where two facets meet: a line from each corner in to the table, and the step between the rings. */
const SEAMS = cut(0.3).map(([x, y], i) => `M${r1(x)} ${r1(y)}L${cut(RINGS[2])[i].map(r1).join(' ')}`).join('') + `M${cut(RINGS[1]).map((p) => p.map(r1).join(' ')).join('L')}Z`;
const STAR = 'M10 0L11.6 8.4L20 10L11.6 11.6L10 20L8.4 11.6L0 10L8.4 8.4Z';

/** The table's square, which its light and its pictures are placed in, in the cut's units. */
const T = RINGS[2], TW = 100 - 2 * T;
/** The pictures' box: a plain rectangle inside the stone, its corners under the facets. Nothing is cut to the hexagon: the
 *  facets lie over the box, and their edge is the table's edge. */
const BOX = { x: cut(T)[4][0], y: 17.5, w: cut(T)[1][0] - cut(T)[4][0], h: 65 };
const pct = (n: number) => `${Math.round(n * 1000) / 1000}%`;
const BOX_STYLE: CSSProperties = { left: pct(BOX.x), top: pct(BOX.y), width: pct(BOX.w), height: pct(BOX.h) };
/** The table's square, inside that box. */
const SQUARE_STYLE: CSSProperties = {
  left: pct(((T - BOX.x) / BOX.w) * 100), top: pct(((T - BOX.y) / BOX.h) * 100), width: pct((TW / BOX.w) * 100), height: pct((TW / BOX.h) * 100),
};
/** The table's glow: lightest a little above the middle, the gem's own color halfway, darker at the edge. */
const GLOW = [0, 0.25, 0.5, 0.75, 1].map((t) => [t * 0.52, 'white', 38 * (1 - t)] as [number, string, number])
  .concat([0.25, 0.5, 0.75, 1].map((t) => [0.52 + t * 0.48, 'black', 42 * t] as [number, string, number]));

/** Under the pictures: the table, glowing a little inside. */
function Bed({ id }: { id: string }) {
  return (
    <svg className="gem-layer" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-glow`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={1} gradientTransform={`translate(${T + TW * 0.46} ${T + TW * 0.4}) scale(${TW * 0.7} ${TW * 0.62})`}>
          {GLOW.map(([at, tone, much]) => <stop key={at} offset={at} style={{ stopColor: `color-mix(in oklab, var(--gem), ${tone} ${much}%)` }} />)}
        </radialGradient>
      </defs>
      {/* A little bigger than the table, so no gap shows under the facets' edge. */}
      <polygon points={points(cut(RINGS[2] - 1))} fill={`url(#${id}-glow)`} />
    </svg>
  );
}

/** Over the pictures: the gem's color and the glass's light on the table, then the facets, where they meet, and the outline. */
function Cut({ id }: { id: string }) {
  const table = points(cut(RINGS[2] - 1));
  return (
    <svg className="gem-layer" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-deep`} gradientUnits="userSpaceOnUse" cx={50} cy={44} r={39}>
          <stop offset={0.58} style={{ stopColor: 'color-mix(in oklab, var(--gem), black 30%)' }} stopOpacity={0} /><stop offset={1} style={{ stopColor: 'color-mix(in oklab, var(--gem), black 30%)' }} stopOpacity={0.9} />
        </radialGradient>
        <linearGradient id={`${id}-sheen`} gradientUnits="userSpaceOnUse" x1={T} y1={T} x2={100 - T} y2={100 - T}>
          <stop offset={0} stopColor="#fff" stopOpacity={0.2} /><stop offset={0.34} stopColor="#fff" stopOpacity={0.06} /><stop offset={0.345} stopColor="#fff" stopOpacity={0} />
        </linearGradient>
      </defs>
      <polygon points={table} fill="var(--gem)" opacity={0.1} />
      {/* Deep in the stone: its color closes in around the picture. */}
      <polygon points={table} fill={`url(#${id}-deep)`} />
      <polygon points={table} fill={`url(#${id}-sheen)`} />
      <g id={`${id}-facets`}>
        {FACETS.map((f, i) => <polygon key={i} points={f.points} style={{ fill: f.fill }} />)}
        <path className="gem-seam" d={SEAMS} />
      </g>
      <polygon className="gem-seam gem-seam-table" points={TABLE} />
      {/* A dark edge, so the stone holds its shape on any page. Its soft half shows only on ordinary screens (globals.css). */}
      <polygon className="gem-edge gem-edge-soft" points={STONE} />
      <polygon className="gem-edge" points={STONE} />
    </svg>
  );
}

/** On the home's dark stage: the stone's lower third, mirrored in the floor and fading out (Matt, 2026-12-30: depth without the
 *  shadow). The facets are the stone's own, drawn again by `<use>`; what drifts inside isn't mirrored, so it never moves by itself. */
const Reflection = ({ of, children }: { of: string; children?: ReactNode }) => (
  <svg className="gem-reflection" viewBox="0 66 100 34" aria-hidden="true">{children && <polygon points={TABLE} style={{ fill: 'color-mix(in oklab, var(--gem), black 24%)' }} />}<use href={`#${of}`} />{children}</svg>
);

/** Over it all: the table's edge catching light, the one sharp highlight on the upper-left facet, and the light that
 *  crosses the stone on hover. */
function Glass({ id }: { id: string }) {
  return (
    <svg className="gem-layer" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-shine`}>
          <stop offset={0} stopColor="#fff" stopOpacity={0} /><stop offset={0.5} stopColor="#fff" stopOpacity={0.42} /><stop offset={1} stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <clipPath id={`${id}-stone`}><polygon points={points(cut(0.3))} /></clipPath>
      </defs>
      <polygon className="gem-seam gem-seam-glass" points={TABLE} />
      <path d="M9.5 24.7Q20 17.2 34 10.6Q23 19.4 9.5 24.7Z" fill="#fff" />
      <path d="M37.5 8.6Q43 5 49 2.3Q44 6.7 37.5 8.6Z" fill="#fff" opacity={0.55} />
      <path d="M8.2 28.5Q7.4 36 8.2 44Q9.3 36 8.2 28.5Z" fill="#fff" opacity={0.4} />
      <g clipPath={`url(#${id}-stone)`}><rect className="gem-shine" x={-45} y={-25} width={34} height={150} fill={`url(#${id}-shine)`} /></g>
    </svg>
  );
}

/* ---- The pictures inside. ---- */

/** Seconds for one picture's whole life. Two take turns, half a life apart: as one thins out the next gathers in its place. */
const LIFE = 9;

/** The next picture: a random one of 0..n-1 that isn't showing, else any. */
function pick(n: number, taken: number[]) {
  const free = Array.from({ length: n }, (_, i) => i).filter((i) => !taken.includes(i));
  const from = free.length ? free : Array.from({ length: n }, (_, i) => i);
  return from[Math.floor(Math.random() * from.length)];
}

/** A steady number from the game's id, so each gem runs a little out of step with the others (and the server agrees). */
const phaseOf = (id: string) => ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 25) / 10;

/** A picture in the glass, as big as the table allows (2026-12-30, Matt: "hard to make out"; two at a time and half as wide before): a
 *  blurred ghost gathers, the picture clears and stays a few seconds, then thins out upward. Its edges are feathered into the stone. */
function Vision({ peek, delay, onTurn }: { peek: Peek; delay: number; onTurn: () => void }) {
  const style = { '--gem-life': `${LIFE}s`, '--gem-delay': `${delay.toFixed(2)}s` } as CSSProperties;
  // Only the slot's own clock turns it over (its two copies' clocks bubble up too).
  const turn = (e: AnimationEvent) => { if (e.target === e.currentTarget) onTurn(); };
  // eslint-disable-next-line @next/next/no-img-element -- community pictures, sized small
  const picture = <img {...pieceImage(peek.image!, 96)} alt="" decoding="async" draggable={false} />;
  return (
    <span className="gem-ap" aria-hidden="true" style={style} onAnimationIteration={turn}>
      <span className="gem-soft">{picture}</span>
      <span className="gem-sharp">{picture}</span>
    </span>
  );
}
/** `small` (Build 37): the new home's tile, its box the name and one short line. `back`: the game this device opened last. */
export function GameGem({ game, peeks, live, small = false, back = false }: { game: Game; peeks: Peek[]; live: GameLive; small?: boolean; back?: boolean }) {
  // Which picture each of the two turns shows. The first ones are fixed, so the server's page and the first paint agree.
  const [turns, setTurns] = useState([0, 1 % Math.max(1, peeks.length)]);
  const reroll = (k: number) => setTurns((cur) => cur.map((p, j) => (j === k ? pick(peeks.length, cur) : p)));

  // Gems off screen hold still: nothing animates that nobody can see.
  const stone = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    const el = stone.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((now) => setSeen(now.at(-1)!.isIntersecting), { rootMargin: '80px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const [what, now] = gemLines(game, live);
  const phase = phaseOf(game.id);
  const id = useId();

  return (
    <Link href={`/g/${game.id}`} aria-label={`${back ? 'Continue ' : ''}${game.title}: ${what}. ${now}`} className="gem-tile flex h-full flex-col text-ink" style={{ '--gem': shadeHex(game.hue, game.shade) } as CSSProperties}>
      <span className={`gem block${seen ? '' : ' gem-still'}`}>
        {/* On the page under the stone: a dark contact shadow and a wider glow in its color, like light through glass. */}
        <span className="gem-glow" aria-hidden="true" />
        <span className="gem-contact" aria-hidden="true" />
        {small && <Reflection of={`${id}-facets`}>
          {/* The stone's lower facets are its darkest, lost on a dark floor: some of its light goes over them. */}
          <polygon points={STONE} opacity={0.5} style={{ fill: 'color-mix(in oklab, var(--gem), white 18%)' }} />
        </Reflection>}
        <span ref={stone} className="gem-stone">
          <Bed id={id} />
          <span className="gem-table" style={BOX_STYLE}>
            <span className="gem-square" style={SQUARE_STYLE}>
            {peeks.length ? turns.map((p, k) => (
              <Vision key={k} peek={peeks[p]} delay={-(phase + 1.2 + k * LIFE / 2)} onTurn={() => reroll(k)} />
            )) : (
              <svg className="gem-sparkle" viewBox="0 0 100 100" aria-hidden="true">
                {/* Where the pictures would be: one large, two smaller beside it. */}
                <g transform="translate(32 32) scale(1.8)"><path d={STAR} /></g>
                <g transform="translate(66 22) scale(0.7)"><path d={STAR} /></g>
                <g transform="translate(20 62) scale(0.6)"><path d={STAR} /></g>
              </svg>
            )}
            </span>
          </span>
          <Cut id={id} />
          <Glass id={id} />
          <svg className="gem-spark" viewBox="0 0 20 20" aria-hidden="true"><path fill="#fff" d={STAR} /></svg>
        </span>
      </span>
      {/* Its stand (Matt, 2026-12-15), slim since Build 20 (2026-12-20): a strip edged in the gem's color that the
          stone rests on, so they read as one thing. The name (Build 79), then what's live in it now: its entries and the
          updates waiting for players to check. The old home has room for what it's played on and its kind too. */}
      <span className="gem-label gem-strip">
        <h3 className="gem-name font-display">{game.shortTitle}</h3>
        {!small && <span aria-hidden="true">{what}</span>}
        {small && back ? <span data-continue aria-hidden="true" className="btn-primary self-start rounded-full px-2 text-xs font-bold leading-4">Continue</span>
          : <span data-gem-live aria-hidden="true" className={'text-muted' + (small ? ' truncate' : '')}>{small ? now.split(' · ')[0] : now}</span>}
      </span>
    </Link>
  );
}

/** A game that isn't here yet: any Builder can start it (docs/games.md). An empty stone in the split outline,
 *  "not built yet", on a stand in the same split outline with its name, like the others. */
export function StartGem({ small = false }: { small?: boolean }) {
  const id = useId();
  return (
    <Link href="/start" className="gem-tile flex h-full flex-col text-ink">
      <span className="gem block">
        {small && <Reflection of={`${id}-ghost`} />}
        <span className="gem-ghost">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            {/* Filled, so the stand's edge doesn't show through the empty stone. */}
            <polygon points={STONE} fill="var(--ghost-fill, var(--card))" />
            <g id={`${id}-ghost`} fill="none" strokeWidth={2} strokeLinejoin="round">
              {/* Each color reaches in under the ink line: a sliver of page between the two broke into dots (2026-12-29). */}
              {[1, 2].map((far) => <polygon key={far} points={STONE} stroke="#8b3dff" transform={`translate(${-far} ${far / 2})`} vectorEffect="non-scaling-stroke" />)}
              {[1, 2].map((far) => <polygon key={far} points={STONE} stroke="#ff2bd6" transform={`translate(${far} ${-far / 2})`} vectorEffect="non-scaling-stroke" />)}
              <polygon points={STONE} stroke="var(--ghost-ink, var(--ink))" vectorEffect="non-scaling-stroke" />
            </g>
          </svg>
          <span className="absolute inset-0 grid place-items-center"><Plus className="size-[32cqw]" strokeWidth={2} aria-hidden="true" /></span>
        </span>
      </span>
      <span className="gem-label gem-label-new gem-strip">
        <h3 className="gem-name font-display">Your game next?</h3>
        {small ? <span className="truncate text-muted">Start it</span> : (
          <>
            <span className="text-muted">Its Workshop opens right away.</span>
            <span className="btn-primary self-start rounded-full px-3 py-1 text-[13px] font-bold">Start a game</span>
          </>
        )}
      </span>
    </Link>
  );
}

/** A game in the row that stays on a phone (Build 79, HomeTiles.tsx): a small stone, one picture standing still, its name under it.
 *  `back`: the game this device opened last, its name in yellow. `line`: what's under the name in a wide screen's column (Build 92). */
export function PinnedGem({ game, peek, back = false, line }: { game: Game; peek?: Peek; back?: boolean; line?: string }) {
  return (
    <Link href={`/g/${game.id}`} aria-label={`${back ? 'Continue ' : ''}${game.title}`} data-last={back ? '' : undefined} className="gem-pin" style={{ '--gem': shadeHex(game.hue, game.shade) } as CSSProperties}>
      <span className="gem-pin-stone">
        <svg className="gem-layer" viewBox="0 0 100 100" aria-hidden="true"><polygon points={points(cut(RINGS[2] - 1))} style={{ fill: 'color-mix(in oklab, var(--gem), white 22%)' }} />{!peek && <g transform="translate(28 28) scale(2.2)"><path fill="#fff" d={STAR} /></g>}</svg>
        {/* The big gem's first picture at the same size, so there's nothing more to fetch. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- community pictures, sized small */}
        {peek && <span className="gem-table" style={BOX_STYLE}><img {...pieceImage(peek.image!, 96)} alt="" loading="lazy" decoding="async" draggable={false} className="size-full object-cover" /></span>}
        <svg className="gem-layer" viewBox="0 0 100 100" aria-hidden="true">
          {SMALL_FACETS.map((f, i) => <polygon key={i} points={f.points} style={{ fill: f.fill }} />)}
          <polygon className="gem-seam" points={TABLE} />
          <polygon className="gem-edge" points={STONE} />
        </svg>
      </span>
      <span className="gem-pin-name">{game.shortTitle}{line && <small>{line}</small>}</span>
    </Link>
  );
}

/** "Your game next?" in that row, or that column. */
export function PinnedStart({ line }: { line?: string }) {
  return (
    <Link href="/start" className="gem-pin">
      <span className="gem-pin-stone">
        <svg className="gem-layer" viewBox="0 0 100 100" fill="none" strokeWidth={1.5} strokeLinejoin="round" aria-hidden="true">
          <polygon points={STONE} stroke="#8b3dff" transform="translate(-2.2 1.1)" vectorEffect="non-scaling-stroke" />
          <polygon points={STONE} stroke="#ff2bd6" transform="translate(2.2 -1.1)" vectorEffect="non-scaling-stroke" />
          <polygon points={STONE} style={{ fill: 'var(--ghost-fill, var(--card))', stroke: 'var(--ghost-ink, var(--ink))' }} vectorEffect="non-scaling-stroke" />
        </svg>
        <Plus size={19} strokeWidth={2.4} className="relative" aria-hidden="true" />
      </span>
      <span className="gem-pin-name">{line ? <>Your game next?<small>{line}</small></> : 'Your game?'}</span>
    </Link>
  );
}
