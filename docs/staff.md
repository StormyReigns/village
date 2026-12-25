# The Staff room

**Status:** First version live 2026-11-22 (Matt ran `20261205000000_staff_room.sql`) ·
**Code:** `src/app/staff/page.tsx`, `src/components/staff/StaffRoom.tsx` · **Database:**
`supabase/migrations/20261205000000_staff_room.sql`, tested in `supabase/tests/staff-check.mjs`; reports:
`20261227000000_reports_reach_staff.sql`, tested in `reports-check.mjs` and `e2e/reports.spec.ts`

One shared place for the village's own staff (see "Who's staff"), at `/staff`, linked from the account menu (your avatar, top right).

## What it's for

Matt (2026-11-22): staff share a hub, centered on a chat, that shows recent updates across all apps,
recent changes by moderators, and general moderator chat and coordination. Like the Workshop's three
panels, left to right: **mod tools, site stats and navigation** (expected to grow), **the staff chat**,
**the site feed**.

### The moment

A moderator opens it at the start of a session, or when pinged: "what happened since I was last here, is
anything waiting for me, and is anyone asking for help?" Done looks like: they've seen what's new, picked up
what's theirs, and answered anyone who asked. A few minutes, usually on a computer; on a phone, one panel at
a time with the chat first.

## What staff see

- **On top, open reports** in red, when there are any (see Reports).
- **Left, tools:** "Needs you": each game with Drafts waiting, flags and Notice Board items, each
  opening that Workshop. "The village": villagers (new this week), active this week, games live and being
  built, entries published this week. "Go to": every game's Workshop and app, Start a game, Town Hall.
- **Middle, the staff chat:** only staff can read or write it. Replies, links, taking back your own message
  (a Village-wide moderator or the Founder can take back any), 20 messages a minute at most, live.
- **Right, the site feed:** newest first, filterable (Everything, Changes, Moderators, Reports, Games and
  Builders), "Older" pages back. Each line says who did what, in which game, and links to it:
  - changes in the apps: entries published, removed, brought back;
  - moderator actions: Drafts declined or hidden, chat messages hidden, flags handled;
  - reports: flags and "Was this right?" reports as they come in;
  - new games and Builders: games started and launched, a villager's first Draft.

## Reports

Matt, 2026-12-24: he reported a message as "Rude or hurtful" and nothing reached him; the only trace was a feed line that opened
the Workshop. Every report from a player is urgent for staff, not only the serious kinds.

- **Who's told:** that game's moderators, every Village-wide moderator and the Founder. For the site forum and Village talk, the
  last two. Each gets an inbox notice (`report_new`), and the header bubble counts it and turns red. In the inbox, the bell and
  "Chats" it stands in red. From "Chats", staff go to the Staff room; a game's moderator goes to that game's **Notice Board** in
  its Workshop (`?tab=notices`), where its open reports wait with Remove, Mark as spoiler and dismiss. Looking at the inbox doesn't clear it: opening the report does, or anyone handling it.
- **The block on top of the Staff room** (`OpenReports.tsx`, from `staff_reports()`): newest first, one row per reported thing,
  with the reasons, the message's first line, its path, when, and who reported. **Open**, or tapping the report itself, goes to the message; **Handled** and
  **Hide message** close every report on it, with an optional reason only staff see (`handle_report()`). Two taps each.
- **Open** (and the feed's line) lands on the message, scrolled to and highlighted, in a game or outside one, also when it's
  hidden: moderators see it marked "Removed". Everyone else gets "no longer available".
- **In its chat** a message with an open report has a red outline and "Reported · only moderators see this", for those who can
  act on it. "See the site as a villager" hides it, and the red number.
- **The person reported never learns who reported them.** The notice names nobody. A moderator who is reported isn't told, and
  doesn't see that report in the block, the feed, the counts or the table. A game's moderator sees no other game's reports.
- While Matt is the only Village-wide moderator, a report about Matt outside another moderator's game reaches nobody.

## Muting

From the review of 2026-12-24 (finding 3.1). Run by Matt 2026-12-24: `20261230100000_mutes.sql`, tested in
`review-fixes-check.mjs` and `e2e/reports.spec.ts`. Code: `src/components/staff/MuteControl.tsx`.

- **Where to find it:** "Mute" on an open report in the Staff room, and on a villager's profile, which also lists the mutes in
  force with Lift.
- **Where it counts:** one game (its moderators) or everywhere (a Village-wide moderator or the Founder). **How long:** 1, 7 or
  30 days, or until lifted. "Everywhere, until lifted" is the ban. Someone with a second Discord account can still come back.
- **What it stops:** posting, editing words, reacting, voting, Drafts, questions and answers, videos, Communities, tier lists,
  sharing a party and uploading pictures; everywhere also starting a game and changing their name. **What it doesn't:** reading,
  reporting, taking their own message away, and private ticks and party plans. It's checked on the tables, not the page.
- They're told when they try: until when, and the moderator's reason. Not who.
- Nobody mutes themselves, a Village-wide moderator or the Founder. A game's moderator can't lift or replace a mute the village
  set there. Every mute is kept, lifted or not. 60 an hour.

## New accounts

`20261231300000_safety_gaps.sql` (2026-12-24). An account is new for its first 2 days, unless its Discord account is over 30 days
old: a friend a Builder invites isn't slowed down, a throwaway is. Village-wide moderators never are. While new:
- 5 chat messages a minute and 60 an hour (10 a minute for everyone else).
- 60 Drafts a day (300 for everyone else); no limit of this kind in a game they moderate, or for batches.
- No "I'd use this" vote, so five throwaway accounts can't launch a game. The message says when they can.

Videos (3 a day in the first week) and starting games (one a day, everyone) have their own.

## What a game's moderator can touch

Anyone can start a game and so moderate it (`20261230000000_moderator_limits.sql`, run by Matt 2026-12-24). On messages: mark a
spoiler, hide, bring back. Never the words, pictures or author. Nobody but a Village-wide moderator or the Founder brings back
what one of them hid, or their own message someone else hid; what its author took away stays away. On questions: take one down.
The Staff room isn't theirs (see "Who's staff").

Not built yet: a message back to the reporter, and a log of moderators' actions.

## Who's staff

Village-wide moderators and the Founder (Matt, 2026-12-24: "Village-wide only"; `20261231100000_staff_village_wide.sql`, run
by Matt 2026-12-24).
Starting a game makes you its moderator, and that used to make you staff. A game's moderator keeps everything in their own game;
`/staff` shows them the way to its Notice Board. `is_staff()` decides, in the database, and also who sees the seed content.

## How the feed works

It's read from what the database already records (Drafts' decisions, `removed_by` on chat, flags, reports,
games' `created_by` and `launched_at`), so nothing new is logged and nothing in the apps changed. Things that
leave no trace yet don't appear: setups saved directly by a moderator, a game taken down, a poll ended early.

## Decisions

- 2026-11-22: open to every moderator; all four kinds of feed lines; named "Staff room" at `/staff` (Matt).
- 2026-12-24: Village-wide moderators and the Founder only; replaces "open to every moderator" (Matt).

## Later

- Moderator actions that leave no trace today (direct setup saves, take-downs, polls ended), via a small log.
- Unread marks on the staff chat, and a ping in the inbox for a reply.
- Per-game staff notes, handover ("I'm away this week"), and who's on.
