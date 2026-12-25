'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { chatError } from '@/lib/chat-data';

// What you saved (docs/forums.md, "Save"): the messages' ids, read once a page and shared by every message's menu and the
// Saved chip. Only you can read them; save_message (20261231400000_pins_and_saves.sql) is the only way to change them.

interface Saves { by: string | null; ids: ReadonlySet<number> | null }
const NOTHING: Saves = { by: null, ids: null };
let now = NOTHING;
const watching = new Set<() => void>();
const set = (s: Saves) => { now = s; for (const f of watching) f(); };

function read(me: string) {
  if (now.by === me) return;
  set({ by: me, ids: null });
  const db = browserClient();
  if (!db) return;
  db.from('chat_saves').select('message_id').eq('profile_id', me).then(({ data, error }) => {
    if (now.by !== me) return;
    // Couldn't be read: asked again by the next message or list to show.
    if (error) { now = NOTHING; return; }
    set({ by: me, ids: new Set((data ?? []).map((r) => Number(r.message_id))) });
  });
}

/** Your saved messages' ids; null until they're known, or signed out. */
export function useSaves(me: string | null | undefined): ReadonlySet<number> | null {
  useEffect(() => { if (me) read(me); }, [me]);
  const s = useSyncExternalStore((f) => { watching.add(f); return () => { watching.delete(f); }; }, () => now, () => NOTHING);
  return me && s.by === me ? s.ids : null;
}

/** Saves a message, or takes it back. An error in plain words, or null. */
export async function saveMessage(me: string, id: number, on: boolean): Promise<string | null> {
  const db = browserClient();
  if (!db) return 'Sign in first.';
  const put = (to: boolean) => {
    if (now.by !== me || !now.ids) return;
    const ids = new Set(now.ids);
    if (to) ids.add(id); else ids.delete(id);
    set({ by: me, ids });
  };
  const { error } = await db.rpc('save_message', { p_message: id, p_on: on });
  if (error) return chatError(error.message);
  put(on);
  return null;
}
