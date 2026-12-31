// Who made a game, in words (docs/games.md, "Who made it"). A game keeps one optional line as a villager typed it
// ("Intelligent Systems, published by Nintendo"); every sentence about it is written here.

/** The longest the line can be (games_made_by_ok in 20270117000000_made_by.sql). */
export const MADE_BY_MAX = 120;
/** What the box shows while it's empty, at /start and in Game settings. */
export const MADE_BY_EXAMPLE = 'Intelligent Systems, published by Nintendo';

/** The line as it's kept: one space between words, none at the ends, null when there's nothing. */
export const tidyMadeBy = (v: string | null | undefined) => v?.trim().replace(/\s+/g, ' ') || null;

type Named = { shortTitle: string; madeBy?: string };

/** "Fortune's Weave is made by Intelligent Systems, published by Nintendo." Null for a game that doesn't say. */
export function madeByLine({ shortTitle, madeBy }: Named): string | null {
  const said = tidyMadeBy(madeBy);
  if (!said) return null;
  // A line can name only the publisher, and people type "Made by" too: neither is said twice.
  const how = /^(published|developed|made) by /i.exec(said);
  const line = how ? how[0].toLowerCase() + said.slice(how[0].length) : `made by ${said}`;
  return `${shortTitle} is ${line}${/[.!?]$/.test(line) ? '' : '.'}`;
}

/** What Village is beside it. Never "Unknown" for a game that doesn't say. */
export const fanLine = (game: Named) => (tidyMadeBy(game.madeBy)
  ? 'Village is a fan-made companion, not affiliated with them.'
  : `Village is a fan-made companion to ${game.shortTitle}, not affiliated with its makers.`);

/** The front page's foot: a sentence for each game that says, the first few. */
export const makersOf = (games: Named[], max = 6) => games.flatMap((g) => madeByLine(g) ?? []).slice(0, max);
