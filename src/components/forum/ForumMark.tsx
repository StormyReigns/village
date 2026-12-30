'use client';

import { initials } from '@/components/app/entries';
import { useGame } from '@/components/GamesProvider';
import { BlockIcon } from '@/components/Icon';
import { Piece } from '@/components/Piece';
import type { Place } from '@/lib/chat-data';
import { coverSrc } from '@/lib/cover';
import { FORUM_COLOR } from '@/lib/nav-tabs';
import { shadeHex } from '@/lib/shades';

/** A forum's own gem: its game's cover, or a symbol for the two outside any game. */
export function ForumMark({ place, size }: { place: Place; size: number }) {
  const game = useGame(place.scope === 'game' ? place.game : undefined);
  if (place.scope !== 'game') return <Piece size={size} color={FORUM_COLOR}><BlockIcon name={place.scope === 'site' ? 'Landmark' : 'MessagesSquare'} size={Math.round(size * 0.44)} strokeWidth={2.4} /></Piece>;
  return <Piece size={size} color={game ? shadeHex(game.hue, game.shade) : 'var(--ink)'} image={game?.cover && coverSrc(game.cover)}>{game?.cover ? null : initials(game?.shortTitle ?? place.game)}</Piece>;
}
