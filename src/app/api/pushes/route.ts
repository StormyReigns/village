import { connection } from 'next/server';
import { errorsPush } from '@/lib/oops-server';
import { pushesFor } from '@/lib/push-check';
import { reportsPush } from '@/lib/serious-server';
import { serverClient } from '@/lib/supabase/server';

// Whether the phone alerts work, for the Admin's Staff room (docs/errors.md, "Is it working?").

export async function GET() {
  // Never made ahead by a build, wherever it's built: who's asking is always looked at first, so every copy of the site runs what the live one does.
  await connection();
  const { status, pushes } = await pushesFor(await serverClient(), process.env.VERCEL_ENV === 'production', { errors: errorsPush, reports: reportsPush });
  return Response.json({ pushes }, { status, headers: { 'cache-control': 'no-store' } });
}
