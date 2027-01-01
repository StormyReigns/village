import { addressOf, takeReport } from '@/lib/human-check';
import { serverDb } from '@/lib/youtube-server';

// A message reported without an account (docs/staff.md, "Reports"). Signed in, the browser sends it to the database itself.

export async function POST(req: Request) {
  const db = serverDb();
  const { status, body } = await takeReport(await req.json().catch(() => null), addressOf(req.headers),
    { site: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, secret: process.env.TURNSTILE_SECRET_KEY },
    db && ((args) => db.rpc('send_visitor_report', args)));
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}
