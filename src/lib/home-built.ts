import type { Page } from '@/data/pages/types';
import type { Game } from '@/data/games';
import { symbolFor } from '@/components/app/symbols';
import { changeLine, type ChangeLine } from './change-line';
import { peekOf, shown, type Peek } from './home';
import type { GameBuiltRow } from './home-data';
import { shelfOf } from './just-built';

// What the front page knows about its games' entries and fresh builds: the old home's Just built and videos, and the
// new home's feed (docs/home.md).

export interface Found { peek: Peek; game: string; gameId: string; page: string }

const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Every entry a visitor may see, as its piece: by its address (for Just built) and by its card (for videos). */
export function entriesFound(apps: { game: Game; pages: Page[] }[]) {
  const byKey = new Map<string, Found>();
  const byCard = new Map<string, Found>();
  for (const { game, pages } of apps) for (const page of pages) for (const block of page.blocks) for (const e of shown(block)) {
    const at = { peek: peekOf(game, page, block, e, symbolFor), game: game.shortTitle, gameId: game.id, page: page.title };
    byKey.set(at.peek.key, at);
    if (e.ref?.card) byCard.set(e.ref.card, at);
  }
  return { byKey, byCard };
}

/** Published Drafts from every game on one shelf (their Blocks told apart by game), and what each changed, in a line
 *  (Build 20), from the version it was written on and what went live. */
export function builtOf(apps: { game: Game; pages: Page[] }[], builds: GameBuiltRow[], byKey: Map<string, Found>, max: number) {
  const drops = shelfOf(builds.map((r) => ({ ...r, block_key: `${r.game_id}.${r.block_key}` })), (b, e) => byKey.has(`${b}.${e}`), dayOf, max);
  const lines = new Map<string, ChangeLine>();
  for (const r of builds) {
    if (!r.after) continue;
    const app = apps.find((a) => a.game.id === r.game_id);
    const block = app?.pages.flatMap((pg) => pg.blocks).find((b) => b.id === r.block_key);
    const line = block && changeLine(r.before, r.after, block, app!.game.symbols ?? []);
    if (line) lines.set(r.id, line);
  }
  return { drops, lines };
}
