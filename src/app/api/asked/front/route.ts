import { ASKED_S } from '@/lib/asked';
import { frontPart } from '@/lib/front';
import { frontAnswer } from '@/lib/front-answer';
import { supabaseConfigured } from '@/lib/supabase/config';
import { reader } from '@/lib/supabase/reader';

// What the front page's conversations need, for everyone signed out (src/lib/front-answer.ts): asked once a minute, kept by Vercel's edge like the
// other answers of its kind ([what]/route.ts). One way to write each address (frontPath), so there's one to keep.

/** Nothing to hand out: the browser asks the database itself. */
const askYourself = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

export async function GET(req: Request) {
  const u = new URL(req.url);
  const part = frontPart(u.search);
  if (!supabaseConfigured || part === null) return askYourself();
  try {
    const answer = await frontAnswer(reader(), u.host, part);
    return !answer ? askYourself() : Response.json(answer, { headers: { 'cache-control': `public, max-age=0, s-maxage=${ASKED_S}` } });
  } catch (e) {
    console.warn("The front page's conversations couldn't be read:", e);
    return askYourself();
  }
}
