import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL } from './supabase/config';
import { timed } from './supabase/timed';

// The two secrets the videos need, read here and nowhere else in the site. 'server-only' makes the build fail if this file
// is ever pulled into something the browser gets.

/** YouTube's key, or null where there isn't one. */
export const youTubeKey = () => process.env.YOUTUBE_API_KEY?.trim() || null;

/** The database as the site's server, past every rule: only for saving what YouTube said. Null where there's no key for it. */
export function serverDb() {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  return SUPABASE_URL && key ? createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: timed() } }) : null;
}
