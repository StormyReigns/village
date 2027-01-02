// Reports to the moderators (docs/staff.md, "Reports"): the reasons, and the Staff Room's open ones gathered by what
// they're about, since handling one closes them all. The rows come from staff_reports() in
// 20261227000000_reports_reach_staff.sql, which decides who sees what.

import { messagePath } from './links.ts';
import { sharedSheetPath } from './player-sheets.ts';

export type ReportReason = 'spam' | 'rude' | 'spoiler' | 'wrong' | 'other' | SeriousReason;
export type SeriousReason = 'threat' | 'self_harm' | 'child' | 'private';
type Choice = { key: ReportReason; label: string };
export const REASONS: Choice[] = [
  { key: 'spam', label: 'Spam' },
  { key: 'rude', label: 'Rude or hurtful' },
  { key: 'spoiler', label: 'Unmarked spoiler' },
  { key: 'wrong', label: 'Wrong or made up' },
  { key: 'other', label: 'Something else' },
];
/** These go to the ArchMods and the Admin only, and come first (20270128000000_serious_reports.sql). */
export const SERIOUS: Choice[] = [
  { key: 'threat', label: 'Threat or harassment' },
  { key: 'self_harm', label: 'Someone may hurt themselves' },
  { key: 'child', label: 'A child’s safety' },
  { key: 'private', label: 'Private information' },
];
/** What can be wrong with a villager's name, username or picture. */
export const PERSON_REASONS: Choice[] = [
  { key: 'rude', label: 'Rude or hurtful' },
  { key: 'wrong', label: 'Pretends to be someone else' },
  { key: 'spam', label: 'Spam or an advert' },
  { key: 'other', label: 'Something else' },
];
/** What someone without an account can pick (src/components/concern/MessageReport.tsx). */
export const VISITOR_REASONS: Choice[] = [
  { key: 'rude', label: 'Mean or hateful' },
  { key: 'spam', label: 'Spam' },
  { key: 'spoiler', label: 'A spoiler' },
  { key: 'private', label: 'Private details' },
  { key: 'other', label: 'Something else' },
];
export const isSerious = (key: unknown) => SERIOUS.some((r) => r.key === key);
/** A message reported for one of these waits out of sight until staff decide, when a villager we know reports it (20270202000000_whose_report_hides.sql). */
export const holdsMessage = (key: unknown) => key === 'child' || key === 'private';
/** Shown to whoever reports that someone may hurt themselves. Matt's to write, with the service it names (docs/staff.md, "Serious reports"). */
export const HELP_LINE = 'If someone is in danger right now, call your local emergency number first. It’s faster than we are.';
export const reasonLabel = (key: unknown, person = false) => [...(person ? PERSON_REASONS : REASONS), ...SERIOUS].find((r) => r.key === key)?.label ?? 'Something else';

/** What happens to a serious report, said before it's sent. Null for the everyday ones. */
export const seriousNote = (key: unknown, message = false) => (!isSerious(key) ? null
  : `Only the people who run the village see this one, and it comes first.${message && holdsMessage(key) ? ' The message may be hidden until they’ve read it.' : ''}`);
/** The thank-you where one tap sends the report. */
export const reportThanks = (key: unknown) => (key === 'self_harm' ? `Thanks. It went straight to the people who run the village. ${HELP_LINE}`
  : isSerious(key) ? 'Thanks. It went straight to the people who run the village.' : 'Thanks. A moderator will take a look.');

/** One open report, as staff_reports() gives it. Who sent it is null for staff who can't act on it. */
export interface ReportRow {
  id: number; at: string; reason: string; note: string | null; game_id: string | null;
  reporter_id: string | null; reporter_name: string | null; can_act: boolean;
  message_id: number | null; draft_id: string | null; question_id: string | null; video_id: string | null; tier_placement_id: string | null; community_id: string | null; sheet_id?: string | null;
  body: string | null; spoiler: boolean; hidden: boolean; attachments: { path: string }[] | null; author_id: string | null; author_name: string | null;
  /** The reporter's answer to "Do you require an update?": null until they say. */
  wants_update?: boolean | null;
  /** A reported villager: body is what they were called when reported. */
  profile_id?: string | null; author_username?: string | null;
  /** Sent without an account (20270131000000_visitor_reports.sql), and where to answer, for the people who run the village. */
  visitor?: boolean; contact_email?: string | null;
  /** One of the four serious reasons; a message that waits out of sight for staff. */
  urgent?: boolean; held?: boolean;
}
/** Everything reported about one thing, serious ones first, those sent without an account last, then newest; the first row speaks for it. */
export interface OpenReport { key: string; rows: ReportRow[] }

const aboutKey = (r: ReportRow) => [r.message_id, r.draft_id, r.question_id, r.video_id, r.tier_placement_id, r.community_id, r.sheet_id, r.profile_id].map((x) => x ?? '').join('|');

export function gatherReports(rows: ReportRow[]): OpenReport[] {
  const found = new Map<string, OpenReport>();
  // In one thing's reports too: closing goes by the first, and only a serious one closes them all.
  for (const r of [...rows].sort((a, b) => Number(b.urgent ?? false) - Number(a.urgent ?? false) || Number(a.visitor ?? false) - Number(b.visitor ?? false) || b.at.localeCompare(a.at))) {
    const key = aboutKey(r), had = found.get(key);
    if (had) had.rows.push(r); else found.set(key, { key, rows: [r] });
  }
  return [...found.values()];
}

/** What kind of thing was reported, in a word. */
export const reportedThing = (r: ReportRow) =>
  r.profile_id ? 'villager' : r.message_id ? 'message' : r.draft_id ? 'update' : r.question_id ? 'question' : r.video_id ? 'video' : r.tier_placement_id ? 'tier list reason' : r.sheet_id ? 'shared sheet' : 'community link';

/** A message's own link, in a game or outside one: its chat, opened at it. */
export const messageHref = (game: string | null, id: number) => (game ? messagePath(game, id) : `/forum?msg=${id}`);

/** A game's own reports, for its moderators: its Workshop's Notice Board. */
export const noticeBoardHref = (game: string) => `/g/${game}/workshop?tab=notices`;

/** Where "Open" goes: the message itself, the update in its Workshop, else the game's Workshop (its Notice Board). */
export function reportHref(r: Pick<ReportRow, 'game_id' | 'message_id' | 'draft_id' | 'sheet_id' | 'profile_id' | 'author_username'>): string {
  if (r.profile_id) return r.author_username ? `/u/${r.author_username}` : '/staff';
  if (r.message_id) return messageHref(r.game_id, r.message_id);
  if (!r.game_id) return '/staff';
  if (r.sheet_id) return sharedSheetPath(r.game_id, r.sheet_id);
  return `/g/${r.game_id}/workshop${r.draft_id ? `?draft=${r.draft_id}` : ''}`;
}
