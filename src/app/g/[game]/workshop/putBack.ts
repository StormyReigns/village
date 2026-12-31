import { appChanged } from '@/app/actions';
import { browserClient } from '@/lib/supabase/browser';
import { plainError } from './useWorkshop';

/**
 * Puts an entry back to one of its versions, as a new version (revert_entry, 20270123000000_put_back.sql). `seen` is the version in the
 * app as the moderator saw it, null for an entry that's out of the app. Returns the problem in plain words, or null.
 */
export async function putBack(gameId: string, card: string, to: number, seen: number | null, why = ''): Promise<string | null> {
  const db = browserClient();
  if (!db) return 'Sign in first.';
  const { error } = await db.rpc('revert_entry', { card, to_revision: to, seen, why: why.trim() || null });
  if (error) return plainError(error.message);
  await appChanged(gameId);
  return null;
}
