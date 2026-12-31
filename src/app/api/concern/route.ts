import { addressOf, takeForm } from '@/lib/human-check';
import { serverDb } from '@/lib/youtube-server';

// The rights form from someone without an account (docs/staff.md, "Concerns"). Signed in, the browser sends it to the database itself.

export async function POST(req: Request) {
  const db = serverDb();
  const { status, body } = await takeForm(await req.json().catch(() => null), addressOf(req.headers),
    { site: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, secret: process.env.TURNSTILE_SECRET_KEY },
    db && ((args) => db.rpc('send_rights_form', args)));
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}
