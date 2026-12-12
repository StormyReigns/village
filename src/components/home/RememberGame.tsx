'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';

/** Where this device keeps the games it opened lately, newest first (the front page's "Back to …"). */
export const RECENT_GAMES = 'village:recent-games';

/** Notes that this game's app was opened, for the front page. Renders nothing. */
export function RememberGame() {
  const { game } = useParams<{ game: string }>();
  useEffect(() => {
    if (!game) return;
    try {
      const before = JSON.parse(localStorage.getItem(RECENT_GAMES) ?? '[]') as unknown;
      const list = Array.isArray(before) ? before.filter((g): g is string => typeof g === 'string' && g !== game) : [];
      localStorage.setItem(RECENT_GAMES, JSON.stringify([game, ...list].slice(0, 4)));
    } catch { /* storage unavailable: the front page just won't offer "Back to" */ }
  }, [game]);
  return null;
}
