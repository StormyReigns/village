import { getGames } from '@/lib/games-data';
import { villageBuilderCredit } from '@/lib/credits-data';
import type { LiveTable } from '@/lib/avatar-card';

// What every builder has live in each game, for the card out of an avatar in chats (docs/forums.md, "Idle avatar
// card"), and who moderates it, for the color of their name ("Alive"). The Builders pages' own numbers: public facts only, cached on the server and refreshed when a game publishes.
export async function GET() {
  const byGame = await villageBuilderCredit((await getGames()).map((g) => g.id));
  const out: LiveTable = {};
  for (const [game, builders] of Object.entries(byGame)) for (const b of builders) {
    const built = [b.entries, b.fixes, b.confirmed, b.answers] as const;
    (out[b.id] ??= {})[game] = b.helpful ? [...built, b.moderator ? 1 : 0, b.helpful] : b.moderator ? [...built, 1] : [...built];
  }
  return Response.json(out, { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' } });
}
