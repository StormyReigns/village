import { fanLine, madeByLine } from '@/lib/made-by';

/** Who made the game, and that Village didn't: the quiet last line of its home and its Builders page (docs/games.md, "Who made it"). */
export function MadeBy({ game }: { game: { shortTitle: string; madeBy?: string } }) {
  const made = madeByLine(game);
  return <p data-made-by className="px-1 text-sm text-muted">{made && <>{made}{' '}</>}{fanLine(game)}</p>;
}
