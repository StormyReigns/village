// Asking for a game that has no app yet (Build 20, docs/home.md; 20261221000000_game_asks.sql). The rules that the
// browser needs to agree with the database, kept apart so the tests can hold them.

/** A game name's letters and digits, the way the database matches asks (game_name_key): "Elden-Ring!" → "eldenring". */
export const askKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Spacing tidied, as the database stores it. */
export const askName = (name: string) => name.replace(/\s+/g, ' ').trim();

/** Whether a name can be asked for: 2 to 80 characters, with at least 2 letters or digits. */
export const canAsk = (name: string) => askName(name).length >= 2 && askName(name).length <= 80 && askKey(name).length >= 2;

/** "4 players want Elden Ring", "1 player wants Hades II". */
export function wantWords(count: number, name: string): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'player wants' : 'players want'} ${askName(name)}`;
}

/** A game players asked for, as Most wanted lists it. */
export interface Wanted { name: string; name_key: string; asks: number }

/** Most wanted lists a game only once this many players asked for it (Matt, 2026-12-21): a name one player typed
 *  never shows to everyone, so a rude or joke name needs company first. The database's wanted_games keeps the same
 *  rule (20261221100000_wanted_two_asks.sql). */
export const MIN_ASKS = 2;

/** Most wanted, as shown: games with MIN_ASKS or more, most asks first, then by name, at most `max`. The database
 *  sorts and filters the same way already; this keeps the page right if it ever doesn't. */
export const wantedOrder = (list: Wanted[], max = 5) =>
  [...list].filter((w) => w.asks >= MIN_ASKS).sort((a, b) => b.asks - a.asks || a.name.localeCompare(b.name)).slice(0, max);
