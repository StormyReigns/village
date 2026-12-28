// The names kept answers go by, so publishing can have them read again (src/app/actions.ts).

/** A game's app. Publishing a Draft refreshes it. */
export const appTag = (gameId: string) => `app:${gameId}`;

/** The games list. Changing a game refreshes it (slice 2 on, docs/games.md). */
export const GAMES_TAG = 'games';
