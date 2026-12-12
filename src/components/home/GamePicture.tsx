import Image from 'next/image';
import type { Game } from '@/data/games';
import { coverSrc } from '@/lib/cover';
import { shadeHex } from '@/lib/shades';
import { Piece } from '@/components/Piece';

/**
 * A game as the front page and its search show it (docs/home.md): its own picture (cover or key art) when it has
 * one, else a tile in its theme color with its full name, never initials, so a game always looks like itself.
 * `name` makes the full name the card's heading, over the picture too (the game cards); the search results show the
 * name beside it instead, so there it's only the picture.
 */
export function GamePicture({ game, size = 'md', name = false, className = '' }: {
  game: Pick<Game, 'title' | 'hue' | 'shade' | 'cover'>; size?: 'sm' | 'md'; name?: boolean; className?: string;
}) {
  const sm = size === 'sm';
  const text = sm ? 'p-2 text-[13px] leading-[1.15]' : 'p-4 text-2xl leading-tight sm:p-5';
  return (
    <div className={'relative isolate overflow-hidden ' + className} style={{ background: shadeHex(game.hue, game.shade) }}>
      {game.cover ? (
        <>
          <Image src={coverSrc(game.cover)} alt="" fill sizes={sm ? '160px' : '(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw'} className="-z-10 object-cover" />
          {name && (
            // A fade under the name so it reads on any picture.
            <h3 className={'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent pt-10 font-display text-white ' + text}>{game.title}</h3>
          )}
        </>
      ) : (
        <>
          {/* A big piece in the corner, a little lighter than the tile: the village's mark, not the game's art. Its
              shape only (the empty child keeps "village" from being cut out of it, which read as more text). */}
          <span className={'absolute -z-10 opacity-[0.12] ' + (sm ? '-bottom-4 -right-3 w-14' : '-bottom-10 -right-6 w-36')} aria-hidden="true">
            <Piece size="fill" color="#fff"><span /></Piece>
          </span>
          <span className={'absolute inset-0 flex items-end font-display text-white ' + text} aria-hidden={!name || undefined}>
            {/* On a card it's the card's heading; beside a name (search results) it's only the picture. */}
            {name ? <h3 className="text-balance">{game.title}</h3> : <span className="text-balance">{game.title}</span>}
          </span>
        </>
      )}
    </div>
  );
}
