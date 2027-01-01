import { createClient } from '@supabase/supabase-js';
import { timed } from './timed.ts';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

/** The database as a signed-out visitor, for what the server reads for everyone. Every question has a time limit (timed.ts). */
export const reader = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false }, global: { fetch: timed() } });
