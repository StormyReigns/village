'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { browserClient } from '@/lib/supabase/browser';

// People "@" can name beyond the ones already loaded in a chat (Build 29): found by name as it's typed, and looked up by
// id when a message tags someone who hasn't spoken there.

export interface Taggable { id: string; name: string; username: string }
export const toPerson = (r: Record<string, unknown> | { id: string; username: string; display_name: string | null }): Taggable => ({ id: r.id as string, username: r.username as string, name: (r.display_name as string) || (r.username as string) });

const names = new Map<string, string>(), asked = new Set<string>();
let version = 0, batch: string[] = [];
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const knownName = (id: string) => names.get(id);
export function learn(people: Taggable[]) {
  const fresh = people.filter((p) => names.get(p.id) !== p.name);
  if (!fresh.length) return;
  fresh.forEach((p) => names.set(p.id, p.name));
  version += 1;
  listeners.forEach((fn) => fn());
}
function look(id: string) {
  if (asked.has(id)) return;
  asked.add(id);
  // Everyone on the screen in one question.
  if (!batch.length) setTimeout(() => { const ids = batch; batch = []; void lookUp(ids); });
  batch.push(id);
}
/** Learns these people's names (the ones not known yet); one that can't be read is asked for again another time. */
export async function lookUp(ids: string[]) {
  const wanted = [...new Set(ids)].filter((id) => !names.has(id)), db = browserClient();
  if (!wanted.length || !db) return;
  const { data, error } = await db.from('profiles').select('id, username, display_name').in('id', wanted);
  if (error) wanted.forEach((id) => asked.delete(id)); else learn((data ?? []).map(toPerson));
}

/** A tagged person's name: the one the chat knows, or looked up. */
export function useTagName(id: string, here: string | undefined): string {
  // At 0 nobody's name is known, as when the server drew it (waiting.ts).
  const at = useSyncExternalStore(subscribe, () => version, () => 0);
  const known = here ?? (at ? names.get(id) : undefined);
  useEffect(() => { if (!known && browserClient()) look(id); }, [id, known]);
  return known ?? 'someone';
}

/** Villagers whose name has these letters in it, a moment after the typing stops. */
export function usePeople(query: string | null): Taggable[] {
  // Only letters a filter can carry.
  const q = query?.replace(/[^\p{L}\p{N}_-]/gu, '') ?? '';
  const [found, setFound] = useState<{ q: string; people: Taggable[] }>({ q: '', people: [] });
  useEffect(() => {
    const db = browserClient();
    if (!q || !db) return;
    let gone = false;
    const timer = setTimeout(() => {
      const like = `*${q.replace(/_/g, '\\_')}*`;
      db.from('profiles').select('id, username, display_name').or(`username.ilike.${like},display_name.ilike.${like}`).limit(8)
        .then(({ data, error }) => { if (!gone && !error) { const people = (data ?? []).map(toPerson); learn(people); setFound({ q, people }); } }, () => {});
    }, 200);
    return () => { gone = true; clearTimeout(timer); };
  }, [q]);
  return q && found.q === q ? found.people : [];
}
