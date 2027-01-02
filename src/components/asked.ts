'use client';

import { ASKED, pathKeeper, askedPath, type About, type Answer, type What } from '@/lib/asked';
import { frontPath, type Front } from '@/lib/front';
import type { FeedPart } from '@/lib/home-feed';
import { hasSignIn } from '@/lib/shelf';
import { browserClient } from '@/lib/supabase/browser';

// Asking one of the questions in src/lib/asked.ts. Signed out: the site's own answer, the same for every reader and a minute old at most.
// Signed in (or seeing it as a visitor, which is still signed in): the database, as always, since you may have just changed it.

/** No sign-in in this browser. Known at once, before anyone has answered whose it is. */
export const signedOut = () => { try { return !hasSignIn(document.cookie); } catch { return false; } };

const shared = pathKeeper((path) => fetch(path), () => performance.now());

/** The answer. Throws the database's own error when it can't be had. `fresh`: as it is this moment. */
export async function asked<W extends What>(what: W, about: Partial<About> = {}, fresh = false): Promise<Answer<W>> {
  const ours = !fresh && signedOut() ? await shared(askedPath(what, about)) as Answer<W> | undefined : undefined;
  if (ours !== undefined) return ours;
  const db = browserClient();
  if (!db) throw new Error('offline');
  return await ASKED[what](db, { game: about.game ?? '', blocks: about.blocks ?? [] }) as Answer<W>;
}

/** The front page's conversations, signed out (src/lib/front-answer.ts): the first ones, or a part of what comes after. Undefined signed in, or when there's none to be had: ask the database. */
export const askedFront = async (part?: FeedPart) => (signedOut() ? await shared(frontPath(part)) as Front | undefined : undefined);
