'use client';

import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { plainError } from '@/app/g/[game]/workshop/useWorkshop';
import { useLiveTable } from '@/components/chat/live-table';
import type { Villager } from '@/components/useVillager';
import { placeArgs, type Place } from '@/lib/chat-data';
import { splitPost } from '@/lib/forum';

// Pinned posts (docs/forums.md, "Pins"). Who may pin, and how many, is the database's to say (can_pin, pin_post and
// forum_pin_rules in 20261231400000_pins_and_saves.sql): nothing here repeats its numbers.

export interface Pin { id: number; at: string; title: string; /** One of the questions a forum starts with. */ starter: boolean }

/** A forum's pins, the newest first. None if they can't be read: the forum works without them. */
export async function readPins(place: Place, titles = false): Promise<Pin[]> {
  const db = browserClient();
  if (!db) return [];
  const { p_scope, p_game } = placeArgs(place);
  const q = db.from('pinned_posts').select(titles ? 'message_id, created_at, key, message:chat_messages(body)' : 'message_id, created_at, key').eq('scope', p_scope);
  const { data, error } = await (p_game ? q.eq('game_id', p_game) : q.is('game_id', null)).order('created_at', { ascending: false }).order('message_id');
  if (error) return [];
  return ((data ?? []) as unknown as { message_id: number; created_at: string; key?: string | null; message?: { body: string } | null }[])
    .map((r) => ({ id: Number(r.message_id), at: r.created_at, title: r.message ? splitPost(r.message.body).title : 'A post', starter: Boolean(r.key) }));
}

/** Said on the page when a pin changes, so the list behind an open post reads them again. */
export const PINS_CHANGED = 'village:pins-changed';

export interface PostPin {
  thread: string;
  pinned: boolean;
  /** Pins it, in place of `instead` if given. `full`: every place is taken, and by what. */
  pin: (instead?: number) => Promise<{ error?: string; full?: Pin[] }>;
  unpin: () => Promise<string | null>;
}
/** The open post's pin, for someone who may change it; null for everyone else. */
export const PostPinContext = createContext<PostPin | null>(null);

/** Asked once a page for each forum. */
const asked = new Map<string, Promise<boolean>>();
function mayPin(place: Place, me: string): Promise<boolean> {
  const { p_scope, p_game } = placeArgs(place), key = `${me}|${p_scope}|${p_game}`, had = asked.get(key);
  if (had) return had;
  const answer = (async () => {
    const r = await browserClient()?.rpc('can_pin', { p_scope, p_game });
    if (!r || r.error) { asked.delete(key); return false; }
    return r.data === true;
  })();
  asked.set(key, answer);
  return answer;
}

export function usePostPin(place: Place, thread: string, me: Villager | null | undefined, mod: boolean): PostPin | null {
  const id = Number(thread.slice(5)), live = useLiveTable();
  // Most readers can't, so only someone who might is asked about: a moderator, the Founder, or a builder of this game.
  const built = place.scope === 'game' ? live?.[me?.id ?? '']?.[place.game] : undefined;
  const maybe = Boolean(me && !me.practice && (mod || me.isFounder || me.modGames.includes(null) || (built && built[0] + built[1] > 0)));
  const who = maybe ? me!.id : null;
  const [may, setMay] = useState<string | null>(null);
  const [pins, setPins] = useState<Pin[] | null>(null);
  useEffect(() => {
    if (!who) return;
    let gone = false;
    mayPin(place, who).then(async (yes) => {
      if (!yes || gone) return;
      const now = await readPins(place);
      if (!gone) { setPins(now); setMay(who); }
    }, () => {});
    return () => { gone = true; };
  }, [place, who]);

  const changed = useCallback(async () => {
    window.dispatchEvent(new Event(PINS_CHANGED));
    setPins(await readPins(place));
  }, [place]);
  const pin = useCallback(async (instead?: number) => {
    const { error } = await browserClient()!.rpc('pin_post', { p_message: id, p_on: true, p_replace: instead ?? null });
    if (error && /pick one to replace/i.test(error.message)) return { full: await readPins(place, true) };
    if (error) return { error: plainError(error.message) };
    await changed();
    return {};
  }, [id, place, changed]);
  const unpin = useCallback(async () => {
    const { error } = await browserClient()!.rpc('pin_post', { p_message: id, p_on: false });
    if (error) return plainError(error.message);
    await changed();
    return null;
  }, [id, changed]);
  const pinned = Boolean(pins?.some((p) => p.id === id)), can = who !== null && may === who && pins !== null;
  return useMemo(() => (can ? { thread, pinned, pin, unpin } : null), [can, thread, pinned, pin, unpin]);
}
