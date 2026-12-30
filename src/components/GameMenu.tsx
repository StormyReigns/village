'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Search } from 'lucide-react';
import { useHomeSide } from '@/components/app/useHomeSide';
import { initials } from '@/components/app/entries';
import { useGames } from '@/components/GamesProvider';
import { NoGameYet } from '@/components/home/Asks';
import { RECENT_GAMES } from '@/components/home/RememberGame';
import { Piece } from '@/components/Piece';
import { useSkin } from '@/components/useSkin';
import { listed, type Game } from '@/data/games';
import { coverSrc } from '@/lib/cover';
import { findGames } from '@/lib/game-search';
import { shadeHex } from '@/lib/shades';
import { SKINS } from '@/lib/skins';

/** Games offered before anything is typed, this one included. */
const FIRST = 4;

/**
 * What opens under the game's name in the header (Build 61, docs/forums.md, "On every page"): the games you opened lately, this
 * one first ("App home"), and a search that finds games only, as the home's does. Picking one opens its home. In the game's
 * own screens (`look`) the Look is under them (docs/skins.md): this device's skin for the game, and on a phone the Home button's
 * side. The whole app changes at once, so the menu stays open while you try the looks.
 */
export default function GameMenu({ gameId, look, left, onClose }: { gameId: string; look: boolean; left: number; onClose: () => void }) {
  const games = useGames(), router = useRouter();
  const [q, setQ] = useState('');
  // This device's storage; the menu is only ever drawn after a tap.
  const [recent] = useState<string[]>(() => {
    try { const v: unknown = JSON.parse(localStorage.getItem(RECENT_GAMES) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
  });
  const box = useRef<HTMLDivElement>(null);
  // The keyboard's place moves into it, without opening a phone's keyboard.
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);

  const open = listed(games), here = games.find((g) => g.id === gameId);
  const lately = recent.filter((id) => id !== gameId).flatMap((id) => games.find((g) => g.id === id) ?? []);
  const others = open.filter((g) => g.id !== gameId && !lately.includes(g)).sort((a, b) => a.popularity - b.popularity);
  const typed = q.trim(), found = typed ? findGames(open, q) : [];
  const rows = typed ? found.slice(0, 8) : [...(here ? [here] : []), ...lately, ...others].slice(0, FIRST);
  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-label="Switch games" className="bar-pop pop w-72" style={{ '--from': `${left}px`, '--w': '18rem' } as CSSProperties}>
      <label className="mb-1 flex items-center gap-2 rounded-xl bg-card-2 px-3 focus-within:ring-2 focus-within:ring-sky">
        <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a game" aria-label="Find a game" autoComplete="off" enterKeyHint="go"
          onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) { onClose(); router.push(`/g/${found[0].id}`); } }}
          className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted sm:text-sm" />
      </label>
      {rows.length > 0 && <ul aria-label={typed ? 'Games found' : 'Recent games'}>{rows.map((g) => <GameRow key={g.id} game={g} here={g.id === gameId} onGo={onClose} />)}</ul>}
      {typed.length >= 2 && !found.length && <NoGameYet name={q} />}
      {look && !typed && <Look gameId={gameId} />}
    </div>
  );
}

function GameRow({ game, here, onGo }: { game: Game; here: boolean; onGo: () => void }) {
  return (
    <li>
      <Link href={`/g/${game.id}`} onClick={onGo} className="flex min-h-12 items-center gap-3 rounded-xl px-2 py-1 hover:bg-card-2">
        <Piece size={34} color={shadeHex(game.hue, game.shade)} image={game.cover && coverSrc(game.cover)}>{game.cover ? null : initials(game.shortTitle)}</Piece>
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold">{game.shortTitle}</span>
          {here && <span className="block text-xs text-muted">App home</span>}
        </span>
      </Link>
    </li>
  );
}

function Look({ gameId }: { gameId: string }) {
  const [skin, setSkin] = useSkin(gameId);
  const [side, setSide] = useHomeSide();
  return (
    <>
      <div role="group" aria-label="Look" className="mt-1 border-t border-line pt-1">
        <p className="px-2.5 pb-1 pt-1.5 text-xs font-bold text-muted">Look</p>
        {SKINS.map((s) => (
          <button key={s.id} type="button" aria-pressed={skin === s.id} onClick={() => setSkin(s.id)}
            className={'flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left ' + (skin === s.id ? 'bg-card-2' : 'hover:bg-card-2')}>
            <span className="grid size-5 shrink-0 place-items-center">{skin === s.id && <Check size={16} strokeWidth={2.6} aria-hidden="true" />}</span>
            <span className="min-w-0">
              <span className="block text-sm font-bold">{s.label}</span>
              <span className="block text-xs text-muted">{s.hint}</span>
            </span>
          </button>
        ))}
      </div>
      <div role="group" aria-label="Home button side" className="mt-1 border-t border-line pt-1 lg:hidden">
        <p className="px-2.5 pb-1 pt-1.5 text-xs font-bold text-muted">Home button</p>
        <div className="grid grid-cols-2 gap-1 px-1 pb-1">
          {(['left', 'right'] as const).map((s) => (
            <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)} data-home-side-pick={s}
              className={'flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-bold ' + (side === s ? 'bg-card-2' : 'hover:bg-card-2')}>
              {side === s && <Check size={15} strokeWidth={2.6} aria-hidden="true" />}{s === 'left' ? 'Left' : 'Right'}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
