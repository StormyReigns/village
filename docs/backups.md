# Backups: what's kept, what isn't, and how to get it back

Started 2026-12-31, the day after the database moved to Supabase's Pro plan. Bar 7 (reliability). Our own
copy, pictures included, was first taken and tried the same day (Build 76, below).

## What Supabase keeps

- **A backup of the database every day**, the last 8 (seen 2026-12-31: 24 to 31 December). Dashboard: the village
  project, Database, Backups.
- They are the "physical" kind: **they can't be downloaded**. Supabase restores them for you, either over the live
  project (Scheduled backups, Restore) or into a new, second project (Restore to new project, a beta).
- **In a backup:** every table and its rows, the rules and functions, sign-in accounts.
- **Not in a backup: the files in Storage.** Entry pictures, chat pictures, map pictures and held pictures are only in
  our own copy (below). The backup only has the list of them (546 on 2026-12-31). A picture added and deleted between two of our copies is gone.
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
4. **A picture is lost**: only our own copy has it. "Getting something back out of it", below.
5. Afterwards: delete any throwaway project the same day (it is billed while it exists), and write what happened in
   `docs/build-log.md`.

## Our own copy (Build 76)

The whole database, sign-in accounts included, and every picture, in a dated folder on this PC. Weekly, and before any migration that
changes or removes data. Outside 8am to 4pm, and not while another chat runs the full tests.

| To | Run | Takes |
|---|---|---|
| Take a copy | `npm run backup:live` | about 3 minutes |
| Prove the newest copy can be rebuilt from | `npm run backup:try` | about 20 seconds |
| The same for an older copy | `npm run backup:try -- <folder>` | |

Each ends in one word: **DONE** or **NOT DONE**, **PASS** or **FAIL**. Run the second after the first. Both need the database on this PC
running (`npm run db:start`), because `pg_dump` and `pg_restore` are in its container. Its own content is never touched.

- **Where**: `C:\Users\MHegl\village-backups\<date>-<time>`. `VILLAGE_BACKUPS` moves it. The newest 8 stay; older ones go once a new one
  is finished. A copy that fails halfway is removed and never counts.
- **It holds people's accounts** (Discord names, emails). It never goes into git, a chat, or a folder that syncs to the cloud. The command
  refuses a folder that git or OneDrive looks after.
- **Inside**: `database.dump`, `pictures/<bucket>/...`, `list.json` (every table with its rows, every bucket with its files and size) and
  `pictures.json` (each picture and its fingerprint).
- **It only reads live.** The rows are counted and the database copied as of the same moment, so the counts are exact on a busy site.
- **The try** restores into its own container, with no network (the copy holds the live site's timers, which post to Discord), compares every
  count, checks that each picture the restored database lists is in the copy's folder and unchanged, then removes the container.
- **Not in it**: settings kept in Supabase's dashboard (sign-in with Discord, keys, Storage's limits) and Vercel's settings.
- **It's on one PC.** If this PC's disk fails, only Supabase's own backups are left, without the pictures.

### The first one (2026-12-31)

| | |
|---|---|
| Size | 17.1 MB: database 2.6 MB, pictures 14.5 MB |
| Rows | 117 tables, 23,845 rows; all equal after the restore (68 tables are Village's own, the rest Supabase's: accounts, Storage, timers) |
| Sign-in accounts | 17 of 17 |
| Pictures | 546 of 546: guide-pictures 535, map-pictures 7, chat-images 4, held-pictures 0 |
| Time | copy 157 s, tried restore 18 s |

### Getting something back out of it

Not tried yet for real; ask the manager chat to do it, and Matt says yes to each write on live.

- **A picture**: its file is under `pictures/<bucket>/` with the path it had. Upload it to the same bucket and path (dashboard, Storage). The
  site finds it by its address, so nothing else changes.
- **A few rows**: `pg_restore --data-only --table=<name>` reads one table out of `database.dump`. Put them back as SQL Matt runs.
- **The whole site, with the Supabase project itself gone**: a new project already has its own accounts and Storage tables, so the copy can't be
  poured in as the try does. It would take care and some hours. While the project exists, use Supabase's own backup for the database (above)
  and this copy for the pictures.

### If it should run by itself

Not set up. A weekly Windows scheduled task would need: this PC on and Matt signed in to Windows; Docker Desktop running with the local
database started; a small starter file that runs `backup:live` then `backup:try` in the main folder and shows a Windows notice when either
fails. Without that notice, a task that stopped working would go unseen.
