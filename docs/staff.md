# The Staff room

**Status:** First version live 2026-11-22 (Matt ran `20261205000000_staff_room.sql`) ·
**Code:** `src/app/staff/page.tsx`, `src/components/staff/StaffRoom.tsx` · **Database:**
`supabase/migrations/20261205000000_staff_room.sql`, tested in `supabase/tests/staff-check.mjs`; reports:
`20261227000000_reports_reach_staff.sql`, tested in `reports-check.mjs` and `e2e/reports.spec.ts`; the mod team, tags,
1-hour bans, the log and the message to the reporter (Build 51, 2026-12-26): `20270101000000_mod_team.sql` (run by Matt 2026-12-26),
tested in `mod-team-check.mjs`, `src/lib/mod-tags.test.ts`, `mod-log.test.ts` and `e2e/mods.spec.ts`; concerns (Build 52, 2026-12-28):
`20270105000000_concerns.sql` (run by Matt 2026-12-28), tested in `concerns-check.mjs`, `src/lib/concerns.test.ts` and `e2e/concerns.spec.ts`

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

- **On top, concerns** (see Concerns), then **open reports** in red, when there are any (see Reports), then **bans to review** (see 1-hour bans).
- **Left, tools:** "Needs you": each game with Drafts waiting, flags and Notice Board items, each
  opening that Workshop. "Trouble", for the ArchMods and the Admin, when something broke on the site (docs/errors.md). Under it, for the Admin only, a line when phone alerts aren't working, and why (docs/errors.md, "Is it working?"). "The village": villagers (new this week), active this week, games live and being
  built, entries published this week. "Mod team" (see The team). "Go to": every game's Workshop and app, Start a game, Town Hall.
- **Middle, the staff chat:** only staff can read or write it. Replies, links, taking back your own message
  (a Village-wide moderator or the Founder can take back any), 20 messages a minute at most, live.
- **Right, the site feed or the mod log** (a switch on top; on a phone, tabs of their own: Tools, Staff chat, Site feed, Mod log).
  **The site feed:** newest first, filterable (Everything, Changes, Moderators, Reports, Games and
  Builders), "Older" pages back. Each line says who did what, in which game, and links to it:
  - changes in the apps: entries published, removed, brought back;
  - moderator actions: Drafts declined or hidden, chat messages hidden, flags handled;
  - reports: flags and "Was this right?" reports as they come in;
  - new games and Builders: games started and launched, a villager's first Draft.

## Settings

Matt, 2026-12-28, after running into "10 videos an hour" himself: ArchMods and the Admin set how much each role can post, upload and vote,
for the whole village or for one game. `/staff/settings`, from "Settings" in the Staff room's tools, and from a game's Game settings in
its Workshop. Code: `src/components/staff/StaffSettings.tsx`, `src/lib/limits.ts`. Database: `20270104000000_limit_settings.sql`, tested in
`limit-settings-check.mjs` and `e2e/limits.spec.ts`. **Run by Matt 2026-12-28.**

- **The moment**: you just hit a limit, or someone is flooding a game. Find the one thing, change a number, go back. From the Staff
  room: Settings, the limit, the amount, Save (4 taps).
- **What can be set**: messages a minute and an hour, reactions, pictures, videos an hour and a day, suggestions, pasted sheets, games
  started, questions, answers, communities, votes. Votes and starting games are the same in every game.
- **Which video comes first** (2026-12-29): how much plays and votes here count against YouTube's numbers. One number each for the whole village,
  not one per role (`single`); a change reorders the videos at once (docs/blocks/videos.md, "Ranking").
- **Roles**: New accounts, Villagers, Starters, Game mods, ArchMods, Admin. A game mod or starter is one in their own game and a villager
  elsewhere; in what isn't about one game, they count as one everywhere. An account is new as under "New accounts" below; for videos,
  its first 7 days.
- **An amount** is a number up to 1000, Off, or No limit. No limit is only for Game mods, ArchMods and the Admin: anyone can make an account
  or start a game, so the others always keep a number (CLAUDE.md, safety rule 5).
- **Which one counts**: the game's own amount, else the village's, else the normal one. Once a game has an amount of its own for
  something, only what's done in that game counts toward it, for every role; the other games are counted together, without it.
- **Who**: ArchMods and the Admin. Only the Admin changes the Admin's own. Every change is in the mod log. 100 changes an hour.
- **Changed from before**: ArchMods and the Admin have no limit on videos. Everything else started at what it was.
- **Not here, on purpose**: reports (20 an hour, so reporting can't be switched off), and the caps on small things nobody sees: edits,
  follows, saves, pins, poll votes, tags of the mods.
- **To add a limit**: a row in `limit_kinds`, a line in `limit_hold` saying where it's counted, and a call to it where the thing is written.
  The screen shows it by itself.

## The team

Matt, 2026-12-26 (Build 51): "User safety comes first (firefighting), then site and app management and cleanup."

| | What they can do | Chosen by |
|---|---|---|
| **Admin** (Matt, the Founder) | everything an ArchMod can, and choosing ArchMods | |
| **ArchMod** (a `moderators` row without a game; "Village-wide moderator" in older notes) | every mod tool in every game; reviews bans; chooses game mods | the Admin |
| **Game mod** (a row with a game and `appointed_at`) | their game's reports, messages and 1-hour bans; the Staff room | ArchMods and the Admin |
| **Starter** (a row with a game, no `appointed_at`) | someone who started a game: its messages, Drafts and 1-hour bans; sees what was reported, not the reports; not the Staff room | starting the game |

- **Where:** "Mod team" in the Staff room's tools (`ModTeam.tsx`): find someone by name, choose what they look after. A starter
  has "Make a mod". They're told in their inbox (`mod_added`). Removing asks once more. 30 changes an hour.
- A game mod in the Staff room reads the staff chat, the log and every open report. Another game's says neither who reported nor
  the note, and has nothing to press.
- `staff_team()`, `appoint_moderator()`, `remove_moderator()`. Nobody writes to `moderators` directly.

## Calling the mods

- **"@" alone in any chat** offers the mods first: this game's, the ArchMods, then each other game's; where there's no game, the
  ArchMods lead. People in the chat follow. Typing a game's name or short name narrows it. From 3 letters the mods stay on top;
  under that, people do, so "@an" and Enter is Ana.
- A game's tag is its first short name no other game uses ("@oot-mods", "@fe-mods": `aliases`), else its address (`modLabel`).
- **"@mods" and "@moderators"** typed by hand are this game's mods; with no game, the ArchMods. Typed into an old message while
  editing, they're only words: an edit tells nobody.
- It's a code in the message (`<@mods:game>`, `<@archmods>`, src/lib/refs.ts). The database tells everyone in the group, except the
  writer: the bubble's number, "Tagged" and the inbox ("Kestrel called the mods"). A game nobody else moderates reaches the ArchMods
  and the Admin, so a call never goes unheard.
- 3 groups a message at most; 10 such messages an hour for anyone who isn't staff. Nobody may take a name ending in "mods".

## Reports

Matt, 2026-12-24: he reported a message as "Rude or hurtful" and nothing reached him; the only trace was a feed line that opened
the Workshop. Every report from a player is urgent for staff, not only the serious kinds.

- **Who reads and closes a report** (2026-12-31, `20270121000000_who_closes_reports.sql`): the Admin, the ArchMods, and the mods chosen
  for that game. One rule, `may_close_report(game)` in the database and `mayDecide` in the app, used by the table, the Staff room, the feed
  and the log. A report stays open until one of them closes it, also when the thing it's about is hidden, published or taken down by
  someone else.
- **Someone who started a game** and wasn't chosen as its mod sees on its Notice Board "A message here was reported", with Remove
  message and Mark as spoiler (or the button that takes down a Draft, question, video, tier list reason or listing). Never who
  reported it, why, or how many (`reported_here(game)`). What they hide leaves their board and still waits for staff. Making them
  a mod in "Mod team" gives them the rest.
- **Who's told:** the same people: that game's chosen mods, every ArchMod and the Admin. For the site forum and Village talk, the
  last two. Each gets an inbox notice (`report_new`), and the header bubble counts it and turns red. In the inbox, the bell and
  "Chats" it stands in red. From "Chats", staff go to the Staff room. A game's open reports also wait on its **Notice Board** in
  its Workshop (`?tab=notices`), with Remove, Mark as spoiler and dismiss. Looking at the inbox doesn't clear it: opening the report does, or anyone handling it.
- **The block on top of the Staff room** (`OpenReports.tsx`, from `staff_reports()`): newest first, one row per reported thing,
  with the reasons, the message's first line, its path, when, and who reported. **Open**, or tapping the report itself, goes to the message; **Handled** and
  **Hide message** close every report on it, with an optional reason only staff see (`handle_report()`). Two taps each.
- **Open** (and the feed's line) lands on the message, scrolled to and highlighted, in a game or outside one, also when it's
  hidden: moderators see it marked "Removed". Everyone else gets "no longer available".
- **In its chat** a message with an open report has a red outline and "Reported · only moderators see this", for that game's
  moderators. "See the site as a villager" hides it, and the red number.
- **The person reported never learns who reported them.** The notice names nobody. A moderator who is reported isn't told, and
  doesn't see that report in the block, the feed, the counts or the table. A game's moderator sees no other game's reports.
- While Matt is the only Village-wide moderator, a report about Matt outside another moderator's game reaches nobody.

### Serious reports

2027-01-01, `20270128000000_serious_reports.sql`. Four reasons stand apart in every report list, under "Serious": **Threat or harassment**, **Someone may
hurt themselves**, **A child's safety** and **Private information**.

- **Only the ArchMods and the Admin** are told, read them and close them. A game's mods and its starter don't see that there is one. One about an ArchMod goes to the
  others, never to that person.
- **First, always:** they stand on top of the Staff room's reports with a red "Urgent", whatever their age, and the inbox says "Urgent report".
- **A child's safety and Private information hide the message at once** when the villager who reports it has votes that count, or is trusted there ("Levels"; 2027-01-02, `20270202000000_whose_report_hides.sql`).
  From anyone else the report is just as urgent, first in the list and told in Discord, and the message stays: the Staff room says "Still in its chat", with **Hide message** beside it. The form says "may be hidden" to everyone.
  How long an account has been here doesn't matter. Checked by `whose-report-hides-check.mjs`.
- **A message that waits** is out of sight until staff decide: "Bring it back" or "Keep it hidden", two taps each. Its author reads in
  their inbox that it's being looked at, and then what was decided; never who reported it or why. One villager's reports hide 5 messages a day at most (later ones
  still reach staff), and a message staff have decided about isn't hidden again by a new report.
- **A waiting message's pictures** open behind a tap, for whoever decides. They come back with the message, or stay put away with it (`src/lib/put-away.ts`).
- **Someone may hurt themselves** shows one line with where to get help, before and after sending. It's `HELP_LINE` in `src/lib/reports.ts`: **the words and the service
  it names are Matt's to choose**, and what's there now is a stand-in.
- The tone is serious, quiet and quick, and calm for whoever's message it is.
- **Told in Discord too** (Build 88, 2027-01-01, `20270201000000_trouble.sql`), so one doesn't wait until somebody opens the Staff room: "A serious report is waiting: **Threat or harassment** · (the Staff
  room)". Only that it waits, the reason and the link: never the words, a name, a picture, the game or who sent it. Several at once are one line. Each is told once; one that Discord didn't take, or whose
  sender was gone too soon, is told by the timer, every 10 minutes. 20 messages an hour at most, and the rest come with the next. A report about the Admin isn't told there, since the channel is theirs: the ArchMods have
  it in the inbox. **Code:** `serious.ts`, `serious-server.ts`, `call-staff.ts`, `/api/serious`.
  **To turn it on** (Matt): the three steps in docs/errors.md, with the name `REPORTS_DISCORD_WEBHOOK`. The Staff room is where Matt reads alerts; Discord only pushes them to his phone (Matt, 2027-01-01). So the errors channel's own webhook link serves, as long as nobody but Matt is in that channel (an ArchMod who read there of a report they can't find in the Staff room would know it's about them); give reports a channel of their own only if errors start to bury them. Set that channel's
  notifications to **All messages**. If it stops working, the Staff room tells the Admin (docs/errors.md, "Is it working?"). When it starts, the serious reports already open are told in one line.

### Without an account

Build 86, 2027-01-01, Matt's pick 3B. `20270131000000_visitor_reports.sql`: until it's run, the form says it couldn't be sent and keeps what was written.

- Signed out, a message's menu has **Report**. It opens `/concern?message=<number>` with the message in it: what's wrong (Mean or hateful, Spam, A spoiler, Private
  details, Something else), anything to add, and an email if they'd like to hear back. Messages only. **Taps**: hold, Report, the reason, Send: 4.
- **The same way in as the rights form**: Cloudflare's check, then the site's server (`/api/report`), the only one that may write it (`send_visitor_report`).
  A day: 5 from a device, 20 from an address, 200 checked ones in all, 50 more from people nobody could check. "Private details" at most 40 of those (30 and 10), because they
  stand above villagers' ordinary reports. A message with 3 open ones takes no more
  (private details counted apart, and one with an email always comes through), and villagers' reports always stand above visitors'.
- **It reaches the same staff as any report**, marked "Reported without an account". "Private details" goes to the ArchMods and the Admin, first. **It never hides a message by
  itself**: only the report of a villager staff know does. The email shows to the ArchMods and the Admin only; answering it is by hand.
  It's deleted 14 days after the report closes, with the scrambled number of the device (`forget_visitors`, each night).

### Reporting a person

- **Their name, username or picture**: "Report" on their profile, or "Their name or picture" in the report form of any of their messages. It goes to the ArchMods and the
  Admin, with the name they had at that moment.
- **Taps**, from a message: hold, Report, the reason, Send: 4, the same as any report. From a profile: Report, the reason, Send: 3.
- Staff answer with **Reset name** ("Names", below) or Handled. A reset from the report closes it.

## Concerns

Matt, 2026-12-26: Village is a fan site full of community uploads, so a rights holder or a player must be able to raise a rights or legal
issue easily, and staff must be able to act fast without destroying anyone's work. Calm and fair to all three. **Apart from reports.**

**Raising one**
- **Quick, signed in:** "Report a concern" in the press-and-hold or "…" menu of a message with pictures (a poll's too), of an entry, and of a Block with
  a map; under a big picture in a chat or a guide; and on a villager's page about their picture. 2 taps from a message, 3 when it has several
  pictures (it asks which). It's sent with the tap; why (This is my work, Copyrighted art, Personal info, Other) is one more, and optional.
  An entry with no picture of ours is about its words: staff see it, nothing blurs. 20 an hour.
- **The full form**, `/concern`, for anyone, signed out too: from the front page's foot, or filled in from the picture. Signed out, "Report a concern" goes
  there. Name, email, what's theirs, where it shows, and a tick under the legal statement. **The statement is Matt's to write**:
  `RIGHTS_STATEMENT` in `src/lib/concerns.ts`. Each form keeps the words it was sent under.
- **Without an account, a check that a person is here** (2026-12-31): Cloudflare Turnstile, above Send; most people only see its tick. The site's server
  (`/api/concern`, `src/lib/human-check.ts`) asks Cloudflare about it, then gives the form to the database with its own key (`send_rights_form`).
  A check that didn't go through sends nothing, and says so. When Cloudflare can't be asked, or the two settings (`.env.example`) aren't there, the form
  still reaches staff but blurs nothing by itself. Signed in there's no check and nothing from Cloudflare, and the browser sends the form as before.
- **The form's limits a day:** 5 per device or account, 20 per internet address (kept only as a scrambled number), 200 from checked visitors, 50 from ones
  who couldn't be checked; and 3 instant blurs per address or account, 30 for the whole site. A form past those last two waits for staff, unblurred.

**The blur**
- **For whoever raised it, at once**, with "You reported this · Undo". It stays blurred for them until they undo it, whatever staff decide.
- **For everyone**, "Under review", when a full form comes in, when staff tap **Blur for everyone** in the same menu, or when enough different accounts raise
  it: 3, in Settings ("concern_blur"). Only people whose votes count are counted ("Levels"), never the uploader.
- **Restored stays** (2026-12-31): a picture staff put back isn't blurred again by a form or a count, only by staff. They still get each new concern
  (`concern_pictures.cleared_at`; `20270125000000_rights_form.sql`, checked by `rights-form-check.mjs`).
- A picture keeps its size. It's one stylesheet over every picture on the site (`pictureCss`), so no place can be forgotten; share pictures show the symbol
  instead. The list of pictures (`/api/pictures-out`) says nothing of who or why.
- **Its limits:** a blurred picture can still be opened by someone who has its direct address, until it's removed or swapped. Shrunk copies already made can
  stay in a cache up to 31 days, share pictures up to a day.

**Deciding**
- **Who:** a game's chosen mods in their game, ArchMods and the Admin anywhere. There is no "trusted builder" in the code, so blurring is mods only.
  Nobody decides about their own picture but the Admin, who then isn't told who raised it.
- **On top of the Staff room** (`src/components/staff/Concerns.tsx`), one row per picture, covered until tapped. One tap each: **Restore** ("Keep it" when it was never
  blurred for everyone), **Remove** (the picture is gone, its file kept in a private place, `held-pictures`), **Swap for placeholder** (the same, with a picture icon in its place).
- **Nothing is destroyed.** "Concerns decided" under Tools changes any of them later, and tries again if a file didn't move. A picture under review can't be
  deleted by its uploader either. How long to keep what's removed is Matt's to decide; until then, for good.
- Only ArchMods and the Admin see a rights holder's name and email.
- **The uploader** gets a calm inbox note when it's blurred for everyone (which picture, that staff are looking, that nothing is deleted), and one when
  it's decided. Never who raised it.
- Every step is in the mod log. A concern nobody on staff acted on has no name on its line.

**Not built:** a way to write to whoever sent the form (staff use their email), and a menu on game covers (use the form).

## Muting

From the review of 2026-12-24 (finding 3.1); from 2026-12-26 for ArchMods and the Admin only, since a game's mod has the 1-hour ban. Run by Matt 2026-12-24: `20261230100000_mutes.sql`, tested in
`review-fixes-check.mjs` and `e2e/reports.spec.ts`. Code: `src/components/staff/MuteControl.tsx`.

- **Where to find it:** "Ban or mute" on an open report in the Staff room, and on a villager's profile, which also lists the mutes in
  force with Lift.
- **Where it counts:** one game or everywhere. **How long:** 1 hour (a ban, below), 1, 7 or
  30 days, or until lifted. "Everywhere, until lifted" is the ban. Someone with a second Discord account can still come back.
- **What it stops:** posting, editing words, reacting, voting, Drafts, questions and answers, videos, Communities, tier lists,
  sharing a party and uploading pictures; everywhere also starting a game and changing their name. **What it doesn't:** reading,
  reporting, taking their own message away, and private ticks and party plans. It's checked on the tables, not the page.
- They're told when they try: until when, and the moderator's reason. Not who.
- Nobody mutes themselves, a Village-wide moderator or the Founder. A game's moderator can't lift or replace a mute the village
  set there. Every mute is kept, lifted or not. 60 an hour.

## 1-hour bans

For something that can't wait. A game's mod bans in their game; ArchMods and the Admin anywhere. It stops what a mute stops.

- **Where to find it:** "Ban for 1 hour" in a message's menu, on an open report, and on a profile. It asks why; the person reads it.
- **Every one opens a review**: ArchMods and the Admin get it in their inbox (`ban_review`), and it waits on top of the Staff room
  (`BansToReview.tsx`), also once the hour is over. **Extend** (1, 7 or 30 days, or until lifted, counted from now), **Keep** (it
  ends after its hour) or **Retract** (it ends now and is marked as a mistake), with an optional reason for staff.
- Not on someone already banned or muted there, and not again for a day by that game's mods after a retract there. Nobody bans
  themselves, an ArchMod or the Admin.
- `ban_villager()`, `staff_bans()`, `review_ban()`. A game's mod sees the reviews and can't decide them.

## The mod log

Every moderator's action: who, what, to whom, when, and why if they said (`ModLog.tsx`, words in `src/lib/mod-log.ts`, from
`staff_log()`). By game, 50 at a time. Staff only.

- One trigger (`log_mod_action`) on each table a moderator acts on writes it, so an action is logged however it's made: messages,
  Drafts, batches, reports, questions, videos, communities, pins, best answers, topics, Pages, Blocks, a game's settings and status,
  Discord, creator notes, bans, mutes and the team. A failed log line never stops the action.
- It starts on 2026-12-26; nothing older is in it. What someone does to their own things isn't logged. Changes to the same Block
  within 10 minutes are one line.
- A ban, mute or report about a member of staff is left out of the log they see.
- Another action needs its words in `LOG_WORDS`; `mod-log.test.ts` fails without them.

## The message to the reporter

- Everyone who reports gets "Your report was sent" in their inbox (`report_sent`), with "Do you require an update from the staff
  team?" and **Yes** and **No** (`ReportAnswer.tsx`, `answer_report()`). They can change it.
- The answer shows on the report in the Staff room, and a Yes on its line in the log. The person reported never sees any of it.
- **Not built:** sending the update. Staff write to them in the forum for now.

## Levels

`20270127000000_votes_that_count.sql` (Build 81a). **A vote counts once the voter has a change in an app that someone else let in.** Anyone may vote
before that; the vote is kept, and counts from the day they have one. The votes of chosen moderators, ArchMods and the Admin always count.

- **A change counts** when a chosen moderator of that game, an ArchMod or the Admin published it, and they didn't write it. Someone who only started the
  game can publish as before, but it doesn't make a change count. A sheet that's undone stops counting.
- **A change a moderator puts back stops counting too**, and so do the votes that rested on it: putting an entry back to an earlier version takes out every change
  made after that version, by anyone; bringing back a removed entry or Block takes out the removal. Bring the change back and it counts again. An ordinary later change, or an
  approved removal, takes nothing from the changes before it. A game that has launched stays launched. The list is `counted_changes`, kept by a trigger;
  `rebuild_counted_changes()` makes it again from history.
- **What reads it**: whose report can hide a message ("Serious reports"), launching a game (5 votes that count; looked at again when a voter's first change counts and when one is chosen as a moderator), blurring a picture by itself (3 people whose votes count), the Standouts order, and which
  updates a moderator sees first (5 that count, more for than against). Nothing is published by votes.
- **Who sees what**: a moderator reads both numbers beside the vote buttons, "3 right · 1 wrong · 2 more don't count yet". Players see what they saw before.
- **Trusted** (`level_marks`): given and taken by hand, by a game's chosen moderators in their game and by ArchMods and the Admin anywhere. 30 a day, logged,
  never to yourself, never by someone who only started the game. It ends "new" for that person where it was given: in that game, or everywhere. It doesn't make their votes count by itself, but their serious reports hide a message there. No button
  yet: what it's called and where it shows is Build 81d.
- `level_of(person, game)`: admin, archmod, mod, trusted, builder, villager or new. Internal. These are the database's words, not titles.
- Checked by `votes-that-count-check.mjs`.

## New accounts

An account is new for its first 2 days, until it has a change that counts or someone trusts it (in one game: there only). How old its Discord account is doesn't matter (from
Build 81a). Village-wide moderators never are. While new:
- 5 chat messages a minute and 60 an hour (10 a minute for everyone else).
- 60 Drafts a day (300 for everyone else); no limit of this kind in a game they moderate, or for batches.
- These two are the normal amounts; staff can change them (see Settings).

Videos (3 a day in the first week) and starting games (one a day, everyone) have their own.

## Names

One name each (Matt, 2026-12-31: no shared display names; `20270124000000_one_name_each.sql`). Chats show a villager's name, so a name is one person's.

- **Compared as they look** (`name_key`): capitals, accents, spaces, signs, emoji and look-alike letters of other alphabets don't make a name different, so "Léna!" and "Lena"
  are one. Other alphabets are otherwise left as they are. Nobody takes someone's name or username as their name, or someone's name as their username.
- **A name needs a letter or a number** in it, 1 to 40 characters. 10 changes a week.
- **Names from before stay** until changed, also when two people share one. The migration's readout counts them, and a line above it lists them by account.
- **Someone new** whose Discord name is taken gets the next free number ("Alex 2"). A name that can't be used is left out, and they join as their username. A name never
  stops anyone from joining.
- **The form** on your profile starts with the name and username you have, so either can change alone (2027-01-01): "Alex 2" changes the name and keeps
  the username they were given. Only what changed is sent.
- **The team's names:** an ArchMod's or the Admin's name is refused alone or beside a staff word ("Matt Admin"), and staff words alone, numbered or not. "Matthew" and "Matt 2" are fine.
- **Staff can reset a name** (`reset_name`, 2027-01-01): an ArchMod or the Admin, from the profile or a report about the person, picks Name, Username or both and says why. The
  person becomes "Villager" with the next free number, reads the reason in their inbox, and can pick another after 7 days. An ArchMod's only by the Admin; nobody's own, and never the
  Admin's. It's in the mod log; the name they had is shown there to ArchMods and the Admin only.
- **On your own screens** your name is the one others see, never what Discord calls you.
- Tests: `supabase/tests/one-name-each-check.mjs`, `e2e/names.spec.ts`; the reset: `supabase/tests/serious-reports-check.mjs`, `e2e/reports.spec.ts`.

## Taking a game down

An ArchMod or the Admin can take any game down, launched or not, and put it back (2026-12-31, `20270122000000_take_a_game_down.sql`).

- **In the Staff room**, on the game's row under "Go to": the crossed-out eye, why, **Take it down**. 2 taps and the reason, from Tools (one more
  tap on a phone, to open Tools). A game that's down says "taken down" and has **Put it back** there, the same way; its own pages are gone, so this is
  the only place. A game that hasn't launched also has "Take it down" on its launch card. Both use `GameDown.tsx`.
- **Down**, it's off the front page and every list, its app, Workshop and forum don't open, its chats are closed and search leaves them out.
  Its moderators and the ArchMods can still read its data, but nobody posts in its chats.
- **On a builder's profile** (2027-01-01) their updates there keep their title, with no link and no game named. What's live counts only games that are
  here, and a suggestion waiting there shows on their own page only. Credit from others stays.
- **Nothing is deleted.** It comes back with the status it had (`games.status_before`), and everything in it as it was.
- **Why** is 3 to 300 characters, in the mod log, for staff only.
- The site shows only the games the database gives a visitor. `src/data/games.ts` fills in only when the database can't be read, for a minute or so.
- Tests: `supabase/tests/take-a-game-down-check.mjs`, `e2e/mods.spec.ts`.

## What a game's moderator can touch

Anyone can start a game and so moderate it (`20261230000000_moderator_limits.sql`, run by Matt 2026-12-24). On messages: mark a
spoiler, hide, bring back. Never the words, pictures or author. Nobody but a Village-wide moderator or the Founder brings back
what one of them hid, or their own message someone else hid; what its author took away stays away. On questions: take one down.
The Staff room isn't theirs until an ArchMod or the Admin chooses them (see "The team").

## Who's staff

The Admin, the ArchMods and the game mods they chose (Matt, 2026-12-26: "All reports go to the Staff Room for all mods").
Starting a game makes you its moderator, not staff. A starter keeps their tools in their own game;
`/staff` shows them the way to its Notice Board. `is_staff()` decides, in the database, and also who sees the seed content.

## How the feed works

It's read from what the database already records (Drafts' decisions, `removed_by` on chat, flags, reports,
games' `created_by` and `launched_at`), so nothing new is logged and nothing in the apps changed. Things that
leave no trace there (setups saved directly by a moderator, a poll ended early) are in the mod log.

## Decisions

- 2026-11-22: open to every moderator; all four kinds of feed lines; named "Staff room" at `/staff` (Matt).
- 2026-12-24: Village-wide moderators and the Founder only; replaces "open to every moderator" (Matt).
- 2026-12-26: Admin, ArchMods and game mods chosen by hand; replaces "Village-wide moderators and the Founder only" (Matt).

## Later

- Sending a reporter the update they asked for, from the report.
- Unread marks on the staff chat, and a ping in the inbox for a reply.
- Per-game staff notes, handover ("I'm away this week"), and who's on.
