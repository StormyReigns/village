// The database's own word on who's signed in, with what the account keeps for them (auth's "who am I"). Asked once and handed to everything on the
// page that wants it: whether the sign-in still stands (useVillager.ts), and which wins were cheered on another device (wins.ts). Each win
// used to ask for itself (Build 77, docs/forums.md, "Fewer trips").
import type { SupabaseClient, UserResponse } from '@supabase/supabase-js';

/** An answer this old is asked for again. */
export const ASKED_MS = 60_000;
let asked: { answer: Promise<UserResponse>; at: number } | null = null;

/** `again`: whatever is known, ask now (the name changed, someone else signed in). */
export function askedUser(db: Pick<SupabaseClient, 'auth'>, again = false): Promise<UserResponse> {
  if (!again && asked && performance.now() - asked.at < ASKED_MS) return asked.answer;
  const mine = { answer: db.auth.getUser(), at: performance.now() };
  asked = mine;
  // No answer isn't kept: the next one to want it asks.
  mine.answer.then(({ error }) => { if (error && asked === mine) asked = null; }, () => { if (asked === mine) asked = null; });
  return mine.answer;
}
