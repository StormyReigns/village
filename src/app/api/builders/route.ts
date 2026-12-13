import { getGames } from '@/lib/games-data';
import { builderRanks } from '@/lib/credits-data';

// Every builder's rank (changes in the app, Founding Builder number, the Founder's mark), for `BuilderName` in the
// browser (docs/rewards.md, "Builder credit everywhere"). Public facts only. Cached on the server and refreshed when
// any game publishes; browsers keep it a few minutes.
export async function GET() {
  const ranks = await builderRanks((await getGames()).map((g) => g.id));
  return Response.json(ranks, { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' } });
}
