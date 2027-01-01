// The Staff Room's log (docs/staff.md, "The mod log"): each thing a moderator did, in words. The lines are written by the
// database as it happens (log_mod_action and mod_note in 20270101000000_mod_team.sql) and read with staff_log().

import { concernReason } from './concerns.ts';
import { messageHref, reasonLabel } from './reports.ts';

export interface LogRow {
  id: number; at: string; actor: string | null; actor_name: string | null; action: string; game_id: string | null;
  target: string | null; target_name: string | null; message_id: number | null; draft_id: string | null;
  subject: string | null; reason: string | null; wants_update: boolean | null;
}

/** What each action says after the moderator's name: {who} is whom it was done to, {what} the thing's name. */
export const LOG_WORDS: Record<string, string> = {
  message_hidden: 'hid a message by {who}',
  message_restored: 'brought back a message by {who}',
  spoiler_marked: 'marked a message by {who} as a spoiler',
  spoiler_cleared: 'took the spoiler mark off a message by {who}',
  poll_ended: 'ended a poll by {who} early',
  entry_restored: 'brought back: {what}',
  entry_removed: 'removed an entry: {what}',
  entry_put_back: 'put back to an earlier version: {what}',
  draft_published: 'published {what}, by {who}',
  draft_declined: 'declined {what}, by {who}',
  draft_hidden: 'hid the update {what}, by {who}',
  draft_reopened: 'reopened {what}, by {who}',
  batch_published: 'published the batch {what}, by {who}',
  batch_undone: 'undid the batch {what}, by {who}',
  batch_declined: 'declined the batch {what}, by {who}',
  batch_hidden: 'hid the batch {what}, by {who}',
  report_handled: 'handled a report about {who}: {what}',
  report_dismissed: 'dismissed a report about {who}: {what}',
  question_merged: 'merged a question by {who} into another: {what}',
  question_removed: 'took down a question by {who}',
  question_reopened: 'reopened a question by {who}: {what}',
  video_removed: 'took down a video added by {who}',
  video_restored: 'put back a video added by {who}',
  video_pinned: 'put a video added by {who} first',
  video_unpinned: 'unpinned a video added by {who}',
  community_approved: 'approved the community {what}',
  community_declined: 'declined the community {what}',
  community_removed: 'took down the community {what}',
  tier_reason_removed: 'took down a tier list reason by {who}',
  sheet_hidden: 'took down the link to a sheet by {who}: {what}',
  post_pinned: 'pinned a post by {who}',
  post_unpinned: 'unpinned a post by {who}',
  best_answer_marked: 'marked the best answer, by {who}',
  best_answer_cleared: 'unmarked the best answer, by {who}',
  topic_added: 'added the topic {what}',
  game_taken_down: 'took down {what}',
  game_restored: 'put back {what}',
  game_launched: 'launched {what}',
  game_status_changed: 'changed the status of {what}',
  settings_changed: 'changed the game’s settings: {what}',
  limits_changed: 'changed a limit. {what}',
  page_added: 'added the Page {what}',
  page_removed: 'removed the Page {what}',
  page_renamed: 'renamed a Page: {what}',
  block_added: 'added the Block {what}',
  block_changed: 'changed the Block {what}',
  discord_connected: 'connected Discord',
  discord_changed: 'changed the Discord connection',
  discord_removed: 'disconnected Discord',
  creator_noted: 'added a note about the creator {what}',
  creator_note_cleared: 'cleared the note about the creator {what}',
  staff_message_removed: 'took back a staff chat message by {who}',
  archmod_added: 'made {who} an ArchMod',
  archmod_removed: 'removed {who} as an ArchMod',
  mod_added: 'made {who} a game mod',
  mod_removed: 'removed {who} as a game mod',
  level_given: 'marked {who} as trusted',
  level_taken: 'took the trusted mark off {who}',
  name_reset: 'reset the name of {who}: {what}',
  muted: 'muted {who}: {what}',
  mute_lifted: 'lifted the mute on {who}',
  banned: 'banned {who} for 1 hour',
  ban_extended: 'extended the ban on {who}: {what}',
  ban_kept: 'kept the 1-hour ban on {who}',
  ban_retracted: 'retracted the ban on {who}',
  // Concerns (docs/staff.md, "Concerns"). Those nobody on staff did stand by themselves: who raised one is never in the log.
  concern_raised: 'a concern was raised about {what}',
  concern_reason: 'a concern got its reason: {what}',
  concern_form: 'a rights holder sent the full form about {what}',
  concern_withdrawn: 'a concern was taken back about {what}',
  concern_blurred: 'blurred a picture by {who}: {what}',
  concern_restored: 'restored a picture by {who}: {what}',
  concern_removed: 'removed a picture by {who}: {what}',
  concern_swapped: 'swapped a picture by {who} for a placeholder: {what}',
  concern_closed: 'closed a concern about {what}',
};

/** Who did it, to start the line with. None for a concern no member of staff acted on: raised, taken back, or blurred by itself. */
export const logActor = (r: Pick<LogRow, 'action' | 'actor' | 'actor_name'>): string | null =>
  (r.action.startsWith('concern_') && !r.actor ? null : r.actor_name ?? 'Someone who left');
/** A line that starts without a name starts with a capital. */
export const upFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export interface LogPart { text: string; name?: boolean }

/** The line after the moderator's name, in parts: names stand out. */
export function logParts(r: Pick<LogRow, 'action' | 'target_name' | 'subject'>): LogPart[] {
  const what = r.action.startsWith('report_') ? reasonLabel(r.subject) : r.action === 'concern_reason' ? concernReason(r.subject) ?? 'Other' : r.subject ?? 'something';
  // One this copy of the site doesn't know yet still says something.
  const words = LOG_WORDS[r.action] ?? r.action.replaceAll('_', ' ');
  // The name somebody had is only for whoever runs the village.
  return (r.action === 'name_reset' && !r.subject ? words.replace(': {what}', '') : words).split(/(\{who\}|\{what\})/).filter(Boolean)
    .map((p) => (p === '{who}' ? { text: r.target_name ?? 'someone', name: true } : p === '{what}' ? { text: what, name: true } : { text: p }));
}

/** Where a line goes: the message, or the update in its Workshop. */
export const logHref = (r: Pick<LogRow, 'message_id' | 'draft_id' | 'game_id'>): string | undefined =>
  (r.message_id ? messageHref(r.game_id, r.message_id) : r.draft_id && r.game_id ? `/g/${r.game_id}/workshop?draft=${r.draft_id}` : undefined);

/** Bans, mutes and the team stand out from the everyday lines. */
export const aboutPeople = (action: string) => /^(ban|mute|mod_|archmod_|name_)/.test(action);
