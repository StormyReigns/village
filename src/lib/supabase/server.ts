import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './config';
import { timedReads } from './timed';

/**
 * Supabase on the server, acting as the signed-in visitor (row-level security applies).
 * Reading cookies makes the caller dynamic, so render it inside <Suspense>.
 * Null until configured.
 */
export async function serverClient() {
  if (!supabaseConfigured) return null;
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { fetch: timedReads },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        // Server Components can't set cookies. Nothing is lost: the browser's own client (browser.ts) refreshes the session and
        // keeps it, and a server action or route that comes through here can set them.
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch {}
      },
    },
  });
}
