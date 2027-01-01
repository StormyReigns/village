import { after } from 'next/server';
import { fromTimer } from '@/lib/cron';
import { addressOf } from '@/lib/human-check';
import { visitorMaySend } from '@/lib/oops-server';
import { tellOfSeriousNow } from '@/lib/serious-server';

// A serious report was just sent (src/lib/call-staff.ts): the server looks for the ones Discord wasn't told of (docs/staff.md, "Serious
// reports"). What's told is the database's to say, each once, so nothing is taken from whoever asks and the answer says nothing.

const say = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } });

/** Every ten minutes (vercel.json): one whose sender was gone too soon, or that Discord didn't take. */
export async function GET(req: Request) {
  if (!fromTimer(req)) return say(401);
  await tellOfSeriousNow();
  return say(204);
}

export async function POST(req: Request) {
  if (req.headers.get('sec-fetch-site') !== 'same-origin') return say(403);
  // A few from one visitor: what the last ones left is told with the next.
  if (!visitorMaySend(`serious ${addressOf(req.headers) ?? 'unknown'}`)) return say(429);
  // Answered first: how long it took would hint at whether one was waiting.
  after(tellOfSeriousNow);
  return say(204);
}
