# Backups: what's kept, what isn't, and how to get it back

Started 2026-12-31, the day after the database moved to Supabase's Pro plan. Bar 7 (reliability). Build 76 adds our own
copy; until it has run, the pictures have no backup at all.

## What Supabase keeps

- **A backup of the database every day**, the last 8 (seen 2026-12-31: 24 to 31 December). Dashboard: the village
  project, Database, Backups.
- They are the "physical" kind: **they can't be downloaded**. Supabase restores them for you, either over the live
  project (Scheduled backups, Restore) or into a new, second project (Restore to new project, a beta).
- **In a backup:** every table and its rows, the rules and functions, sign-in accounts.
- **Not in a backup: the files in Storage.** Entry pictures, chat pictures, map pictures and held pictures are kept
  nowhere else. The backup only has the list of them (546 on 2026-12-31). A picture deleted today is gone.
- Point-in-time recovery (any minute, not just midnight) is a paid extra, about $100 a month. Not switched on.

## The restore that was tried (2026-12-31)

Restore to new project, from the backup of 31 December 05:54 UTC, into a throwaway project named `village-restore-test`.

| | Result |
|---|---|
| Time from pressing Restore to a healthy project | under 7 minutes (06:03:50 to before 06:10:40 UTC) |
| Tables | all 68 there |
| Rows, checked against live | equal in every table counted: 17 profiles, 3 games, 2,343 cards, 3,834 revisions, 2,506 drafts, 688 chat messages, 728 reactions, 237 forum lines, 105 moderator log lines, 27 player marks |
| Sign-in accounts | 17, as live |
| Functions and rules | 257 functions and 108 rules in `public` |
| How fresh | newest revision 04:25 UTC, 89 minutes before the backup; the `made_by` column from that evening's migration was there |
| Pictures | not restored, as Supabase says |
| Cost | Supabase quoted $9.68 a month for the second project; it is billed only while it exists |

A new project made this way has **its own address and keys**. To make it the live site, Vercel's settings would have to
be pointed at it, sign-in with Discord set up again (its return address changes), and the pictures put back. Supabase
lists what needs doing by hand: Storage files and settings, sign-in settings and keys, extensions' settings.

## On the day something is lost

1. **Stop and tell Matt.** Nobody but Matt restores over the live project: it replaces everything written since that backup.
2. **One thing was deleted or changed by mistake** (an entry, a chat, a game's settings): don't restore the whole site.
   Restore the newest backup from before the mistake **into a new project**, copy the lost rows out of it, put them back
   on live as SQL Matt runs, then delete the new project. Entries also keep their own history (revisions are never
   deleted), so most mistakes there are undone from the Workshop without any backup.
3. **The whole database is damaged**: restore the last good backup over the live project from the dashboard. The site's
   address and keys stay the same. Everything since that backup is lost: up to a day.
4. **A picture is lost**: only our own copy has it (Build 76, `npm run backup:live`). Before that build has run, it is gone.
5. Afterwards: delete any throwaway project the same day (it is billed while it exists), and write what happened in
   `docs/build-log.md`.

## Our own copy (Build 76, not built yet)

One command takes the whole database and every picture into a dated folder on this PC, outside the repo; a second
restores it into a throwaway database here and checks the counts. Weekly, and before any migration that changes or
removes data. The copy holds people's accounts: it never goes into git, a chat, or a folder that syncs to the cloud.
