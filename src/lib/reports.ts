// Reports to the moderators (docs/staff.md, "Reports"): the reasons, and the Staff Room's open ones gathered by what
// they're about, since handling one closes them all. The rows come from staff_reports() in
// 20261227000000_reports_reach_staff.sql, which decides who sees what.

import { messagePath } from './links.ts';
import { sharedSheetPath } from './player-sheets.ts';

export type ReportReason = 'spam' | 'rude' | 'spoiler' | 'wrong' | 'other';
export const REASONS: { key: ReportReason; label: string }[] = [
  { key: 'spam', label: 'Spam' },
  { key: 'rude', label: 'Rude or hurtful' },
  { key: 'spoiler', label: 'Unmarked spoiler' },
  { key: 'wrong', label: 'Wrong or made up' },
  { key: 'other', label: 'Something else' },
];
export const reasonLabel = (key: unknown) => REASONS.find((r) => r.key === key)?.label ?? 'Something else';

/** One open report, as staff_reports() gives it. Who sent it is null for staff who can't act on it. */
export interface ReportRow {
  id: number; at: string; reason: string; note: string | null; game_id: string | null;
  reporter_id: string | null; reporter_name: string | null; can_act: boolean;
  message_id: number | null; draft_id: string | null; question_id: string | null; video_id: string | null; tier_placement_id: string | null; community_id: string | null; sheet_id?: string | null;
  body: string | null; spoiler: boolean; hidden: boolean; attachments: { path: string }[] | null; author_id: string | null; author_name: string | null;
  /** The reporter's answer to "Do you require an update?": null until they say. */
  wants_update?: boolean | null;
}
/** Everything reported about one thing, newest first; the first row speaks for it. */
export interface OpenReport { key: string; rows: ReportRow[] }

const aboutKey = (r: ReportRow) => [r.message_id, r.draft_id, r.question_id, r.video_id, r.tier_placement_id, r.community_id, r.sheet_id].map((x) => x ?? '').join('|');

export function gatherReports(rows: ReportRow[]): OpenReport[] {
  const found = new Map<string, OpenReport>();
  for (const r of [...rows].sort((a, b) => b.at.localeCompare(a.at))) {
    const key = aboutKey(r), had = found.get(key);
    if (had) had.rows.push(r); else found.set(key, { key, rows: [r] });
  }
  return [...found.values()];
}

/** What kind of thing was reported, in a word. */
export const reportedThing = (r: ReportRow) =>
  r.message_id ? 'message' : r.draft_id ? 'update' : r.question_id ? 'question' : r.video_id ? 'video' : r.tier_placement_id ? 'tier list reason' : r.sheet_id ? 'shared sheet' : 'community link';

/** A message's own link, in a game or outside one: its chat, opened at it. */
export const messageHref = (game: string | null, id: number) => (game ? messagePath(game, id) : `/forum?msg=${id}`);

/** A game's own reports, for its moderators: its Workshop's Notice Board. */
export const noticeBoardHref = (game: string) => `/g/${game}/workshop?tab=notices`;

/** Where "Open" goes: the message itself, the update in its Workshop, else the game's Workshop (its Notice Board). */
export function reportHref(r: Pick<ReportRow, 'game_id' | 'message_id' | 'draft_id' | 'sheet_id'>): string {
  if (r.message_id) return messageHref(r.game_id, r.message_id);
  if (!r.game_id) return '/staff';
  if (r.sheet_id) return sharedSheetPath(r.game_id, r.sheet_id);
  return `/g/${r.game_id}/workshop${r.draft_id ? `?draft=${r.draft_id}` : ''}`;
}
