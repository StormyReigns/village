import { errorsPush } from '@/lib/oops-server';
import type { Pushes } from '@/lib/push-check';
import { reportsPush } from '@/lib/serious-server';
import { serverClient } from '@/lib/supabase/server';

// Whether the phone alerts work, for the Admin's Staff room (docs/errors.md, "Is it working?"). Who's asking is the database's word, as in
// may_appoint: the channels are the Admin's own, so nobody else is told.

const say = (body: { pushes: Pushes | null }, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function GET() {
  // Only the live site has the links: anywhere else there's nothing to say.
  if (process.env.VERCEL_ENV !== 'production') return say({ pushes: null });
  const db = await serverClient();
  const { data: { user } } = await db?.auth.getUser() ?? { data: { user: null } };
  const { data: me } = user ? await db!.from('profiles').select('is_founder').eq('id', user.id).maybeSingle() : { data: null };
  if (me?.is_founder !== true) return say({ pushes: null }, 403);
  const [errors, reports] = await Promise.all([errorsPush(), reportsPush()]);
  return say({ pushes: { errors, reports } });
}
