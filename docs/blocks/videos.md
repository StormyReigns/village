# Videos (the first integration)

**Status:** Live, first version (2026-11-08): SQL applied; first two videos on Fortune's Weave · Guides · Recruit a unit · **Chat:** `Village · Block: Videos` · **Mockup:** none yet ·
**Code:** `src/lib/videos.ts` (reading YouTube links and start times,
ranking; plain and tested), `src/components/videos/` (`Videos.tsx`: the part in two sizes, the card, the row, Add a video; `useVideos.ts`: loading, voting, adding;
`VideoDock.tsx` and `dock.ts`: the one player that pops out to a corner),
`src/lib/youtube.ts` (asks YouTube, saves the answer), `src/lib/video-details.ts` (reads what was saved),
`src/app/api/videos/lookup` (a pasted link), `src/app/api/cron/videos` (the daily refresh) ·
**Database:** `supabase/migrations/20261108180000_videos.sql` (reviewed by the hub, run by Matt 2026-11-08);
`20270109000000_youtube_details.sql` (what YouTube says; run by Matt 2026-12-29); `20261219200000_video_tidy.sql` (plays, "mine's better", the new-account cap; run by Matt 2026-12-19). Tests:
`supabase/tests/videos-check.mjs`, `supabase/tests/youtube-check.mjs`, `e2e/videos.spec.ts`, and `node scripts/check-youtube.mjs`
(a built copy, the database here and a made-up YouTube, end to end).

Not a Block of its own: videos are a part that sits on whatever they're about, on any entry
(a character, an item, a guide, a place), sized to fit where they show (Matt, 2026-11-08).
Written up here with the Blocks because it's built like one.

## What it's for

Matt (2026-11-08): connect video guides, YouTube first, so the community's favorite rises to
the top and the people who made them are fully credited.

A guide tells you the plan; a video shows it done. Some things are much easier to see than to
read: where a hidden chest is, how a boss moves, which tile to stand on. Village never hosts
videos. It points to the best ones, plays them in YouTube's own player, and puts the creator's
name on every one, so their views, ads and subscribers stay theirs.

### The moments (from the intuitive-design steps)

| | Stuck: "show me" (primary) | Choosing: "which video?" | Sharing: "this one helped me" | Creator: "that's my video" |
|---|---|---|---|---|
| **Who** | Any player | Any player | A player who found a good video, or the creator | The person who made it |
| **Trigger** | Read the guide, still can't picture it; lost the fight again | There are several videos for the same fight | Just beat the fight with a video's help | Sees their video in Village, or a viewer tells them |
| **State** | Frustrated, wants to see it done, no patience for intros | Skeptical: is it good, is it still right? | Pleased, wants to pay it forward | Protective: credit, views, the right link |
| **What they know** | The fight or the place; the guide they're reading | Nothing about the creators | The video's link, maybe the moment that matters ("4:32") | Their channel |
| **Surroundings** | Phone propped by the TV, game paused or on the retry screen | Same | Phone or computer, game paused or done | A computer |
| **Done looks like** | Watched the 30 seconds that matter, back in the game | Picked the one most players said helped | Pasted the link, it's there with the creator's name | Their name and channel on it, views going to them |
| **Time** | Under 2 minutes, starting at the right moment | A glance | Under 30 seconds | A glance |

Real-world signal (general knowledge of how players use video guides, not a fresh study): the
usual complaints are 20-minute videos for one missing step, long intros and sponsor reads,
comments like "skip to 4:32" being the most liked thing under a video, videos that are out of
date after a patch, clickbait titles, and videos that were taken down. Players search by
situation ("chapter 9 hard mode", "how to get to the island"), the same way they ask for guides.

What this means for the design:
- **Videos sit where the question is.** Creators make videos about everything: a character's
  best build, where to find an item, how to beat a fight. So a video goes on the entry it's
  about, not in a separate list of videos, and a player finds it where they're already looking.
- **Sized to the moment.** Where watching is the point (a guide for a fight), the top video is a
  big card. Where it's extra (a character's or item's card), it's a small row. In lists and
  tiles it's only a play mark with a count.
- **Start at the moment.** A video can start at a time ("Starts at 4:32"); the link's own `t=`
  fills it in.
- **The best rises.** Players vote on whether a video helped; the list is sorted by votes, then
  plays, then newest (see "Many videos on one spot").
- **Credit on every video.** The channel name, picture and subscriber count in a bar across the top (with "Subscribe" at its right end), linking to the channel, its thumbnail and title,
  and "Watch on YouTube". It plays in YouTube's own player, so the creator gets the view.
- **Fast and private.** Only the thumbnail picture shows until a player taps play (YouTube's
  image server, which sets no cookies); the player loads only then, and it's YouTube's
  privacy-enhanced one (youtube-nocookie.com).
- **Adding takes a paste.** Paste a link, see the video with its creator, tap Add.

## What a player sees

Every entry can have videos. How big they show depends on where (Matt: "smaller thumbnail as
appropriate depending on when and where"):

| Where | How it shows |
|---|---|
| An open guide | The top video as a big card (below), then "+2 more" |
| A character's or item's card (and the entry panel) | A "Videos" part: the top video as a small row (a thumbnail about 120 px wide, the title, "by <channel>"), "+N more" and "Add a video". Tapping play opens the player full width in place |
| Lists, tiles, profile strips | Only a small play mark with the count, on entries that have videos |

- **On a guide**: under "In short", a "See it done" part with the top video as a card: its
  thumbnail with a play button, the title, "by <channel>" (a link to the channel), "Starts at
  4:32" when set, and "Helped 23 players" once it has 5 votes ("New" before that). Tapping play
  swaps the thumbnail for YouTube's player, in place, at 16:9, starting at the moment.
- **Under the card**: "This helped" and "Didn't help" (signed in, one vote each, changeable;
  your choice shows in yellow), a report flag, and "+2 more", which opens the rest in a sheet, best
  first. Then "Add a video".
- **A guide with no videos yet** (2026-11-16, from the Guides design review): no "See it done"
  part; "Add a video" sits under the guide (`addTo` on `Videos`), so a
  writers' prompt stays out of what players read mid-game.
- **Removing** (Matt, 2026-11-08):
  - **Players** report a video with the flag ("Wrong or out of date", "Unmarked spoiler", "Spam or
    off topic", "Rude or hurtful", "Something else"); it then says "Reported".
  - **Whoever added it** sees "Delete · 42 min left" for its first hour and can delete it
    themselves. After the hour it's "Request removal", which asks the moderators (a report with
    a note saying who's asking), then "Removal requested".
  - **Moderators** take any video down at any time, from the video (the bin) or from the Notice
    Board ("Take video down"). Taking it down closes its reports.
- **Pop out** (Matt, 2026-11-08): one video plays at a time, and it keeps playing while you read
  on. Scroll it off screen, open a dialog over it, close the entry panel or open another Page,
  and it moves to a corner and carries on. Tap "Pop out" under a playing video to send it there
  on purpose. The corner player has the title, Back (to its spot, or back to the Page it was on)
  and X; drag its bar to another corner (remembered on the device). On a phone it's a band the
  width of the screen, above the Pages bar or under the ink bar. Its spot on the entry says
  "Playing in the corner" with "Bring it back". Never smaller than 200 × 200, YouTube's minimum.
- **In the guide list** (later): a small play mark with the count on guides that have videos.
- **A video that's gone** (taken down, made private, or only allowed on YouTube) isn't shown, so
  the next one moves up. If YouTube can't be reached, the video says so, with "Watch on YouTube".

## Many videos on one spot

Matt (2026-12-19): a spot with 30 videos looks and loads like a spot with one. The best is up front, the rest a
tap away, and adding stays easy.

- **One up front.** Each spot shows one video: the one playing there, else the top one. "+N more" (when there are
  others) opens a sheet with the rest, best first, each a small row with its "This helped" / "Didn't help" and "⋯".
  The sheet is a step in the browser's history, so Back closes it. Playing one from the sheet closes it and plays
  that video up front, in the spot. Only the front video's thumbnail loads with the page; the rest load when the
  sheet opens. (A picture of the card, Copy as image, still shows them all.)
- **Tap to load.** Every video is YouTube's thumbnail with a play button and "Starts at 4:32"; the player
  (youtube-nocookie.com) loads only on a tap, from the start time. Unchanged from the first version.
- **Ranking.** Votes (helped minus didn't help), then plays, then newest (`rankVideos` in `src/lib/videos.ts`). This
  replaced Standouts for videos.
- **Plays.** A tap on a thumbnail counts one play, at most once per viewer per video per day (`video_plays`,
  `count_video_play`); a signed-out browser counts once per session (a random name kept for the session, nothing
  else). Nobody sees the count; it only breaks ties. A signed-out play is cheap to fake, which is why plays only
  break ties between equal votes.
- **"Is yours better than this one?"** When a spot already has 3 or more videos, Add video shows the top video beside
  the new one. "Yes, mine's better" adds it with the adder's upvote (`back_my_video`: the one exception to "nobody
  votes on their own video", only in its first 10 minutes, only where there were already 3). "Add it anyway" adds it
  with no vote. "Never mind" adds nothing. Under 3, adding works as before.
- **A cap for new accounts.** Accounts under 7 days old add 3 videos in any 24 hours; moderators and older accounts
  have no cap. The database refuses the 4th (in `videos_slow_down`), and removed videos count, so deleting doesn't
  make room. Its hint says when they can add again, which the app shows in their own time: "New accounts can add 3
  videos a day. You can add another tomorrow at 9:02 AM." The hourly limit (10) still applies to everyone but ArchMods and the Admin (staff set the amounts since 2026-12-28: docs/staff.md, "Settings").
- **Taps.** Play the top video: 1. Play another: 2 ("+N more", then its thumbnail). Add one at 3+: paste, Add video,
  then one of the three answers.
- **Blocks and Pages.** Spots on a whole Block or Page aren't built yet (Later). The database side (the cap, plays,
  "mine's better" counting the spot's videos) already covers them.

## Adding a video

"Add a video" opens a short sheet: paste a YouTube link (watch, youtu.be, shorts or embed
links all work). The card fills itself in from YouTube (below) and
shows the card as it will look: "Is this the one?". "Start at" is filled from the link and can
be changed. Add needs signing in. A link that isn't a public video YouTube allows to be played
elsewhere is turned away with a plain reason.

## Data

A video isn't part of an entry's text: it has its own votes and who added it, and many can sit
on one guide. So it's its own record, like a question:
- **videos**: one list for every placement (the hub). Each video is about one thing: an entry
  (`card_id`), or later a whole Block (`block_key`) or Page (`page_key`), so one vote and ranking
  serves every place. Also YouTube's video id, the start time in seconds, who added it and when,
  and whether it's live or removed. Once per place.
- **What YouTube says** is saved in tables of its own (see the next part), never in a `videos` row: players add those themselves, so
  a title or a view count there could be made up.
- **video_votes**: one per player per video, +1 "This helped" or -1 "Didn't help". Who voted
  how stays private; only totals are shared (`video_tallies`). Nobody votes on a video they
  added, like authors and their own Drafts (the hub); their own video says "You added this".
- Taking a video down (`remove_video`): a moderator at any time, or whoever added it in its
  first hour (`20261108200000_video_removal_window.sql`). It also closes any reports about it.
  A removal request is an ordinary report (reason "other", with `REMOVAL_NOTE`).
- Ranking: votes, then plays, then newest (2026-12-19; was the Standouts maths). Totals stay hidden
  until 5 votes. `video_tallies` gives helped, not helped and plays.
- **video_plays**: one row per viewer (a profile, or a signed-out browser session) per video per UTC day.
  No one reads or writes it directly; `count_video_play` adds, `video_tallies` counts.
- Rate limits like questions (adding: 10 an hour; new accounts 3 a day), reports through the existing
  flags, and the thumbnail read from YouTube's image address for the video id.

New tables, so Matt runs SQL (reviewed by the hub, 2026-11-08). Checked in
`supabase/tests/schema-check.mjs`.

### How the pop-out works

A YouTube player restarts if it's moved in the page, so there's only one, `VideoDock`, in the
root layout, where it never unmounts. An entry's video shows an empty spot (a slot) and the
player sits exactly over it, following it every frame as you scroll, cut off where the spot is
(under the ink bar, inside the entry panel). Under half the spot showing, a dialog on top, or no
spot at all, and it glides to the corner; when the spot is almost all back in view it glides back,
unless you popped it out yourself. Where VideoDock isn't on the page, videos play in place as before.

## What YouTube says (Build 56, 2026-12-29)

Matt: "I want the creator seeing their video on our site as a big win for themselves." Pasting the link is all a builder does.

- **On paste**, the card fills in: title, thumbnail, length, upload date, views and likes, and the channel's name, picture and
  subscribers. The site's server asks YouTube, saves the answer (`youtube_videos`, `youtube_channels`), and only then shows it. A video
  the village already knows is answered from what's saved. A new one needs signing in: 30 an hour each, 1,500 a day for everyone.
- **Not saved, and said so**: a wrong link, a private or deleted video, and one that only plays on YouTube (the creator's choice, or
  age-restricted). Likes or subscribers a creator hides are left off, never 0.
- **Showing a video never asks YouTube.** One with nothing saved about it isn't shown.
- **The daily refresh** (`vercel.json`, "crons", 09:20 UTC, within the hour on Vercel's free plan) asks about every video in the app again,
  50 at a time, and writes only the rows that changed. No videos: it stops before asking. A video that went private or was deleted
  is marked and hidden, its details cleared, and comes back by itself if it's made public. When YouTube doesn't answer, or claims to
  know none of five or more, nothing is changed.
- **Requests a day**: 2 for 27 videos, at most 12 for 270, and 2 for each new link pasted. 10,000 are free.
- **Keys**, on the server only (`src/lib/youtube-server.ts`): `YOUTUBE_API_KEY`, `SUPABASE_SECRET_KEY` (to save past the rules) and
  `CRON_SECRET` (Vercel sends it with the daily job). The key goes to YouTube in a header, so it's never in an address or a log.
- **By hand**: `node --env-file=.env.live scripts/fill-videos.mjs` does the daily refresh once, on the live database, only when Matt asks.

### The Subscribe button

In the creator's bar on every video (the card, the small row and the "+N more" sheet), beside the name and subscriber count: a yellow
"Subscribe" that opens the channel on YouTube in a new tab with its own "Subscribe?" question (`subscribeUrl`). A plain link, so nothing
of Google's loads for it (Matt, 2026-12-29; replaces YouTube's badge, which said "YouTube", and the "Featured on Village" line). Left out of
Copy as image and of the preview in Add a video.

## Shared parts

Go-ahead for all of these from the hub, 2026-11-08.
- **The database**: the two tables, their rules, rate limits, and letting a flag point at a
  video (Matt runs the SQL).
- **The guide**: "See it done" in `GuideCard` (`src/components/app/Guides.tsx`).
- **The character and item card and the entry panel**: the small "Videos" part at the end of
  `CharacterCard.tsx` and of `EntryDetails` in `EntryPanel.tsx`. The cards find the entry's id on
  the entry they're handed (`cardIdOf`), so their callers didn't change.
- **Moderation**: reported videos show on the Notice Board with every other report, with "Take
  video down" (`useWorkshop.ts`, `Workshop.tsx`).
- **The root layout**: `<VideoDock />` in `src/app/layout.tsx`, for the pop-out (asked of the hub 2026-11-08).
- Later: the play mark on tiles and the profile strip (`Characters.tsx`, `Items.tsx`).

## Build plan (first slice)

1. Database (written, reviewed by the hub): `supabase/migrations/20261108180000_videos.sql`.
   **SQL for Matt**: it runs after the two Questions files (`20261108000000_questions.sql`,
   `20261108120000_mysteries_to_questions.sql`). Safe to run twice. Until it's run, the app
   shows nothing about videos.
2. `src/lib/videos.ts` (done, tested): reading a YouTube link (id and start time), start times,
   YouTube's addresses, the ranking.
3. The credit lookup and the video card (done): thumbnail first, YouTube's privacy-enhanced
   player on tap, "by <channel>", "Watch on YouTube".
4. On a guide (done): "See it done" under "In short", the votes, "N more videos", "Add a video",
   the report flag, and "Take it down" for whoever added it or a moderator.
5. On character and item cards and the entry panel (done): the small "Videos" part.
6. Next: the play mark with a count on tiles and lists; videos for a whole Page or Block.

## Decisions

- 2026-11-08: Videos is the first integration (Matt, in the hub). YouTube first.
- 2026-11-08: videos are never re-uploaded or hosted by Village; they play in YouTube's own
  player on youtube-nocookie.com, so views, ads and subscriptions stay with the creator.
- 2026-11-08: videos can be added to any entry, wherever players need them (characters, items,
  guides...), and show bigger or smaller depending on where (Matt). Why: creators make videos
  about every kind of content, not just fights.
- 2026-12-29: what YouTube says is saved and refreshed daily, not asked for while showing a video (Matt, Build 56).
- 2026-11-08: credit comes from YouTube itself (oEmbed until 2026-12-29: title, channel, channel link), not typed
  by whoever adds the video, so it's always the real creator.

- 2026-11-08: a new video goes live straight away, not as a Draft (Matt). Adding needs signing
  in; rate limits, the report button and moderators removing keep it safe, and the votes sort
  out which is best. Why: it's a link to someone else's work, not a change to the app's facts.
- 2026-11-08: the vote is "This helped" and "Didn't help" (Matt), like every opinion vote, with
  totals hidden until 5 votes. Why: a misleading or outdated video can be pushed down.
- 2026-11-08: on a guide, the top video sits right under "In short", before the steps (Matt).
  Why: the plan first, then see it done.
- 2026-11-08: entries first; videos about a whole Page or Block ("Every class explained") come
  later (Matt).

- 2026-11-08: nobody votes on a video they added (the hub; Matt kept it after trying it). Their own
  video says "You added this" where the buttons would be. Why: no one can push their own video
  to the top, like authors and their own Drafts.

- 2026-11-08: moderators can take any video down, and players can report one (Matt). Whoever added
  a video can delete it themselves for its first hour; after that it's "Request removal", which
  asks the moderators. Why: a fresh mistake is easy to undo, but once players may rely on a video,
  a moderator decides. The hour is enforced by the database, not just the button.

- 2026-11-08: videos pop out (Matt): one player for the site that floats in a corner while you
  scroll or change Pages, by itself when its spot scrolls away and with a "Pop out" button. Why:
  players read the steps while the video plays. Floating over other windows (Chrome's own
  picture-in-picture window, for PC players with the game on the same screen) comes later.

- 2026-11-09: the creator stands out (Matt): YouTube's red play mark and the channel name in heavy type,
  on its own line under the title; the start time and votes follow, quieter.
- 2026-11-20: the creator's name heads every video (Matt: "stand out more, centered at the top"): an
  ink bar across the top, YouTube's red mark and the channel name centered in heavy white type,
  linking to their channel. On a big card it joins the player as one dark block; on a small row
  (and the "Is this the one?" preview) it's a slim band over the row. The start time and votes
  moved to their own quiet line under the title. Ink, not yellow, since yellow means "act on this".
- 2026-11-09: a small row has a "⋯" (signed in) that opens Report, Delete, Request removal or Take it
  down without playing the video. Before, those only showed once a row was playing, so Matt couldn't
  find how to remove one from a character.
- 2026-11-09: the corner player's strip is slim (Matt found it bulky): Back, a drag handle and X, no
  title (YouTube's player shows it).

- 2026-12-19: videos stay tidy when lots get added (Matt): one up front and "+N more" in a sheet, ranked by votes,
  then plays, then newest; a light play count only for ranking; "Is yours better than this one?" at 3 or more; new
  accounts add 3 a day, enforced by the database. Why: adding is easy, which is good, but a spot with many videos
  would get crowded and slow.

## Open questions (for Matt)

- None open right now.

## Later

- **Timestamps in steps**: a Quick step links to a moment in a video ("4:32"), which plays from
  there.
- **Out of date after a patch**: "Still right after patch X?" pushes outdated videos down.
- **Creators claim their channel**: a creator badge, a page of their videos, a way to ask for
  removal.
- **Twitch VODs** and other sites.
- **Float over the game**: Chrome on a computer can put a page in its own always-on-top window
  (Document Picture-in-Picture). The video would restart where it was popped out unless we read
  its time with YouTube's player messages.
