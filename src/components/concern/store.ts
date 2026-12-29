'use client';

import { useSyncExternalStore } from 'react';
import { picturesChanged } from '@/app/actions';
import { browserClient } from '@/lib/supabase/browser';
import { CSS_ID, CSS_KEPT, pictureCss, pictureKey, STATES, type ConcernReason, type ConcernThing, type PicturesOut, type PictureState } from '@/lib/concerns';

// Concerns in the browser (docs/staff.md, "Concerns"): which pictures don't show as usual, for everyone and for you, asked once a
// visit however many pictures a page has. The blur itself is one stylesheet (pictureCss), so every place that draws a picture has
// it without knowing; what a big picture says over itself comes from usePicture.

export interface Mine { id: number; ref: string | null; card: string | null }
/** What the box at the bottom shows: what was just raised, or several things to pick from. */
export type Desk =
  | { kind: 'pick'; act: 'raise' | 'blur'; things: ConcernThing[]; me: string | null }
  | { kind: 'raised'; thing: ConcernThing; id: number | null; reason: ConcernReason | null }
  | { kind: 'said'; text: string; bad?: boolean };
interface State { out: Map<string, PictureState>; mine: Mine[]; desk: Desk | null }

const NONE: State = { out: new Map(), mine: [], desk: null };
let state = NONE;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const set = (more: Partial<State>) => {
  state = { ...state, ...more };
  if (more.out || more.mine) draw();
  listeners.forEach((fn) => fn());
};

function draw() {
  const css = pictureCss([...state.out], state.mine.flatMap((m) => m.ref ?? []));
  let el = document.getElementById(CSS_ID);
  if (!el) { el = document.createElement('style'); el.id = CSS_ID; document.head.append(el); }
  if (el.textContent !== css) el.textContent = css;
  try { if (css) localStorage.setItem(CSS_KEPT, css); else localStorage.removeItem(CSS_KEPT); } catch { /* drawn once it's asked again */ }
}

/** Asked again this soon would only get the same answer. */
const AGAIN_MS = 60_000;
let askedAt = -Infinity;
export async function lookAtPictures(now = false) {
  if (!now && performance.now() - askedAt < AGAIN_MS) return;
  askedAt = performance.now();
  try {
    const r = await fetch('/api/pictures-out');
    if (r.ok) set({ out: new Map((await r.json() as PicturesOut).filter(([, s]) => STATES.includes(s))) });
  } catch { /* what's known stands */ }
}

let whose: string | null = null;
/** What you raised a concern about stays blurred for you, on every device. */
export async function lookAtMine(me: string | null) {
  if (me === whose) return;
  whose = me;
  if (state.mine.length) set({ mine: [] });
  if (!me) return;
  const { data, error } = await browserClient()?.rpc('my_concerns') ?? { data: null, error: true };
  if (error || whose !== me) return;
  const rows = (data ?? []) as { id: number; ref: string | null; card_id: string | null }[];
  // One raised while this was being asked stays.
  if (rows.length) set({ mine: [...rows.map((r) => ({ id: r.id, ref: r.ref, card: r.ref ? null : r.card_id })), ...state.mine.filter((m) => !rows.some((r) => r.id === m.id))] });
}

/** Everyone sees it differently now: yours at once, the rest from their next look. */
export function pictureNow(ref: string, how: PictureState | 'shown') {
  const out = new Map(state.out);
  if (how === 'shown') out.delete(ref); else out.set(ref, how);
  set({ out });
  picturesChanged().catch(() => {});
}

const plain = (e: { message: string; code?: string }) => (e.code === 'P0001' ? e.message : 'Couldn’t reach the village. Try again.');
export const closeDesk = () => set({ desk: null });
const same = (m: Mine, t: ConcernThing) => (t.ref ? m.ref === t.ref : !m.ref && m.card === t.card);
export const raisedOn = (mine: Mine[], t: ConcernThing) => mine.find((m) => same(m, t));

/** The quick concern: blurred for you as you tap, before the database has answered. */
export async function raise(t: ConcernThing) {
  if (raisedOn(state.mine, t)) return;
  const ref = t.ref ?? null, card = t.card ?? null;
  set({ mine: [...state.mine, { id: 0, ref, card: ref ? null : card }], desk: { kind: 'raised', thing: t, id: null, reason: null } });
  const back = (text: string) => set({ mine: state.mine.filter((m) => m.id || !same(m, t)), desk: { kind: 'said', text, bad: true } });
  const db = browserClient();
  if (!db) { back('Couldn’t reach the village. Try again.'); return; }
  const { data, error } = await db.rpc('raise_concern', { p_ref: ref, p_card: card, p_message: t.message ?? null, p_page: window.location.pathname });
  if (error) { back(plain(error)); return; }
  const got = data as { id: number; blurred: boolean };
  const d = state.desk;
  set({ mine: state.mine.map((m) => (!m.id && same(m, t) ? { ...m, id: got.id } : m)), ...(d?.kind === 'raised' && d.thing === t ? { desk: { ...d, id: got.id } } : {}) });
  if (got.blurred && ref && !state.out.has(ref)) pictureNow(ref, 'blurred');
}

export async function giveReason(id: number, reason: ConcernReason) {
  const was = state.desk;
  if (was?.kind !== 'raised') return;
  set({ desk: { ...was, reason } });
  const { error } = await browserClient()?.rpc('concern_reason', { p_id: id, p_reason: reason }) ?? { error: { message: '' } };
  if (error) set({ desk: { kind: 'said', text: plain(error), bad: true } });
}

export async function undo(id: number) {
  const was = state.mine;
  set({ mine: was.filter((m) => m.id !== id), desk: null });
  const { error } = await browserClient()?.rpc('undo_concern', { p_id: id }) ?? { error: { message: '' } };
  if (error) { set({ mine: was, desk: { kind: 'said', text: plain(error), bad: true } }); return; }
  // It may have been the last one holding the picture blurred for everyone.
  const ref = was.find((m) => m.id === id)?.ref;
  if (!ref || state.out.get(ref) !== 'blurred') return;
  const { data } = await browserClient()?.rpc('pictures_out') ?? { data: null };
  if (data && !(data as { ref: string }[]).some((r) => r.ref === ref)) pictureNow(ref, 'shown');
}

/** Staff: blurred for everyone, and waiting in the Staff Room. */
export async function blurForAll(t: ConcernThing) {
  if (!t.ref) return;
  const { error } = await browserClient()?.rpc('blur_picture', { p_ref: t.ref, p_card: t.card ?? null, p_message: t.message ?? null, p_page: window.location.pathname }) ?? { error: { message: '' } };
  if (error) { set({ desk: { kind: 'said', text: plain(error), bad: true } }); return; }
  pictureNow(t.ref, 'blurred');
  set({ desk: { kind: 'said', text: 'Blurred for everyone. It’s in the Staff Room to decide.' } });
}

/** Opens a concern about one of these: at once when there's only one, else after picking which. `me` null: signed out, to the full form. */
export function concernAbout(things: ConcernThing[], me: string | null, act: 'raise' | 'blur' = 'raise', go?: (thing: ConcernThing) => void) {
  const list = act === 'blur' ? things.filter((t) => t.ref) : things;
  if (list.length > 1) { set({ desk: { kind: 'pick', act, things: list, me } }); return; }
  if (!list.length) return;
  if (act === 'blur') blurForAll(list[0]); else if (me) raise(list[0]); else go?.(list[0]);
}

export const useConcerns = () => useSyncExternalStore(subscribe, () => state, () => NONE);

/** How this picture shows: null as usual. `mine`: your own concern about it, to undo. */
export function usePicture(src: string | null | undefined): { ref: string; state: PictureState; mine: Mine | null } | null {
  const { out, mine } = useConcerns();
  if (!src || (!out.size && !mine.length)) return null;
  const ref = pictureKey(src);
  if (!ref) return null;
  const own = mine.find((m) => m.ref === ref) ?? null, how = out.get(ref);
  return how || own ? { ref, state: how ?? 'blurred', mine: how === 'removed' || how === 'swapped' ? null : own } : null;
}
