import { addressOf } from '@/lib/human-check';
import { readOops } from '@/lib/oops';
import { tellOfOops, visitorMaySend } from '@/lib/oops-server';

// An error in somebody's browser (src/lib/oops-browser.ts), on its way to the team (docs/errors.md). Only from our own pages, only the few
// short fields of an Oops, a few from one visitor. It reads no cookie, keeps nothing about who sent it, and says nothing back.

const say = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } });
const MOST = 4000;

export async function POST(req: Request) {
  if (req.headers.get('sec-fetch-site') !== 'same-origin' || !req.headers.get('content-type')?.startsWith('application/json')) return say(403);
  if (!visitorMaySend(addressOf(req.headers) ?? 'unknown')) return say(429);
  if (!(Number(req.headers.get('content-length')) <= MOST)) return say(413);
  const text = await req.text().catch(() => '');
  let said: unknown = null;
  try { if (text.length <= MOST) said = JSON.parse(text); } catch { /* not one of ours */ }
  const oops = readOops(said);
  if (!oops) return say(400);
  await tellOfOops(oops, true);
  return say(204);
}
