# Videos (the first integration)

**Status:** Live, first version (2026-11-08): SQL applied; first two videos on Fortune's Weave · Guides · Recruit a unit · **Chat:** `Village · Block: Videos` · **Mockup:** none yet ·
**Code:** `src/lib/videos.ts` (reading YouTube links and start times,
ranking; plain and tested), `src/components/videos/` (`Videos.tsx`: the part, the player, the row of thumbnails, Add a video; `useVideos.ts`: loading, voting, adding, pinning;
`VideoDock.tsx` and `dock.ts`: the one player that pops out to a corner; `YouTubeFrame.tsx`: YouTube's player, kept while the video changes),
`src/lib/related-videos.ts` (what a guide links to), `GuideVideosInput.tsx` in the Workshop (a guide's own videos),
`src/lib/youtube.ts` (asks YouTube, saves the answer), `src/lib/video-details.ts` (reads what was saved),
`src/app/api/videos/lookup` (a pasted link), `src/app/api/cron/videos` (the daily refresh) ·
**Database:** `supabase/migrations/20261108180000_videos.sql` (reviewed by the hub, run by Matt 2026-11-08);
`20270109000000_youtube_details.sql` (what YouTube says; run by Matt 2026-12-29); `20270110000000_video_ranking.sql` (scores, pins, a guide's own videos; run by Matt 2026-12-29); `20261219200000_video_tidy.sql` (plays, "mine's better", the new-account cap; run by Matt 2026-12-19); `20270120000000_video_back.sql` (adding a removed one back; run by Matt 2026-12-31). Tests:
`supabase/tests/videos-check.mjs`, `youtube-check.mjs`, `video-ranking-check.mjs`, `video-back-check.mjs`, `e2e/videos.spec.ts`, and `node scripts/check-youtube.mjs`
(a built copy, the database here and a made-up YouTube, end to end); speed: `scripts/perf-videos.mjs`.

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
- **Shown large.** The thumbnail helps too, not just the video (Matt, 2026-12-31), so a video on a guide or a card is always
  the large card, one or many. In lists and tiles it's only a play mark with a count.
- **Start at the moment.** A video can start at a time ("Starts at 4:32"); the link's own `t=`
  fills it in.
- **The best rises.** A score from YouTube's numbers and from plays and votes here puts the best first (see "Ranking").
- **Credit on every video.** The channel name, picture and subscriber count in a bar across the top (with "Subscribe" at its right end), linking to the channel, its thumbnail and title,
  and "Watch on YouTube". It plays in YouTube's own player, so the creator gets the view.
- **Fast and private.** Only the thumbnail picture shows until a player taps play (YouTube's
  image server, which sets no cookies); the player loads only then, and it's YouTube's
  privacy-enhanced one (youtube-nocookie.com).
- **Adding takes a paste.** Paste a link, see the video with its creator, tap Add.

## What a player sees

Every entry can have videos:

| Where | How it shows |
|---|---|
| Any spot with several videos | One big player, a row of thumbnails under it to swipe, then what's up front: title, views, the Like |
| One video: an open guide, a character's or item's card, the entry panel | The same big player alone, no row under it (Build 82a; a small row on cards before) |
| Lists, tiles, profile strips | Only a small play mark with the count, on entries that have videos |

- **On a guide**: under "In short", "Videos related to this guide" (next part but one). Tapping play swaps the thumbnail for YouTube's
  player, in place, at 16:9, starting at the moment.
- **Under the card**: Like ("Likes", below), a report flag, and for moderators a pin. Then "Add a video".
- **A guide with no videos, its own or related** (2026-11-16, from the Guides design review): no video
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

## Several videos on one spot (Build 58, 2026-12-29)

Matt: "One spot with several videos should feel like a smooth, premium player, not a pile of embeds: the best video ready to play, the
rest one swipe away." Replaces "+N more" and its sheet (2026-12-19).

- **One player, one row.** The best video in a big player, and right under it a row of thumbnails (a `ScrollRow`): title, channel, length.
  The row holds every video, the one up front ringed in yellow. A tap plays that one in the big player; the page doesn't change, and
  the row doesn't move, because the title and the Like sit under it. Everywhere, small cards too. A picture of the card (Copy as image) shows them all.
- **One video**: the player alone, no row, on cards too since Build 82a (2026-12-31, Matt: "When only a single video is present, let's use the
  large view"). About 379 px tall on a phone, 168 as the small row before (measured on the drawing, 1B). It's the last thing on the card, so nothing above it moves.
- **Before a tap** it's all pictures: the saved thumbnail up front, YouTube's smaller 16:9 one (`smallThumb`) in the row, loaded as it comes near.
- **Switching.** There's one YouTube player on the page at a time, and it stays: `YouTubeFrame` tells it to play the next video, in the messages
  YouTube's own script uses (that script isn't loaded). It also keeps an iPhone's leave to play with sound. A player that isn't up yet, or
  doesn't answer in 2.5 seconds, is replaced by a new one.
- **Pinned.** A moderator's pin (on the video, beside the report flag) puts one first on its entry, whatever its score; pinning another takes its place.
  `pin_video`; in the mod log. A guide's order is set in its editor instead.
- **In a sheet** the player sits over that sheet (`--z-dock-sheet`), and under any opened on top of it. Until 2026-12-29 it was behind the entry's sheet: sound, no picture.
- **Taps.** Play the best: 1. Play another: 1.

### Likes (Build 60, 2026-12-29)

Matt: "Liking should feel as quick as a reaction in chat, and every like should help good videos rise." Replaces "This helped" and "Didn't help".

- **One button, Like, with its count** from the first like (not hidden until 5, like other votes): under the big player, and on a video in a
  walkthrough's step. Yellow when you like it. A tap likes, another takes it back. On a video you added it says "You added this", with its likes.
- **It shows at once** and saves behind. Quick taps are saved one at a time, only where they end up (`like` in `useVideos`). If saving fails it comes undone, with a line
  saying why.
- **Signed out**, the tap opens the sign-in sheet over the page, and the like lands once they're in: kept on the device for an hour (`pendingLike.ts`),
  because an emailed link can open another tab.
- **Same data as before**: a like is a `video_votes` row of 1, so every "This helped" became a like. "Didn't help" (-1) can't be given any more; old ones are kept and count for nothing.
- **Taps**: like 1, take back 1.

### Ranking

Pinned ones, then the score, then newest (`rankVideos`). The score, 0 to 1000, is kept on the video and worked out in the database
(`video_points`): by the daily refresh for every video (`score_videos`), when one is added, and when staff change a weight. Never while a
page opens, so **a like or a play moves a video at the next daily refresh**, not at once.

- **YouTube**: views (half), likes and age (a quarter each; a year old counts half). Hidden likes are left out, not counted as none.
- **Village**: plays and likes, each filling part of what's left (Build 60). One more of either never lowers a video; before, a first like could.
- **How much each counts**: Village 30% for a new video, moving to 70% at 20 plays and likes. Three amounts in `limit_settings`
  (`video_rank_new`, `video_rank_busy`, `video_rank_at`), changed in the Staff room's Settings, "Which video comes first".

### On a guide

Matt (2026-12-28): "I want to link videos that are related, but may not match the guide." "Videos specific to the guide should be added in the editor."

- **Its own first**, in the writer's order. In the guide's editor, "Videos": paste a link and it joins the list; arrows, a start time and an X.
  Videos players added under the guide are listed there with "Use it". 12 at most. The list is part of the guide (`videos` in its content), so it's sent, voted
  on and published with the update; publishing makes them the guide's videos (`guide_videos`), and one taken off the list leaves the guide.
- **Then what other builders of the guide added** under it, **then the related ones**, by score: videos on the entries the guide names (exactly the names the
  app turns into links) and on the Blocks its links fields point at, 24 at most. Each video once. Each says where it's from ("on Lantern"). What a covered
  step or another route's text names stays out (`relatedTo`).
- **Last, what was added in passing** (Build 60), by score: videos from someone who didn't build the guide. Its builders are its author, anyone with an accepted edit
  on it, and moderators of the game or the village (`guide_passersby`, worked out when asked, so an edit accepted later moves theirs up). A builder lifts one with "Use it" in
  the editor. One that's also related shows among the related ones. Guides only; on entries the score decides alone.
- **The part** is "Videos related to this guide". With none of its own the related ones are in the player; with neither there's no part.
- A related video is that entry's: a like here is a like there, and it's taken down there.
- **Reads**: one more than any entry's videos, and only for a guide that links to something; another when it has videos outside its own list.

### Adding when there are several

- **Plays.** A play counts at most once per viewer per video per day (`video_plays`, `count_video_play`); a signed-out browser once per
  session (a random name kept for the session, nothing else). Nobody sees the count. Signed-out plays are cheap to fake, so they're never ranked.
- **"Is yours better than this one?"** When a spot already has 3 or more videos, Add video shows the top video beside
  the new one. "Yes, mine's better" adds it with the adder's like (`back_my_video`: the one exception to "nobody
  likes their own video", only in its first 10 minutes, only where there were already 3). "Add it anyway" adds it
  with no like. "Never mind" adds nothing. Under 3, adding works as before.
- **A cap for new accounts.** Accounts under 7 days old add 3 videos in any 24 hours; moderators and older accounts
  have no cap. The database refuses the 4th (in `videos_slow_down`), and removed videos count, so deleting doesn't
  make room. Its hint says when they can add again, which the app shows in their own time: "New accounts can add 3
  videos a day. You can add another tomorrow at 9:02 AM." The hourly limit (10) still applies to everyone but ArchMods and the Admin (staff set the amounts since 2026-12-28: docs/staff.md, "Settings").
- **Blocks and Pages.** Spots on a whole Block or Page aren't built yet (Later), nor is one on a step. The database side (the cap, plays,
  "mine's better", pins) already covers Blocks and Pages.

### How fast

A spot with 8 videos on a mid-range phone (`scripts/perf-videos.mjs`: Pixel 7 screen, CPU slowed 4x, YouTube's real player), before and after:
measured back to back, twice each: opens in 2.76 and 2.74 s, the first video plays after 0.98 and 1.11 s, **another one after 1.13 and 0.95 s** (typical; the
slowest single one took 1.40 and 1.21). Compare only runs made one after the other: the same code opened in 2.07 s earlier that day, on a less busy computer.

**The sheet holds still** (2026-12-29, Matt): an entry's sheet used to rise about 135 px on a phone when its videos arrived after it opened. Now its top never moves
(`EntryPanel`): full height on phones, and on computers hung from the line where a tall card's top sits (6% down), so only the lower edge moves. While loading, the
part holds the place of "Add a video", so an entry without videos doesn't move at all. Layout shift with 8 videos: 0.38 before Build 58, 0.83 after it, 0.20 now
(what's left is mostly the page behind it loading).

## Adding a video

"Add a video" opens a short sheet: paste a YouTube link (watch, youtu.be, shorts or embed
links all work). The card fills itself in from YouTube (below) and
shows the video and who made it: "Is this the one?".

**Start at** (Build 82a, 2026-12-31) is there as the sheet opens, before any link. It takes "4:32", "1:02:03" or seconds, on the normal
keyboard (an iPhone's number keys have no colon), and says back what it understood: "Starts at 4 minutes 32" (`sayTime`). A time in the link
fills it in; one you typed yourself stays, until you paste another video. The thumbnail stays YouTube's own: it has no public picture for a given
second, only through its player's private, signed addresses.

Add needs signing in. A link that isn't a public video YouTube allows to be played
elsewhere is turned away with a plain reason.

### Adding one back (Build 82b, 2026-12-31)

A removed video is remembered, so a takedown sticks, but that no longer stops a player undoing their own. As a link is pasted, the database is
asked once whether that video was here before (`video_removed_here`: yours, another player's or staff, never by name). The answer stands where
"Is this the one?" would, before the tap:

| Who took it down | It says | The button |
|---|---|---|
| You | You took this one down earlier. Adding it puts it back, with its likes. | Put it back |
| Another player, their own | Another player added this, then took it back. You can still add it. It'll be yours. | Add video |
| A moderator | A moderator took this video off (the entry). So it can't be added here again. | Ask the staff |
| A moderator, and you are one here | …You're a moderator here, so you can put it back. | Put it back |

- **Putting it back** is `add_video`, the one function for new ones too. The old likes and reports stay, your own like is cleared, its hour of "Delete"
  starts again, and it counts toward the day's limit. It comes up front with "It's back, with its 3 likes." It starts where the box says, not where it did before.
- "Put it back" never asks "Is yours better than this one?".
- **Asking the staff** closes the sheet and opens the entry's own chat over the card, with a note in its box: "@mods Could this video come back on
  Iron Sword?", its title and its link. The player can change it, and sends it themselves (4 taps from the card). The tag tells that game's moderators
  (docs/staff.md, "Calling the mods"), and they answer right there. **Why the chat, not the concern form:** a quick concern has no words of its own and
  never gets an answer back; the full form is a legal one, with a name, an email and a statement. **What that means:** the question, and the link, are public.
  Words already waiting in the box stay above the note. In code: `openTalk` (`src/lib/open-talk.ts`), which the card's bubble listens for, and `addWords`.

## Data

A video isn't part of an entry's text: it has its own votes and who added it, and many can sit
on one guide. So it's its own record, like a question:
- **videos**: one list for every placement (the hub). Each video is about one thing: an entry
  (`card_id`), or later a whole Block (`block_key`) or Page (`page_key`), so one vote and ranking
  serves every place. Also YouTube's video id, the start time in seconds, who added it and when,
  and whether it's live or removed. Once per place.
- **What YouTube says** is saved in tables of its own (see the next part), never in a `videos` row: players add those themselves, so
  a title or a view count there could be made up.
- **video_votes**: one per player per video, 1 for a like (-1 was "Didn't help", until Build 60). Who liked
  what stays private; only totals are shared (`video_tallies`). Nobody likes a video they
  added, like authors and their own Drafts (the hub); their own video says "You added this".
- Taking a video down (`remove_video`): a moderator at any time, or whoever added it in its
  first hour (`20261108200000_video_removal_window.sql`). It also closes any reports about it.
  A removal request is an ordinary report (reason "other", with `REMOVAL_NOTE`).
- Ranking: `score` and `pinned` on the video ("Ranking", above); players can't send either. `video_tallies` gives helped, not helped and plays.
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

In the creator's bar on every video (the card, and the small rows in a picture of it), beside the name and subscriber count: a yellow
"Subscribe" that opens the channel on YouTube in a new tab with its own "Subscribe?" question (`subscribeUrl`). A plain link, so nothing
of Google's loads for it (Matt, 2026-12-29; replaces YouTube's badge, which said "YouTube", and the "Featured on Village" line). Left out of
Copy as image and of the preview in Add a video.

## Shared parts

Go-ahead for all of these from the hub, 2026-11-08.
- **The database**: the two tables, their rules, rate limits, and letting a flag point at a
  video (Matt runs the SQL).
- **The guide**: "Videos related to this guide" in `GuideCard` (`src/components/app/Guides.tsx`).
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
4. On a guide (done): the videos part under "In short", the votes, "Add a video",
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
- 2026-12-29: one big player and a row to swipe, ranked by a score from YouTube and from players here, pins, and related videos on Guides (Matt, Build 58).

- 2026-12-29: a Like in place of "This helped" and "Didn't help", its count always shown, and on Guides videos added in passing go last (Matt, Build 60). Why: liking
  should be as quick as a reaction, and a guide's builders picked its videos.
- 2026-12-31: one video gets the large card everywhere, and the Start box is there before the link (Matt, Build 82a). The small row is only for
  Copy as image, with nothing to tap in it.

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
