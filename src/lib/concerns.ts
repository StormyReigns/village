// Report a concern (docs/staff.md, "Concerns"): rights and legal issues, apart from ordinary reports. This file knows a picture
// by its key (its bucket and path, or a /games/ file of the site's own), the same key the database uses, and says how one that
// is under review, taken down or swapped is drawn: one stylesheet over every place a picture shows, so none can be forgotten.

import { parseSteps, parseWriteup } from './guides.ts';

/** Words Matt still has to write. They show on the form as they are, and are kept with each form sent. */
// TODO (Matt): the legal statement. Replace the text between the quotes.
export const RIGHTS_STATEMENT = 'TODO: the legal statement goes here. Matt will write it.';
/** What someone sending the form ticks; sent with the statement above, so each form keeps the words it was sent under. */
export const RIGHTS_TICK = 'This work is mine, or I’m allowed to speak for whoever owns it, and what I wrote here is true.';

export const CONCERN_REASONS = [
  { key: 'mine', label: 'This is my work' },
  { key: 'copyright', label: 'Copyrighted art' },
  { key: 'personal', label: 'Personal info' },
  { key: 'other', label: 'Other' },
] as const;
export type ConcernReason = (typeof CONCERN_REASONS)[number]['key'];
export const concernReason = (key: unknown) => CONCERN_REASONS.find((r) => r.key === key)?.label;

/** How a picture shows to everyone when it isn't as usual. */
export type PictureState = 'blurred' | 'removed' | 'swapped';
export type PicturesOut = [ref: string, state: PictureState][];
export const STATES: PictureState[] = ['blurred', 'removed', 'swapped'];

const WHO = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', FILE = '[A-Za-z0-9._-]{1,100}';
const KEY = new RegExp(`^(?:(?:chat-images|guide-pictures|map-pictures)/[a-z0-9_-]{1,64}/${WHO}/${FILE}|avatars/${WHO}/${FILE}|/games/[a-z0-9-]{1,64}/[A-Za-z0-9._/-]{1,200})$`);
export const isPictureKey = (v: unknown): v is string => typeof v === 'string' && !v.includes('..') && KEY.test(v);

/** A picture's key from its address, shrunk copies too; null for a picture that isn't one of ours (Discord's, YouTube's). */
export function pictureKey(src: string | null | undefined): string | null {
  if (!src) return null;
  try {
    let u = new URL(src, 'https://village.invalid');
    if (u.pathname === '/_next/image') u = new URL(u.searchParams.get('url') ?? '', 'https://village.invalid');
    const path = decodeURIComponent(u.pathname), cut = '/storage/v1/object/public/';
    const key = path.startsWith(cut) ? path.slice(cut.length) : path;
    return isPictureKey(key) ? key : null;
  } catch { return null; }
}
/** Who added it, when the key says. */
export const addedBy = (key: string | null | undefined): string | null => (key?.startsWith('/') ? null : new RegExp(WHO).exec(key ?? '')?.[0] ?? null);
/** Its bucket and path; null for the site's own files, which can't be moved. */
export function fileOf(key: string): { bucket: string; path: string } | null {
  const cut = key.indexOf('/');
  return cut > 0 ? { bucket: key.slice(0, cut), path: key.slice(cut + 1) } : null;
}

const svg = (body: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" ${body}</svg>`)}")`;
// lucide's "image", the placeholder for a picture that isn't shown.
const ICON = '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>';
/** In a piece: white on the Page color, where initials sit. */
const IN_PIECE = svg(`viewBox="0 0 1772 1610" width="1772" height="1610"><g transform="translate(586 505) scale(25)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICON}</g>`);
/** Anywhere else: a quiet gray tile. */
const TILE = svg(`viewBox="0 0 96 72" width="960" height="720"><rect width="96" height="72" fill="#e9eaee"/><g transform="translate(36 24)" fill="none" stroke="#8a8f9b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON}</g>`);

/** A made-up id as its file's name finds a picture at any size by itself; any other name needs its whole path, also as a shrunk copy's address writes it. */
const OWN_NAME = new RegExp(`^${WHO}\\.`);
const inAddress = (key: string) => { const name = key.slice(key.lastIndexOf('/') + 1); return OWN_NAME.test(name) ? [name] : [key, encodeURIComponent(key)]; };

/**
 * The styles that blur or replace these pictures wherever they're drawn. A blur grows with the piece (`--piece-w`), and is cut
 * at the picture's own edge so nothing around it moves or smudges. Staff looking at one on purpose: `data-see`.
 */
export function pictureCss(out: PicturesOut, mine: string[] = []): string {
  const pick = (keys: string[], under = '') => keys.filter(isPictureKey).flatMap(inAddress)
    .flatMap((a) => ['src', 'srcset'].map((at) => `${under}img[${at}*="${a}"]:not([data-see])`)).join(',');
  const of = (...states: PictureState[]) => out.filter(([, s]) => states.includes(s)).map(([k]) => k);
  const gone = of('removed', 'swapped'), hidden = new Set(gone), rules: string[] = [];
  const blurred = pick([...new Set([...of('blurred'), ...mine])].filter((k) => !hidden.has(k)));
  if (blurred) rules.push(`${blurred}{filter:blur(clamp(3px,calc(var(--piece-w,240px)*.08),20px));clip-path:inset(0)}`);
  if (gone.length) rules.push(`${pick(gone)}{content:${TILE}}`, `${pick(gone, '.piece ')}{content:${IN_PIECE}}`);
  return rules.join('\n');
}

/** Kept on the device, and put back before the page is drawn, so a blurred picture doesn't flash first (layout.tsx). */
export const CSS_KEPT = 'village:pictures-css', CSS_ID = 'pictures-out';
export const EARLY_CSS = `try{var c=localStorage.getItem('${CSS_KEPT}');if(c){var s=document.createElement('style');s.id='${CSS_ID}';s.textContent=c;document.head.append(s)}}catch(e){}`;

/** Something a concern can be about: a picture, or an entry's words. */
export interface ConcernThing {
  ref?: string | null; card?: string | null; message?: number | null;
  /** In a list of several: "Picture 2". */
  label?: string;
  /** Behind a spoiler: named, not shown. */
  covered?: boolean;
  /** Where it is, in words, for the form: "Ash, in Fortune's Weave". */
  where?: string;
}

/** Everything on an entry a concern could be about: its picture, a guide's pictures, and with none, its words. */
export function entryThings(entry: { name: string; icon?: string; spoiler?: boolean; sections: { text?: string }[]; ref?: { card?: string } }, where: string): ConcernThing[] {
  const card = entry.ref?.card ?? null, icon = pictureKey(entry.icon), list: ConcernThing[] = icon ? [{ ref: icon, card, where, label: `${entry.name}’s picture`, covered: entry.spoiler }] : [];
  for (const s of entry.sections) for (const x of [...parseWriteup(s.text), ...parseSteps(s.text)]) {
    const ref = x.picture ? `guide-pictures/${x.picture}` : null;
    if (isPictureKey(ref) && !list.some((t) => t.ref === ref)) list.push({ ref, card, where, label: `Picture ${list.length + 1}`, covered: x.spoiler });
  }
  if (!card) return list;
  return list.length > 1 ? [...list, { card, where, label: 'The words' }] : list.length ? list : [{ card, where }];
}

/** The full form, filled in with what it was opened from. Only what's public goes in the address. */
export function formHref(t?: ConcernThing | null): string {
  const p = new URLSearchParams();
  if (t?.ref) p.set('ref', t.ref);
  if (t?.card) p.set('card', t.card);
  if (t?.message) p.set('message', String(t.message));
  if (t?.where) p.set('where', t.where.slice(0, 200));
  const q = p.toString();
  return q ? `/concern?${q}` : '/concern';
}
/** The form opened on a message alone: that reports the message itself, no rights in it (docs/staff.md, "Reports"). */
export function formMessage(p: { get(k: string): string | null }): number | null {
  const id = Number(p.get('message'));
  return !p.get('ref') && !p.get('card') && Number.isSafeInteger(id) && id > 0 ? id : null;
}
/** What the form's address says, checked: anybody can write one. */
export function formThing(p: { get(k: string): string | null }): ConcernThing | null {
  const ref = p.get('ref'), card = p.get('card'), message = Number(p.get('message'));
  const t: ConcernThing = {
    ref: isPictureKey(ref) ? ref : null, card: card && new RegExp(`^${WHO}$`).test(card) ? card : null,
    message: Number.isSafeInteger(message) && message > 0 ? message : null, where: p.get('where')?.slice(0, 200) || undefined,
  };
  return t.ref || t.card ? t : null;
}

export interface ConcernRow {
  id: number; at: string; kind: 'quick' | 'form' | 'staff'; ref: string | null; state: PictureState | 'shown' | null; game_id: string | null;
  card_id: string | null; message_id: number | null; place: string | null; page: string | null; reason: ConcernReason | null;
  reporter_name: string | null; owner_name: string | null; contact_name: string | null; contact_email: string | null; work: string | null; described: string | null; statement: string | null;
  can_act: boolean; decision: Decision | null; decided_at: string | null; decided_name: string | null; decision_note: string | null; put_away: boolean;
}
export type Decision = 'restore' | 'remove' | 'swap' | 'close';
/** Concerns about the same picture are one thing to decide. The newest one's place and time lead. */
export function gatherConcerns(rows: ConcernRow[]): { key: string; rows: ConcernRow[] }[] {
  const by = new Map<string, ConcernRow[]>();
  for (const r of rows) { const key = r.ref ?? `concern:${r.id}`; by.set(key, [...(by.get(key) ?? []), r]); }
  return [...by].map(([key, list]) => ({ key, rows: list }));
}
/** The file isn't where its state says: a move that didn't go through, to try again. */
export const misplaced = (r: Pick<ConcernRow, 'ref' | 'state' | 'put_away'>) =>
  Boolean(r.ref && fileOf(r.ref) && r.state && r.put_away !== (r.state === 'removed' || r.state === 'swapped'));
