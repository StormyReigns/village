# Build prompts

One build per prompt, written by the manager chat (`docs/manager.md`, "How prompts are written"). Newest first. Builds 1 to
70 were written by an earlier assistant in Matt's own doc and aren't copied here; `docs/build-log.md` records what they did.

Every worker reads `docs/village-intent.md` and CLAUDE.md first, works on its own branch in its own worktree, reports to
the manager, and never merges, pushes to main, or runs SQL on the live database.

---

## Build 93: an entry's chat with a poll or picture reaches the front page (Matt's pick 3A, pictures 19)

Not started. Needs SQL (`forum_list` gives `post:` threads only), so it opens with a plan and the SQL for review, after Build 92.
Matt added a poll to Alexandra's own chat and looked for it on the front page. What should be true: a chat on an entry that
holds a poll or a picture can appear among the front page's posts as its own card, named after the entry with its picture, the
poll or picture inside, and a vote cast right there. At most one in every four cards; chats with only words stay out, and so do
entries marked as spoilers. It takes one forum post's place when there is one to show. Pictures:
https://claude.ai/artifact/NnqXsrFs1RvDXrG3q6t9Ji, board 3, option A.

## Build 92: the front page is where you discover (Matt's picks 1C and 2B, pictures 19)

**State, 2027-01-02:** built on `build-92-front-discovers` with pictures 20's option A, not merged. What was measured and what's open: `docs/build-log.md`.

**Matt, 2027-01-01:** "It seems like the home page could take a lot more forum posts." "On the home page, desktop, I'm not aiming
to fill the page, however it feels like we're just wasting space. One thought is, with scrolling on the app we keep game
visibility at the top, maybe we can have it shift to the left of the forum content?" And on his pick: "2b: this should feel like
a discovery point, similar to reddit's home page."

**Pictures he picked from:** https://claude.ai/artifact/NnqXsrFs1RvDXrG3q6t9Ji (source `.claude/town/options-19/`): board 1
option C, board 2 option B. Build what those two pictures show; where they disagree with the site's rules, the rules win and you say so.

**What should be true after.**
1. **The posts keep going** (2B). The front page's conversations load more by themselves as the reader nears the end, eight or
   so at a time, until there are no more; then it says so plainly and links to the forums. No "Show more" button, no tabs.
2. **On a computer, the games and Just built stay in sight** (1C). The top of the page is as today (the big gems). Once the
   reader scrolls past them, small game gems wait in a column at the left, and Just built sits in a column at the right, both
   in sight all the way down. Below about 1,200 px wide it is today's layout; phones don't change (the games already stay on top).
3. **Nothing is lost at the bottom.** A page with no end can't keep Most wanted and the footer's links under the posts. Give
   each a place a reader still reaches: your proposal, drawn before you build it (see Open).
4. **Just built** no longer sits as a strip under the posts: on a phone it goes between the 4th and 5th post (as in the
   picture), on a computer in the right column.

**How it should feel.** A discovery point: someone with two minutes opens Village and keeps finding things worth a tap, from
their games first and then the others, the way Reddit's home page does. Each card is the real thing (Build 90): vote, open the
picture, play the video, without leaving. Scrolling never hitches when more arrive, never jumps (each kind of card holds its
height before it loads, as now), and coming back from a chat lands on the post you left.

**Measure, and the comparable.** Reddit's mobile web home page, same phone profile and network (the launch plan's comparable
for feeds): time from reaching the end to the next posts drawn, frames dropped while they arrive, layout shift. Ours must not
be worse on a slowed phone (`scripts/perf-*.mjs` show the method; add one for this). Signed out, the page still asks the
database nothing (`docs/database-use.md`, "Signed out"): the first screen comes from the shared answer, and further pages are
shared answers too (`/api/asked/front` with a page, a minute old at most), never a query per reader. Say how big each answer
is. `e2e/database-use.spec.ts` keeps the count at 0.

**Already there.** `src/components/home/HomeFeed.tsx`, `PostHolds.tsx`, `src/lib/home-feed.ts` (`homeChat`, `feedCandidates`:
today a handful of rows picked per reader), `front.ts`, `front-answer.ts`, `asked.ts`; `docs/home.md` ("What a post holds",
"Just built"); the no-jump rules and `e2e/no-jump.spec.ts`, `home-holds.spec.ts`; `ScrollRow` for anything sideways.

**Take away.** The Just built strip under the posts; "More in the forums" until the posts run out; the page's old end.

**Don't touch.** The top of the page (gems, search, the first-visit animation), the phone's layout above the posts, what a card
holds (Build 90), spoilers never being sent, the header. No SQL: if the longer list can't be had from `forum_list` as it is,
stop and say what it would need.

**Open, with defaults.**
- Where Most wanted and the footer's links go (default: Most wanted as a card between posts further down on a phone and in the
  right column under Just built on a computer; the footer's links in the left column's foot on a computer and behind the Home
  button's menu or a short line after the 8th post on a phone). Draw two quick options as a picture and send them before
  building this part; the rest doesn't wait for it.
- The order once the reader's own games' posts run out (default: newest activity first across all listed games, never a
  spoiler post, never the same post twice).
- How many games the left column shows before "All games" (default: what fits without scrolling, about 12).

**Proof.** The touched specs at both widths, a new spec for the endless list (more arrive, the end says so, back lands on the
same post, 0 database questions signed out), the new speed script's numbers beside Reddit's, before and after screenshots at
390 and 1440, `npm test`, lint, types. The full suite runs on the train, not in your chat. Stop rule: three failed tries at a
hitch-free append, report what's left.

## Build 91: a game's forum asks nothing signed out

**State:** written 2027-01-01, in two slices. **Slice 1** (steps 3, 4 and 5): branch `build-91a-forum-signed-out`. **Slice 2** (steps 1, 2 and what's left of 6): not started.
**Goal:** signed out, a game's forum list asks the database 0 questions and holds 0 live lines. Signed in, nothing changes. Read docs/database-use.md ("Signed out") and docs/forums.md first.

What it was, counted with `scripts/perf-signed-out.mjs`: 8 questions as it opens, 2 more at "Busy elsewhere", 5 live lines.

| | Question | From | Slice |
|---|---|---|---|
| a | `forum_list` for the game | `usePosts` | 2 |
| b | `chat_vote_counts` for its opinion posts | `usePosts` | 2 |
| c | the Workshop's newest 300 messages | `useWorkshop` | 2 |
| d | every open Draft | `useWorkshop` | 2 |
| e | the newest 200 decided Drafts | `useWorkshop` | 2 |
| f | `draft_scores` | `useWorkshop` | 2 |
| g | the entry or update a line or card names | `linked.ts` | 2 |
| h | the top posts' chats, read ahead | `warmPosts` | 1 |

1. **One answer** (slice 2). Add `forum` to `src/lib/asked.ts`, about one game, holding a to g: the list and its votes, the Workshop's messages, its Drafts and their scores, and the names of the entries and updates the lines mention.
   `loadPosts`, `useWorkshop` and `linked.ts` take their part from it through `asked()`. Both ways must run the same questions, so move those queries out of `useWorkshop` rather than copy them. Without an answer, the browser asks the
   database itself, as now.
2. **Only what the list draws** (slice 2). c to e send each Draft's whole content and each author's whole profile row (`*`): name the columns. Measure the answer on a game filled with 300 messages and 200 or more Drafts. Vercel's limit is
   4.5 MB; aim for under 100 KB compressed. If it doesn't fit, send fewer rows and let "Show more" ask for the rest.
3. **No chat read ahead** (slice 1). One is read when it's pointed at or touched, as on the forum home.
4. **Busy elsewhere** (slice 1) takes its posts from the forum home's kept `forums` answer and leaves this game out. Checked: that answer has every post "elsewhere" would, until over 200 chats or 1,000 messages are active in 14 days.
5. **No lines on the list** (slice 1): none for posts, the Workshop, its signals, elsewhere or who's here. Read again on coming back to the tab. An open chat keeps its lines and its reads; going from the list into a chat starts them, and
   signing in switches everything back.
6. **Watch for**: a removed or held message staying up to a minute for signed-out readers (the forum home accepts the same minute; say it in the spec); the list drawn once, with no jump (`no-jump.spec.ts`); and never the kept answer on
   screen for someone signed in.

**Proof:** `perf-signed-out.mjs` before and after for Fortune's Weave and Ocarina, the list and Busy elsewhere; the forum's row in `e2e/database-use.spec.ts` (7 after slice 1, 0 after slice 2); the `database-use`, `posts`, `no-jump`,
`forum-shell`, `chat-fast` and `forum-live` specs; then a built copy. No SQL expected.

---

## Build 83: Recipes: a list you read without opening (Habitats, and anything like it)

**State:** written 2026-12-31. **Bar:** 1. **Backlog:** note 44. Pictures 13 (`.claude/town/options-13.html` in the main
checkout, not in git; https://claude.ai/artifact/NrP6czke6R14WMQU7G2PW8). **Matt picked 1B, 2A, 3A** (2026-12-31).
**Branch:** `build-83-recipes`, on top of `small-fixes-5` (it needs that branch's fix: a picture field a builder added is
reachable from the card's pencil).

### Why

Matt, on Pokopia's Habitats (a Checklist): "As a gamer I want to quickly find the name/num of the habitat I'm looking for
and then immediately see an image example and/or list of items required + description of how to assemble, as well as which
pokemon can be obtained by it. Right now I have a bunch of numbers, dots and lists, multiple clicks to get what I need." And
of its two buttons, "With what I have" and "Brings someone new": "I actually don't know how to make use of these... since
it's not intuitive, I imagine nobody will use it." Judge it for any game: a recipe-like entry has a name or number, a
picture, what it needs, how to make it, and what it gives.

### What should be true after

1. **1B: a picture grid.** Each tile: the picture first (the entry's piece when there is none, never a blank), its number
   and name, what it needs as small pieces, and who or what comes of it. The common question is answered without opening
   anything. A tap opens the card, which leads with the large picture, the needs, the how-to and what it gives. The how-to
   line lives on the card (Matt didn't ask for it on the tile). Say the taps for "what does #12 need", today and after.
2. **Found by number or name** with the Page's one search (`PageSearch`); a find shows needs and results in its line. Every
   tile carries `entryMark`. A long list (275 habitats) is a `LongList`-style grid that loads only what shows and scrolls
   smoothly: measure it on the manager's word.
3. **2A: the two buttons go.** Once a player has marked items ("I have it", the hold), a tile quietly says "You have 3 of 4";
   with nothing marked it says nothing. No control to learn. Where an amount matters ("×4"), don't claim "all": say how you
   handle it, since a mark doesn't count how many. Their `KeptFilter`s and chips go with them; say what else read them.
4. **3A: a recipe look on the Checklist**, chosen in Set up, and offered as "Recipes" in Add Block (as Sheets sits on the
   Planner). Existing Checklists keep working untouched; Habitats is switched by a builder in a few taps, with no entry or
   player's tick moved. If Add Block or a suggestion needs SQL to accept it, stop there, say so, and write no migration
   until the manager gives the slot; everything else must work without it.
5. Needs and results are real entries: each small piece opens its own card (one tap) and can be held to mark it.
6. Every skin; the cut gem only on what can be held; tick boxes keep a 44 px touch area.

### Done looks like

The Checklist's spec updated (and `docs/blocks/README.md`), a build-log entry, browser spec cases written (run on the
manager's word), lint clean. Report: lane, files (shared ones named), "No SQL" or what SQL it would need, what's unproven,
and what Pokopia's Habitats still needs from a builder (pictures and how-to lines don't exist yet).

---

## Build 82: the video player: one video shown large, a start time you can type, adding one back

**State:** written 2026-12-31. **Bar:** 1. **Backlog:** "Video build (collecting)", notes 39 to 41 (and any video note Matt
drops after: check the backlog before starting each slice). Pictures 10 (`.claude/town/options-10.html` in the main checkout,
not in git; https://claude.ai/artifact/E5xy6QSE8AyaU8usLDRCfj). **Matt picked 1B, 2A, 3A** (2026-12-31):
"2A (if we can jump the timestamp for the thumbnail that's ideal. If that's costly, it's not worth it)"; "3A looks good, but
enable them to conveniently contact the staff asking about it."

### 82a (no SQL). Branch `build-82a-video-card`, from origin/main.

1. **1B: a lone video gets the large card** (`VideoCard`), not the small row; the strip of thumbnails shows only from two
   videos, as today. `VideoRow` stays only for Copy as image. Say the height on a phone before and after.
2. **2A: the Start box is always there when adding**, before the link's card has loaded; it takes "4:32", "1:02:03" or plain
   seconds on a normal keyboard (today's number keypad has no colon on an iPhone), and says back what it understood
   ("Starts at 4 minutes 32"). A link's own `t=` still fills it.
3. **The thumbnail at the start time, only if it's cheap:** find out whether a picture for a given second can be had without
   a new service, a key, or a request per video on every view. If not, say so in one line and leave the thumbnail as it is.
   Matt: "If that's costly, it's not worth it."
4. Not in 82a: changing a start time after adding (Matt didn't pick 2C; removing and adding back covers it once 82b lands).

### 82b (SQL; waits its turn behind Build 78a's migration)

1. **Adding a removed video back** (note 39): an `add_video` function that brings back a row you removed yourself or as a
   moderator, and, as the pictures drew, one that another player took back themselves. A moderator's takedown still holds for
   everyone. Its own `count_write`; the adder's own like cleared; likes and reports of the old row kept. Decide and write
   down whether the "Delete · N min left" hour restarts and whether it counts toward the day's limit.
2. **3A: the message shows above the video before the tap**, in a player's words: your own ("Put it back"), someone else's
   ("You can still add it"), a moderator's takedown (a plain no). It needs one small read of whether this video was removed
   here: a function, since players can't read others' removed rows.
3. **Asking the staff** (Matt): on the takedown message, one tap opens a note to that game's staff with the video and entry
   already filled in, through what exists (the concern form or the entry's chat: say which and why), not a new channel.
4. The plan and the SQL as text first, to the manager.

### Done looks like

The videos spec updated, a build-log entry, the videos browser spec extended (written; run on the manager's word),
`scripts/perf-videos.mjs` run before and after on the manager's word, lint clean. Report: lane, files, "No SQL" or the
migration's path, what's unproven.

---

## Build 81: trust levels (bar 6), in seven small builds

**State:** planned 2026-12-31 (the Build 75 chat, reading only); nothing built. **Bar:** 6. **Backlog:** "Trust levels (bar 6):
Matt's picks" and note 42. Each build with SQL waits its turn: one open migration at a time, Matt runs each.

**Matt's picks:** 1B with moderators giving or taking a level by hand; 2B; 3C with thresholds as ArchMod settings, per game or
site-wide; 4B plus a free pass a moderator gives one person for a set time; 5B; 6C with kind, plain names; no Market Day.

**The plan's two tightenings (the manager agrees; Matt to confirm the first):**
- A vote has force only once the voter has **a change in an app**, not after a number of days: spare accounts can simply wait.
- A change earns a level only if an appointed moderator, an ArchMod or the Admin let it in, or two Checkers did: a game's
  starter can't raise their own spare accounts.

**The data:** `level_marks` (who holds the top level, where, given and ended by whom; rows ended, never deleted),
`counted_changes` (one row per published change that counts; rebuildable from history), `level_of(person, game)`,
`free_passes` (never adds voting power or publishing; never to yourself; capped), `trust_settings` (village or one game,
with fixed lowest values). No direct writes to any of them. `is_new_account`, `limit_role`, `draft_vote_counts`,
`batch_vote_counts`, `game_votes_launch` and `raise_concern` change to read levels.

**The names (proposed):** New here · Villager · Builder (a counted change; Artisan and later titles stay) · Checker (the
trusted level: a job, so not having it says nothing about you) · "Open pass until Friday". States in a player's words:
"Links and pictures open after your first change goes in, or on 7 January"; "A moderator looks at this one first. Nothing
is lost."; "1 of 2 checks"; "A moderator is taking a look". One mark per name; passes and holds show only to the person and
moderators. The tenure ladder's first step, also "New", gets another word.

**Stale drafts without Market Day (proposed, option B):** 7 days: the game's moderators and Checkers get one combined
notice a week. 21 days: the author is asked "Still right?". 45 days: it closes as Not added ("Nobody got to this one.
That's on us, not your fix. Send it again?", one tap). The clock stops if no moderator has visited for 14 days; disputed
drafts never close by themselves. The weekly thanks stays as "This week's builders".

**Matt's answers (2026-12-31, about 11:30am):**
1. A vote counts only once the voter has had a change accepted: **yes**.
2. The trusted level's word: not "Checker"; "maybe more along the lines of 'veteran'? We can reimagine the tags we have already
   in place if needed." So 81d reworks the whole set of titles (tenure plus role, `docs/rewards.md`) as one family, with
   options for Matt before it's built. "Veteran" must not read as time served alone, since the level is earned by accepted work.
3. Stale drafts, his rule, replacing option B: **day 4** the game's moderators get a notice; **day 7** moderators are warned it
   will be pushed through, and the author is asked "Is this still right?"; **day 8** it is pushed (published).
   **The manager's guard, told to Matt:** a draft is pushed by itself only if its author's votes count (they have an accepted
   change) and nobody has voted "Looks wrong"; a newcomer's draft, a disputed one, a removal, and anything with a picture or an
   outside link is never pushed by the clock: at day 8 it goes to ArchMods instead. Without this, the clock is how a spare
   account gets something live with nobody looking. The clock stops while no moderator has visited the game for 14 days.
4. The weekly thanks stays, renamed: **yes**.
5. A free pass: **any number of hours or days, up to 2 weeks**. **Given per game** (Matt): a pass covers one game, never the whole site, so `free_passes` has no "everywhere" row.

**Titles: Matt's answer to options 12** (`.claude/town/options-12.html`, https://claude.ai/artifact/GNsjaTEWN5Nw9SEE8rjGvQ; 2026-12-31, noon):
"The current word selection makes the most sense to me. I think we just need to define permissions related to badges and ensure the
criteria adds up? As well as where it shows up, for which A seems right. If badges take up too much space we can consider Gems. A
specific colour means a specific thing and you can mouseover or click/tap for details."
The manager's reading, told to him: **keep today's title words** (no new family, no "Checker", no "Veteran"); 81d's job is to
(1) write one table of what each existing title lets a person do (whose votes count, who can be one of two checks, what a newcomer
waits for) and (2) make the criteria add up with Build 81's counting (a change counts only if someone other than its author's own
game starter let it in), saying who would gain or lose a title; (3) show them where option A shows them. **Gems for marks:** if a
badge takes too much room beside a name, a small hexagon gem in one colour per meaning, explained by the one `Tip` (hover with a
mouse, tap on touch as an explain trigger). Pictures first: gem beside pill, in a chat line and on a profile, in each skin; colours
must not collide with the Page colours, yellow ("act on this") or the cut gem ("hold it").

| # | Build | SQL | Taken away |
|---|---|---|---|
| 81a | **Votes that count**: levels, Checker by hand, the launch and blur rules | Yes | The Discord-age exception; the "any 5 votes" ready rule |
| 81b | Alerts to Discord, one-tap Hide, a closing line, pause, only chosen staff close reports, a rules page | Yes | "Do you require an update?"; the box before Hide |
| 81c | First days, the free pass, links held | Yes | The 2-day and first-week video rules |
| 81d | The names everywhere | Small | "2 players saw this"; the title pill where a mark shows |
| 81e | Stale drafts; Market Day out | Yes | Market Day |
| 81f | Undo a published change; then two Checkers publish; starters after launch; the settings screen | Yes, the largest | Moderators touching every fix |
| 81g | The rest of the automatic first pass; typo fixes live | Yes | Typos in the moderators' list |

Before strangers arrive: 81a to 81c. After a few weeks of real use: 81f and 81g. Cut first: 81g, then per-game settings.
Also needed from Matt before strangers: a second ArchMod, and a private Discord channel for alerts.

---

## Build 80: the Map: its list beside it, more maps, a second set of zones

**State:** written 2026-12-31. **Bar:** 3. **Backlog:** notes 26, 28, 34. Pictures 9 (`.claude/town/options-9.html` in the
main checkout, not in git; https://claude.ai/artifact/Petee3EuUm332Gaf6dvMdo). **Matt picked 1C, 2B, 3A** (2026-12-31):
"1C because I can see the map while I scroll, 2B to avoid big pill button, 3A but I also want to be able to add multiple map
blocks, likely even integrate maps into other blocks."

Two slices. **80a has no SQL and starts now. 80b has SQL and waits until Build 78a's migration has been run by Matt** (one
open migration at a time).

### 80a: the list as cards under the map (1C). Branch `build-80a-map-cards`, from origin/main.

1. **Under the map, a row of place cards that scrolls sideways** (a `ScrollRow`), so the map stays in view while you look
   through places. It replaces the separate List view: say what happens to the Map/List switch (it should go).
2. **Picking lights the place**: tapping a card lights its pin and brings it into view on the map; tapping it again (or its
   open control) opens the card. On a computer, hover lights the pin. Tapping a pin brings its card into view in the row.
   Count the taps in the spec, against today.
3. **A long list is still usable**: 40 places, grouped the way the List is today (say how the grouping shows in a row of
   cards), found by the Page's one search (`PageSearch`), never a new box. Every card carries `entryMark`.
4. **Games without My map keep "Add my own pin" and "My pins"**: find them a place and say where.
5. **Nothing pinned grows the header**; heights from CSS variables. The Map has had drawing trouble on iPhones: change how
   the map itself is drawn as little as possible, and say plainly that it is not tried on a real iPhone.
- Branch `workshop-find-row` (unmerged) changes `MapSetup.tsx` so a tapped pin scrolls the editor's list: read it, don't
  collide. `small-fixes-4` (unmerged) wrote the cause of note 34 into `docs/blocks/world.md`: read that too.

### 80b: more maps, and a second set of zones (SQL; not started)

1. **"Map" in Add Block**, so a game can have several Map Blocks (the database refuses one in a suggestion today).
2. **3A: several maps in one Block**, a row of map names to switch (a cave inside the town); pins and zones say which map
   they're on; today's single map becomes the first without anyone's pins moving.
3. **2B: one chooser for what the map shows** (areas, what appears, pin kinds), not a separate switch and not a pill button.
   A second set of zones for "where things appear": tapping one turns the cards into what appears there. A builder copies
   the first set or starts empty.
4. Parked, Matt's wider idea: a map inside other Blocks (a guide step, an entry's card). Write in the spec what 3A's data
   shape would need so that stays possible; don't build it.
The worker opens 80b with a one-page plan and the SQL as text, as Build 78 did.

**The plan (the Build 76 chat, 2026-12-31; approved by the manager, Matt's choices open):** two builds, one migration.
- **80b-1 (SQL):** `ship_structure` accepts a Collection with the 'map' look (Add Block offers Map); `game_blocks.maps`, a new
  jsonb column for the maps after the first (at most 7 more, 400 KB), each with a fixed id; a pin's `spot` and a player's own pin
  gain an optional `map` (none means the first map, so no row is rewritten and no pin moves); the map checks move out of
  `ship_setup` into an internal `clean_map`; a map with places on it can't be removed. `ship_setup` is patched line by line, as
  `20270106000000_setup_defaults.sql` did.
- **80b-2 (no SQL beyond 80b-1's):** a second set of zones (`moreZones`, each zone may list what appears there) and the one
  chooser in the map's corner stack, replacing the shapes button, the Layers button and the row of kind chips.
- **Cut first:** 'Enter' from a place to its cave; My map as a name in the row; reordering maps.
- **Later, a map inside other Blocks:** only a pointer `{block, map}` is stored there; fixed ids keep that possible.
- **Before it starts:** 78a's migration run, 80a merged, `workshop-find-row` landed (it also changes `MapSetup.tsx`).

### Done looks like (80a)

`docs/blocks/world.md` updated, a build-log entry, the `maps` spec extended (written; run on the manager's word), lint clean.
Loud checks and measuring (map panning and the card row on a phone, CPU slowed 4 times, before and after) only on the
manager's word, finished by 7:30am or not started. Report: lane, files (shared ones named), "No SQL", what's unproven.

---

## Build 78b: the Planner drawn from what you put together

**State:** written 2026-12-31. **Bar:** 3. **Branch:** `build-78b-planner-views`, on top of `build-78a-use-with` (it needs 78a's
links). **No SQL.** Pictures 7 (`.claude/town/options-7.html` in the main checkout, not in git;
https://claude.ai/artifact/SPx9wyKsE4cnzCPC67qpjG). **Matt picked 1B, 2A, 3B, 5A** (2026-12-31), and 4B with a doubt:
"I might be confused here, I don't know what the bell actually does or how." The manager has explained it to him; build
4B so it can be dropped or swapped for the strip (4A) in one small change, and keep it behind the rest in the commit order.

### What should be true after

1. **1B: one card per party member**, the in-between density: what's with them (class step, gear, "Also with"), their
   next-step line, pale cut gems for empty places. Tapping an empty place opens 78a's picker. As the picture's own list says,
   this takes away: "Your plan for…" on a unit's card, the "Next up" box when it's about a party member, and the party's own
   steps in "Your run". Say in the spec where each of those facts is found now, so nothing a player relied on is lost.
2. **Planned but not got stays the split outline** (the brand's "not there yet"), not the solid gem the picture drew. The
   manager told Matt so; he didn't object.
3. **2A: a second view, a table of gems only** (rows are members; columns are class, gear, also with), switched by one small
   control named "Table", through `useViewSetting` with its `ResetChip`. It takes Compare's place; Compare moves into "…".
   Names must still be reachable: a gem's name on hold or tap (`Tip` rules), since 2A shows none.
4. **3B: "Not in your party" and "Pairs" are there, folded** by default, each with its count.
5. **Dropped (Matt, 2026-12-31): no Remind me, in 78a or 78b.** Branches `build-78a-no-remind` and `build-78b-views-no-remind`. Was: **4B: Remind me is a small bell beside a card's line**, with one filter ("Reminders") that shows only those cards. No
   strip on top. The entry's own card says "You asked to be reminded" with Undo, as 78a built.
6. **5A: Set up is one list, "What players plan with"**, a tick per Block; slot names, counts and limits open under a ticked
   Items Block. It replaces "Party comes from", "Class steps" and each slot's "draws from" with its "Add a slot" form.
   Only Characters, Classes and Items Blocks can be ticked for now. Today's Planners open correctly ticked, and a builder's
   suggestion still goes through `ship_setup` unchanged (if it can't without SQL, stop and say so).
7. **Nothing a player saved changes**: parties, gear and links read exactly as before, in both views.

### How to go about it

Read `docs/blocks/planner.md` and `docs/blocks/my-play.md` (78a's version). Tap counts in the spec: adding from an empty
place 2; switching view 1. Measure on the manager's word only: the Party Page opening and scrolling on a phone, CPU slowed
4 times, against 78a. Not in this build: other kinds of Block in Set up; a shared party showing links that aren't gear
(say what it would take).

### Done looks like

Both specs rewritten, a build-log entry, `planner` and `my-play` browser specs extended (written, run on the manager's
word), lint clean. Report: lane, files (shared ones named), "No SQL", what was proved and what wasn't.

---

## Build 79: the front page's gems: names in the box, and a small row that stays on a phone

**State:** written 2026-12-31; quiet part started the same morning. **Bar:** 2. **Backlog:** notes 25 and 29. **Branch:**
`build-79-home-gems`, from origin/main. **No SQL.** Pictures 8 (`.claude/town/options-8.html`,
https://claude.ai/artifact/QrR8Uj84HutnKFoSZsbMqB): **Matt picked 1D and 2A** (2026-12-31).

### Why

Matt: the gems' pictures look nice, "but the text looks out of place". And on a phone: "sticky the Gems and search bar,
scroll away the boxes under the gems, and allow the forum content to scroll beneath it. We keep a reduced view of the game
selector, but still enable scrolling of the content."

### What should be true after

1. **1D: the name is in the box under the gem**, not across the stone. The picture gets the whole gem. Names go under a
   piece, as the brand rule says. A long name wraps to two lines, then cuts; "Your next game?" keeps its place as the third.
   Take away: the name on the gem, and the kind-of-game line in the box if the name needs its room (say what went).
2. **2A: on a phone, small gems and the search stay pinned** once the big gems have scrolled away, about 124 px, under the
   header. The boxes scroll away; the forum scrolls beneath. It is a **second, simpler row that appears**, not the big gems
   shrinking as you scroll (that would be choppy: CLAUDE.md, "Motion and loading"). It is part of the page, never a third
   header row. Its height is a CSS variable beside `--tabs-h`. On a computer nothing pins, as today.
3. **Every game is one tap away** from the pinned row, the current choice is plain, and the search there is the same one
   search, not a second box with its own state.
4. **Nothing jumps**: no layout shift when the row appears or goes, and the page's scroll place holds when it does.
5. **Signed-out visitors** still get their line above the gems; the pinned row never covers it at the top of the page.

### How to go about it

- Read `docs/home.md`, the pictures' file, and `src/components/home/` (`GameGem.tsx`, `HomeTiles.tsx`, `HomeStick.tsx`,
  `HomeBar.tsx`, `WhatLine.tsx`, `HomeFeed.tsx`). Two unmerged branches change files near here: `claude/small-fixes-3-b9cc8b`
  and `small-fixes-4`. Read both and build so a rebase is small; say where you overlap.
- Measure after 4pm only, on the manager's word: layout shift and dropped frames while scrolling the front page on a phone
  (CPU slowed 4 times), before and after; and the px left for content on an 844 px screen, and in Safari with its bars.
- Sideways scrolling in the pinned row is a `ScrollRow`. Touch targets 44 px (`.tap`).

### Done looks like

`docs/home.md` updated, a build-log entry, `home-new` specs extended (the row appears, a game is one tap, nothing shifts),
lint clean; the loud checks and one full suite on the manager's word, finished by 7:30am or not started. Report: lane,
files (shared ones named), "No SQL", what was proved and what wasn't. Not tried on a real iPhone is said plainly.

---

## Build 77: a forum opens in fewer trips (slice 1, no SQL)

**State:** written 2026-12-31, not started. **Bar:** 6. **Backlog:** "Load time (Matt, 2026-12-31)". **Branch:**
`build-77-forum-trips`, from origin/main. **No SQL in this slice.** A second slice (one read-only function) follows once
this one is measured.

### Why

Matt: "The biggest loads I've seen are on the forum/chat wherever they appear." Measured on the live site, signed in, phone
width: a game's forum makes **67 database requests in six or seven waves**, each waiting on the one before ("who am I"
asked 8 times, `chat_messages` 10, `drafts` 6, `card_pointers` 5, the game's Pages and Blocks 3 times each); the forum home
makes **33 in five waves**. On a phone network every wave is a round trip, and that is the wait. `docs/database-use.md`
rule 5 (who's signed in is asked once per page) is broken here.

### What should be true after

1. **"Who am I" is asked once** on a forum page, signed in, on a fresh device too.
2. **A game's forum opens in about three waves and under 30 requests; the forum home in about three and under 20.**
   If a number can't be reached without SQL, say which request stands in the way: that's slice 2's case.
3. **Nothing the page already has is asked for again**: the game's Pages, Blocks and cards arrive with the page.
4. **Nothing loads twice**: not "Yours" on the forum home, not the Workshop's data on a first signed-in page.
5. **What a person sees doesn't change**, and nothing gets staler than it is today without the spec saying so.
6. **A test holds the line**: `e2e/database-use.spec.ts` gains a forum and a forum-home case with request limits, and
   counts `/auth/v1/user` too, so the next build can't quietly add a wave.

### Where to look (from a read of the code, 2026-12-31; check each against the request log before changing it)

- `src/lib/wins.ts:37`: `getUser()` once per win line, then `updateUser`; called by `cheer/Cheer.tsx:29` for each of your
  wins on screen. The likely source of seven of the eight. Use the session's own data and save several wins in one go.
- `src/components/forum/linked.ts` (:68, :76, :140): a win line asks for its draft, then its card, then the game's Pages
  and Blocks, one after the other and one card at a time, though `forum/page.tsx` already hands `GameForum` the whole app
  and the Workshop's drafts are loaded. Start from what's there; ask only for what's missing, in one batch.
- `src/components/chat/badge.ts:28`: raises `version` on every count, changed or not, and `ForumsHome.tsx:157` reloads
  "Yours" on it: twice on opening, then every minute.
- `useVillager.ts:72` with `workshop/useWorkshop.ts:815`: on a device's first signed-in page everything is read, then
  read again once the person is known.
- `forum/BusyElsewhere.tsx:15`: two more whole lists once the first is quiet. A shared server read like
  `forum-times.ts`, or load when scrolled to.
- `components/work.ts` (:31, :43) and `forum/news.ts:20`: ask together, and feed the news from the lists already loaded.
- The inbox is asked by `badge.ts`, `work.ts` and `useInbox.ts`.
- `your-chats.ts` reads in five steps; `usePosts.ts` in two. Shorten what can be shortened without SQL.

### How to go about it

- **Measure first.** Write a small script beside `scripts/perf-phone.mjs` that opens both pages signed in on a built copy
  (phone size, CPU slowed 4 times, a slowed network profile) and prints: requests by table, waves, "who am I" count, time to
  the first list on screen, time to the last answer. Run it before any change; the same numbers after are the report.
- **Open Discord's web app once** and note how its channel list and first messages arrive (how many trips), as the bar to
  aim at. A few lines in the spec, no copying.
- One cause per commit, each with its before and after count.
- The live lines (realtime) stay as they are in this slice; count them and say how many open.

### Not in this build

A `forum_list` function and a wider `my_chats` (slice 2, SQL); anything about how the forum looks; the chat page itself
unless a fix here is shared.

### Done looks like

Both pages' numbers before and after in `docs/forums.md` and the build log; the new test cases passing; unit tests and
the touched specs passing; then one full suite after rebasing, on the manager's word, **finished by 7:30am or not started**.
Report: lane, files (shared ones named), "No SQL", what was proved and how, and exactly what slice 2 would still save.

---

## Build 78: My play, slice 2: "Use with…", and a Planner that fills itself

**State:** written 2026-12-31, not started. **Bar:** 3. **Backlog:** "Matt's reaction to the pictures" and his picks under it.
**Branch:** `build-78-my-play-links`, from origin/main. **Has SQL: one migration, shown to the manager, run by Matt. It is the
only open migration: check with the manager before writing it.** Starts with a short plan the manager reads before any code.

### Why

Slice 1 (Build 73, `docs/blocks/my-play.md`) gave every entry one hold and one menu: "I have it", "In my party". Matt's
idea was bigger: the same menu lets a player **put any entry with any other** (a sword with a character, or the character
with the sword), and those links fill the Planner, "which could just be a Sheet", with a second view. A builder switches
it on by making a Planner and ticking which Blocks of the game feed it; those Blocks' entries gain the hold.

### What should be true after

1. **"Use with…" in the hold menu.** On an entry whose Block feeds a Planner, the menu has a row that opens a small picker
   of the entries it can go with (the Planner's other Blocks), searchable, the likely ones first. Choosing one saves the
   link; choosing it again removes it. It works from either side, and one link is one saved thing, never two.
2. **"Remind me".** A second kind of mark on any holdable entry: a plain flag the player sees again on the Planner and on
   the entry ("You asked to be reminded"). No dates, no notifications in this build.
3. **A builder switches it on by ticking Blocks.** In the Planner's Set up: a list of the game's Blocks with a tick each
   (take away before adding: say what this replaces in today's Set up, or why it can carry one more thing). Unticked
   Blocks' entries lose "Use with…" but keep "I have it".
4. **The Planner is drawn from the links.** Two views, Cards (the default) and Sheet, by the one `useViewSetting`. A card
   is one entry with what's put with it; the sheet is the same as rows. From the Planner itself a player can add to any
   place ("click and add whatever you need wherever"): the same picker. Today's party plans keep working and nothing a
   player saved is lost: say how the saved party plans and the new links live together.
5. **The cut gem is the only mark** for "you can hold this", and marked entries say what they're with in the card's one
   quiet line ("With Anna"), as slice 1 does for a party.
6. **Every write has a cap.** `player_marks` has none today (Safety rule 5): add it, and whatever holds the links gets its
   own, with a pglite check that tries the direct write as `anon`, a stranger and a new game's starter (rule 6).
7. **Three tidy-ups ride in the same migration** (the Supabase advisor's): `player_maps`' "read own map" policy wraps
   `auth.uid()` in a select; `chat_thread_marks` gets a primary key; `is_seed` sets `search_path`.

### How to go about it

- **First, a plan, no code:** where links are saved (reuse `player_marks` with a new kind, or a table of its own), how a
  signed-out player's links are kept and later sent, how the Planner reads them without a new round trip per entry, and
  what happens to `party-store.ts`. One page, to the manager. Wait for the answer.
- Then the migration file and its checks; show the SQL to the manager and carry on with everything that runs on the local
  database. Never run it on live.
- Count the taps (CLAUDE.md, "Workshop simplicity"): putting two entries together is a hold and 2 at most. Write the
  count in the spec.
- Measure on a built copy, phone size, CPU slowed 4 times: finger down to the picker, and scrolling the 394 with links on
  40 of them, against slice 1's numbers in the spec.

### Not in this build

Party position on a grid; other marks (caught, read, wanted); "212 of 394" on a Block's header; dates on a reminder.

### Done looks like

The spec (`docs/blocks/my-play.md`) rewritten for both slices, a build-log entry, unit tests and database checks passing,
the touched browser specs passing, then one full suite after rebasing, on the manager's word. Report: lane, files, the SQL
as a file path, what was proved and how, what wasn't.

---

## Build 76: our own copy of the live site's data and pictures, with a restore that's been tried

**State:** ready, 2026-12-31. Starts once Matt has added one line to `.env.live` (below). **Bar:** 7 (stack item 7).
**Branch:** `build-76-own-backup`, from origin/main. **No SQL on live: it only reads.**

### Why

Matt moved the database to Supabase's paid plan on 2026-12-30 and wants the most made of it, backups first. What the
dashboard showed: eight daily backups, of a kind that can't be downloaded, and **files in Storage are not in them**: entry
pictures, chat pictures, map pictures, held pictures. If a builder's picture is deleted, or the project is lost, no backup
has it. A restore of Supabase's own backup into a new project was tried on 2026-12-31 (see `docs/backups.md`). This build
is the other half: a copy we hold ourselves, which we have proved we can rebuild from.

### What should be true after

1. **One command makes a full copy**: `npm run backup:live` writes a dated folder outside the repo (default
   `C:\Users\MHegl\village-backups\<date>`, one setting) holding the whole database (every schema Village uses, sign-in
   accounts included) and every file in every Storage bucket, with a short list of what's in it (tables with row counts,
   buckets with file counts and sizes). It only reads. It keeps the last 8 copies and removes older ones.
2. **One command rebuilds from a copy, somewhere safe**: `npm run backup:try -- <folder>` restores it into a throwaway
   database on this PC (its own container and port, never the shared local database the tests use, never live), puts the
   pictures back into that copy's storage or a folder beside it, compares the counts with the list from item 1, prints
   pass or fail and how long it took, and removes the throwaway.
3. **It has been run once for real**: a copy taken, restored, counts equal, times written down.
4. **`docs/backups.md` says it in plain steps**: what Supabase keeps and for how long, what it doesn't (pictures), how to
   restore Supabase's own backup (the 2026-12-31 notes are already there), how to take and try our copy, how often, and
   what to do on the day something is lost.

### How it should feel

Boring. One command, a line per step, a clear pass or fail at the end. Nothing to remember.

### Where things are

- `.env.live` holds the live site's address and secret key; only commands ending `:live` read it (`package.json`), and the
  line `VILLAGE_LIVE` is what lets a program reach live. `docs/local-database.md` and `docs/database-use.md` explain the wall.
- **The database's own address and password are not on this PC.** Matt adds one line to `.env.live` himself:
  `SUPABASE_DB_URL=` followed by the "Session pooler" connection string from the dashboard's Connect button. Never print
  it, log it or put it in a file that git sees. If the line is missing, the command says so in plain words and stops.
- `pg_dump` and `pg_restore` of the right version (17) are inside the local Supabase container (`supabase_db_village`);
  the Supabase CLI is 3.8.0 (`npx supabase`), never linked to the live project.
- Buckets: `chat-images`, `map-pictures`, `held-pictures`, and wherever entry pictures live: find them all by asking
  Storage for its list of buckets, not from a list in code.

### Decisions

- **The copy holds people's accounts** (Discord names, emails). It stays on this PC, outside the repo and outside any
  folder that syncs to the cloud; `docs/backups.md` says so. Nothing from it is ever committed or pasted into a chat.
- **How often**: weekly, and before any migration that changes or removes data. Open, default: the manager runs it by
  hand; report what a Windows scheduled task would take, don't set one up.
- **Load on live**: one read of a small database. Run it outside 8am to 4pm only because of this PC's fan, and never
  while another lane runs the full suite.
- **Take away before adding**: nothing on any screen. No new dependency if `pg_dump` in the container and `fetch` do it.

### Leave alone

The live database's contents and settings, the shared local database, sign-in, every page. No migration.

### Proof

The run in item 3 with its output; a unit test for the keep-last-8 rule and for the missing-line message; `npm run lint`,
`npm test`. No browser tests are needed: say so.

### Finish

`docs/backups.md` written, CLAUDE.md's "Commands and folders" gains the two commands (one line), build-log entry, report
to the manager: files, "No SQL", the counts and times, where the copy is and how big.

---

## Build 75: credit to each game's developers

**State:** running (started 2026-12-30). **Bar:** 5. **Backlog:** note 15. **Branch:** `build-75-developer-credit`, from
origin/main. **Has SQL: one migration, shown to the manager, run by Matt. Do not run it on the live database.**

### Why

Matt: "We need to introduce credit to game developers. At minimum as an optional field in the game creation. Ideal state is
it's auto populated from the game name somehow." Village promotes the people whose work it stands on; nobody should feel
their work was taken. Today the only notice is on the front page's foot, and it hard-codes Nintendo and Intelligent Systems.

### What should be true after

1. **A game can say who made it**: one optional line (developer, and publisher if different), set when the game is started
   and editable in the game's settings by whoever may edit them today.
2. **It shows where a player would look**: the foot of the game's home and its credits page, in plain words ("Fortune's
   Weave is made by … Village is a fan-made companion, not affiliated."). The front page's foot stops naming two
   companies by hand and reads from the games.
3. **The three games that exist have theirs filled in** by the starter data, each with its source checked.
4. **Empty is fine**: a game without it shows the plain fan-made line, never a blank or "Unknown".

### How it should feel

Like a credit on a book's title page: there, correct, quiet. One more optional box when starting a game, already filled
when we can know it, never a hurdle.

### Where things are (from a read of the code, 2026-12-30; check before relying on it)

- **Type and reader**: `src/data/games.ts:15-53`, `src/lib/game-row.ts:46`. **Table**: `20261020000000_init.sql:54`,
  extended by `20261130000000`.
- **Made at** `/start` (`StartGame.tsx`, `start_game`, latest in `20270104000000:479`). **Edited in** `GameSettings.tsx`,
  `src/lib/game-settings.ts:42`, `ship_game`. Column-grant pattern: `20270106000000`, `20270107000000`.
- **Notices today**: `src/components/home/HomeFooter.tsx:23`, the dismissible "fan-made" line in `HomeHooks.tsx:89`.
- **Checks**: `supabase/tests/start-game-check`, `game-settings-check`; unit `game-row`.

### Decisions

- **The migration**: a nullable text column with a length check, the narrowest grant that lets the settings path write
  it, and the functions that must carry it. Follow CLAUDE.md's Safety rules 1 to 6 and 9, with a pglite check that tries
  the direct write as `anon`, a stranger and a new game's starter. Newest migration on main is
  `20270116000000_sheet_numbers.sql`: date yours after it.
- **Filling it by itself**: there is no game-database lookup in the code, and a new outside service is a cost and a
  dependency. So: not in this build. Report what it would take (which free source, its terms, whether it needs a key),
  for Matt to decide.
- **Take away before adding**: the hand-written company names in the footer go. The new box at `/start` sits under the
  fold with the other optional details if there is one; say where it went.

### Leave alone

Everything else about starting a game, the gems, share pictures, the Workshop's other settings. Nothing on the live
database: the local one runs the migration by itself under `npm run dev`.

### Proof

`npm test` (the new pglite check included), tests for the settings and start flows touched, pictures at phone size of the
game home's foot, the credits page and the start form, before and after. Full suite: **ask the manager before running it**
(another lane is working tonight).

### Finish

Specs updated (`docs/games.md`, `docs/home.md`, `docs/rewards.md` if the credits page is described there), build-log entry
(migration file named, "not yet run by Matt"), then report to the manager: lane, files, **the SQL in full**, checks, pictures.

---

## Build 74: what a pasted link and a search engine read

**State:** draft, 2026-12-30. Starts after Build 73 lands: both change entry rows (73 adds the hold, 74 makes rows links). **Bar:** 5. **Backlog:** standing item "What search
engines and link previews read". **Branch:** `build-74-link-previews`, from origin/main. **No SQL.**
Developers' credit (backlog 15) is its own small build after this one, because it needs a column Matt runs.

### Why

Village content has to be useful where it's posted (Discord, Reddit), and a regular gamer has to be able to find an item
by searching for it. Entry, Page, tier list and plan links already preview well. The rest doesn't: a search engine that
doesn't run scripts sees an Items Page of 374 entries as a heading and a blurb, and a pasted forum link says only "Village".

The person: someone in a Discord channel who sees a pasted Village link and decides in a second whether to tap it; and
someone who types "killing edge fortune's weave" into a search box.

### What should be true after

1. **An entry's words are in the page a crawler gets**, without running scripts: its name, its fields' text, where to
   get it. The same for a Page (each entry's name, as a real link to the entry) and a guide. Measure: fetch the HTML with
   scripts off and count entries named and linked: Items 0 of 374 today, target all of them.
2. **Every public page says what it is when pasted**: its own title, a one-line description, and a picture. Today these
   say "Village" or have no picture: `/forums`, `/forum`, `/talk`, `/builders`, `/start`, `/concern`, a game's forums,
   credits pages, shared sheets and maps, profiles. One shared helper builds title, description, Open Graph and Twitter
   together, so a page can't set one and lose the picture (Next replaces `openGraph` whole).
3. **A pasted chat link previews as that chat**: its title, the forum and game, a first line. Chats are `?chat=` read in
   the browser today, so every one previews as its forum.
4. **One address per thing**: a canonical on entries, Pages and guides (share links add `?v=`, and `?e=block.entry`
   redirects to a second form).
5. **What shouldn't be found isn't**: `robots` keeps crawlers out of `/api`, `/og`, `/embed`, the Workshop, staff, lab,
   sign-in; every page of a game that hasn't launched is noindex, not only its home (`docs/games.md` already says so);
   a spoiler entry's name is not in a title a search result would show.
6. **A sitemap** of what should be found.

### How it should feel

A pasted link looks like someone made it on purpose: the game, the thing, one useful line, a picture in the game's
colours. A search result reads like the answer, not like a site's name.

### Where things are (from a read of the code and two local builds, 2026-12-30; check before relying on it)

- **Defaults**: `src/app/layout.tsx:27-37`; site address `src/lib/site.ts:2` (falls back to the vercel.app name).
- **Pages with their own tags**: `(app)/page.tsx:14`, `[page]/page.tsx:22`, `[page]/[item]/page.tsx:41`,
  `tiers/[list]:30`, `plans/[plan]:27`, `credits:34`, `(forum)/forum:15`, `workshop/page.tsx:17`.
- **Pictures**: `src/lib/og-card.tsx` (`villageCard`), `og-tiers`, `og-party`, `og-share.tsx`,
  `src/app/og/[game]/[page]/[item]/route.tsx`; fonts in `src/lib/og-fonts`, logo `src/lib/og-art/header-mark.png` (used as it is).
  `opengraph-image.tsx:5` says it covers every page without its own; credits and game forums get none.
- **Why entry text is missing**: `useSearchParams` in `useOpenEntry` (`src/components/app/entries.ts:69`) pushes the
  list out of the server's HTML. Entries are buttons, not links (`Items.tsx:601`, `Characters.tsx:403`, `Guides.tsx:169`).
  Guides send their words through `connection()` (Build 59): check what a crawler really gets.
- **Chats**: `GameForum.tsx:38`, `VillageForum.tsx:41`.
- **Reads that add no query**: `getApp` and `findGame` (`'use cache: remote'`, `app-read.ts:37`, `games-read.ts:15`).
  Tier list Blocks make three calls of their own.
- **Tests today**: `e2e/share-cards.spec.ts` (Fortune's Weave Block links only), `home-new.spec.ts:315`.

### Decisions

- **Cost comes first.** Vercel's saved-page writes were at 154,000 of 200,000 on 2026-12-30, and each entry a crawler
  visits is about one saved page, again after every deploy or publish. So the sitemap lists the homes, every game's
  Pages, guides and forums, **not every entry**; crawlers reach entries through the Pages' links. Say in the report how
  many saved pages a full crawl of one game would write, and whether entry pages could be served without being saved.
- **Entry links must not break the tray.** A tap still opens the entry over the list as today; the link is what a
  crawler, a middle-click and "copy link" get.
- **Open, default yes**: a spoiler entry's title reads "Spoiler: <Page name>" for search engines and previews.
- **Open, default no**: JSON-LD structured data. Report what it would take; don't build it.
- **Take away before adding**: nothing new is drawn on any screen. Remove the three separate ways pages build their
  tags in favour of the one helper.

### Leave alone

How entries open for a player, the look of the existing share pictures, the forums' design, the database, sign-in.
No live-site crawling or measuring: local builds only (`node scripts/test-site.mjs 3202`).

### Proof

- A test that fetches each kind of page from a built copy with scripts off and checks title, description, canonical,
  picture (a real 1200 by 630 PNG) and noindex where due; and the counts in item 1, before and after.
- `robots.txt` and the sitemap read back and checked against the list in item 5.
- Page-jump time and long tasks on Items and Pokopia's Pokémon before and after (`node scripts/perf-phone.mjs`):
  putting the words in the HTML must not slow the page. Stop rule: if it costs more than 10%, report and stop.
- Pictures of how five links look pasted (a mock of Discord's card is enough): entry, Page, game forum, a chat, credits.

### Finish

Specs updated (`docs/forums.md`, `docs/games.md`, `docs/database-use.md`: its "over a thousand pages" line is out of date).
Rebase, full suite once, build-log entry, report to the manager: lane, files, "No SQL", the numbers, what's left.

---

## Build 73: My play, slice 1: hold an entry to mark it

**State:** running (started 2026-12-30). **Bar:** 1.
**Backlog:** note 6, "The planning pass". **Branch:** `build-73-my-play`, from origin/main. **No SQL in this slice.**
**Picked by Matt** from pictures 4 (`.claude/town/options-4.html`): 1c, press and hold, no button; from pictures 5: the
inner ring; from pictures 6 (`.claude/town/options-6.html`): styling 1, the cut gem.

### Why

Matt: "In general we overdo it on these big pill buttons everywhere." He wants one way to mark any entry for yourself,
that takes no space, and whose marks fill the Planner by themselves. On his pick: "Let's visually differentiate things
that can be held for the planner to add, such as an outline or texture on the icon, etc. and tie it back to the planner
itself."

The player: between fights, phone in one hand, sees a sword or a unit and wants to say "got it" or "she's in my party"
without opening anything or hunting for a pill under the card. Today that is 1 tap after scrolling on a card, 3 from a
list, behind four different pills with four wordings.

This slice is everything that needs no database change. Slice 2 (its own prompt, with a migration Matt runs) adds
"Remind me", "Use with…" (a saved link between two entries), the cap on `player_marks`, the Planner drawn from those
links, its Cards view, and Set up by ticking Blocks.

### What should be true after

1. **Holding an entry opens My play**, on its card, its row in a list, its tile and its grid picture: a small menu by the
   finger with the marks that entry can take today. "I have it" (the tick that "Mark as got" and "Mark as recruited"
   write now, same stored key, so nobody's ticks are lost) and, for a unit on a Planner's roster, "In my party" (a
   switch; the menu stays open so two things can be done in one visit). With a mouse: right-click, and a keyboard way in.
2. **One hold, one menu.** Holding an entry's card already opens Discussion, Fix, Share and Report a concern
   (`Talk.tsx`). Those rows stay, under the My play rows, in the same menu. A hold never opens two things.
3. **The mark is the cut gem** (pictures 6, styling 1: open that file and match it): the ring inside the icon's edge is drawn
   as the bevel of a cut gem, lit from the top left like the logo's gems, in shades of the icon's own colour, no new colour.
   Mid-hold the light flips, so it looks pressed in; once marked it catches more light and wears its small mark. On a pale
   picture tile it is the same bevel on the rounded square (weakest there: if a portrait fills its tile the bevel goes on
   top; show Matt both). **Matt, on seeing it: "Might need to add a diagonal shine or something to square icons tho, they are
   harder to identify."** So the square tile gets something more than the bevel, a still diagonal glint across a corner like light
   on glass, quiet enough for a list of 394: bring two or three strengths as pictures beside the hexagon, at list size. In Fantasy, where gems are already shaded, make sure it still reads. The logo files are not touched
   or copied: this is drawn from `hexagon()`. It is on the icon of every entry that can be held for My play,
   and on the Planner (its Page symbol, its empty spots, its header), so one teaches the other. It changes once the
   entry is marked. Entries with nothing to mark show nothing. It never looks like the split outline, the amber
   "editable" dashes or a ghost's hatch.
4. **The pills are gone**: "Planned for X", "In your party", "Mark as got", "Mark as recruited". What they said is the
   small mark on the icon and one quiet line on the card ("With Anna", "In your party"), with Undo beside it for a moment
   after a change.
5. **A newcomer learns it without words**: on a pause, the icon presses itself in and the menu peeks, twice at most and
   never again once they've held one (`useHint`).
6. **Taps**: from a list, a hold and 1 (3 today). From a card, a hold and 1 (1 after scrolling today: the one honest
   loss; say so in the report with the measured numbers).

### How it should feel

Like picking something up. The icon gives under the finger at once (under 0.1 s), the menu is there by the time the hold
completes, and letting go without choosing does nothing. In a list of 394 the marks are quiet enough that the list still
reads as a list. Nothing about it needs reading.

### Where things are (from a read of the code, 2026-12-30; check before relying on it)

- **Ticks**: `src/components/app/entries.ts:114-194` (`useTicks`, `flipTick`), keys `got:block.entry`,
  `recruited:block.entry` (`tickPrefix`, `src/lib/entry-links.ts:131`); device copy `village:<game>:ticks`; table
  `player_marks`. Do not add a new kind of mark to that table in this slice.
- **Party**: `src/components/planner/` (`useParty.ts`, `usePlan.ts`, `PartyMark.tsx`, `Planner.tsx`); saved through
  `save_party_plan`. "In my party" only for a Planner with a roster, and it needs the route where the Planner is per route.
- **The pills**: `planner/PartyMark.tsx:32-50` (drawn at `app/CharacterCard.tsx:181`), `app/EntryPanel.tsx:196-210`,
  `app/Characters.tsx:373-380`. `e2e/videos.spec.ts:209` finds "Mark as got" by name. Small states already on rows:
  `Items.tsx:466`, `Characters.tsx:409`, `LongList.tsx:36`, `Blocks.tsx:332`.
- **The hold**: `src/components/chat/useHold.ts` (450 ms, haptic, scroll-safe, cancels the tap) takes one element. Every
  entry row already carries `{...entryMark(block.id, entry.id)}` (`app/find-entry.ts:8`), so one listener per Page can
  serve every row; it needs a delegated variant of `useHold`, not a second helper. Not covered by `entryMark` today:
  `EntryPanel` cards, the Characters strip, search results. The menu is `Popover`; pop-ups over the page use `SkinPortal`.
- **The icon**: `src/components/EntryPiece.tsx` draws nearly all of them but doesn't know its entry, and is also used in
  the Workshop, chat and pickers, where the mark must not show. Items rows use their own `Glyph` (`Items.tsx:403`).
- **Clashes to settle**: the card's hold menu (`app/Talk.tsx:127,202-210`, `e2e/ways-in.spec.ts:80`); `Tip`'s 500 ms
  hold on controls and Items' symbol badges; the iPhone's callout and text selection (rows need what `.msg` has,
  `globals.css:691-695`); entries drawn as links keep the phone's own link menu; Characters' profile card swipes
  sideways (`Characters.tsx:312`).

### Decisions

- **What can be held, in this slice**: an entry that has a tick today, or is on a Planner's roster. Slice 2 replaces
  that with "Blocks the builder ticked for the Planner".
- **Checklist rows keep their tick box**: it is already one tap. No hold there.
- **Open, default yes**: on the card, "I have it" loses its one-tap pill. If the measured cost reads badly, keep a
  single small tick on the card's icon that works with a tap, and say so.
- **Open, default no**: showing "212 of 394" on a Block's header. It belongs to slice 2.
- **Take away before adding**: four pills and the Planner's separate "In your party" wording go; one menu and one mark
  come in.

### Leave alone

The Planner's own screen, Set up, Sheets, the three "what's next" lists, `player_marks`' shape, plan sharing, the
Workshop, the forums' message menu, the logo files. No migration. Fortune's Weave's own words in `my-run.ts`,
`deadline.ts` and `planner.ts` are slice 2's.

### Proof

- Browser tests, phone and computer: hold a row, a tile, a grid picture and a card, tick and untick, add to and take
  from the party, the old ticks still show, signed out and signed in; right-click and keyboard; the card's Discussion,
  Fix, Share still reachable (`ways-in`); the hint plays twice at most. A new spec, `e2e/my-play.spec.ts`.
- Measured at 390 by 844 on Fortune's Weave's Items and Pokopia's Pokémon: taps before and after from a list and from a
  card; time from finger down to the icon's response and to the menu, CPU slowed 4 times (targets 0.1 s and the hold's
  450 ms); dropped frames scrolling the 394 list with marks on, against Build 72's numbers (27 of 225 in the grid).
- Pictures before and after, all three skins, in `.claude/shots/build-73/`.
- A real iPhone can't be tested by a worker: list what Matt should try by hand (hold a row while scrolling, hold a row
  that is a link, hold with the page mid-glide).
- Stop rule: three failed tries at the iPhone callout or the scroll clash, report what's left.

### Finish

Specs updated (`docs/blocks/planner.md`, `characters.md`, `items.md`, `docs/app-design.md`, CLAUDE.md's Tooltips and
Workshop-simplicity lines where a hold is described). Rebase, full suite once, build-log entry, report to the manager:
lane, files, "No SQL", the numbers, the pictures, what's left for slice 2.

---

## Build 72: long lists you can get through, and pictures shown whole

**State:** running (started 2026-12-30). **Bar:** 1. **Backlog:** notes 4 and 7. **Replaces** Build 64 (placeholder hexes).
**Branch:** `build-72-long-lists`, from origin/main. **Picked by Matt** from the options page (`.claude/town/options-2.html`): 1A and 2B+A.

### Why

Matt, on Pokopia's Pokémon list (394 entries; a small picture inside a solid blue hexagon, a name, one line): "This looks
bad. Maybe we need to reconsider how images are displayed in blocks." And: "it feels like just an infinite scroll, surely we
could handle this better? Maybe the convenience to jump to a letter, and/or re-sorting as smaller tiles past a certain
quantity of entries." On the rule that every entry is a hexagon piece: "I'm indifferent about that brand rule, I just like
tying things together when it makes sense to do so."

The player: mid-game, phone in one hand, looking for one entry or browsing for one that fits. Today about 7 entries fit a
phone screen, so 394 is about 52 screens. The comparable to beat is a Pokédex list on a big Pokémon database site on a
phone: picture-led, many per screen, a quick jump.

### What should be true after

1. **An entry with a real picture shows it whole** (option 1A): on a pale tile in its Page's colour, never clipped by the
   hexagon and never fighting a solid colour. An entry without a picture keeps today's solid piece with its symbol or
   initials. The two sit well side by side in one list. This is one shared change, wherever a list or card shows an
   entry's small picture; map pins, share pictures, the front page's gems and the logo keep the hexagon.
2. **A long Block opens as a picture grid** (option 2B): past a set number of entries (start at 60, one setting), four
   across on a phone, each tile the picture and the name. A grid/list switch sits where the view switch is today and
   explains itself without words. Target: at least 16 entries on a 390 by 844 screen at the top of the list (today about 7).
   A Block under the number looks and behaves exactly as today.
3. **Any letter is one slide away** (option 2A's rail): while a long list is in name order, letters run down the right
   edge; sliding or tapping jumps there, with a large marker showing the letter and how many entries it has. In another
   order (say by number) the rail shows that order's steps or steps aside: your call, said in the report.
4. **Nothing is added above the first entry** (CLAUDE.md, "Take away before adding"): the switch replaces what's there.
   The first entry stays within the top third of a phone screen (Build 71's test).
5. **It holds up at 394**: scrolling stays smooth and pictures load as they come into view.

### How it should feel

Like flicking through a well-kept collection: picture-led, quick, calm. A little showy is fine in the grid; the list stays plain.

### Where things are

- The Characters Block and its Profiles / List views: `src/components/app/Characters.tsx`, `CharacterCard.tsx`
  (`opensAsList` switches to List past 12 entries). A builder's default view per Block (Build 53) is in Set up:
  `docs/workshop.md`, `src/lib/fields.ts`. Decide how Grid joins those views and that setting; don't strand a Block whose
  builder chose Profiles.
- The small picture or piece for an entry: `src/components/Piece.tsx`, `EntryIcon` and its callers; pictures in a field:
  `src/components/app/Pictures.tsx` (`EntryPicture`). Items' small tiles and rows: `src/components/app/Items.tsx`.
- The pinned rows and their offsets after Build 71: `src/components/app/PageView.tsx`, `useOffsets.ts`; a found entry must
  not land under them. View switches reset per visit (`useViewSetting`, CLAUDE.md "View settings"); anything sideways is a
  `ScrollRow`; tooltips only through `Tip`; one z-index scale.
- Skins: Pixel and Fantasy restyle pieces and tiles (`globals.css` from about line 1133, `src/app/skins/fantasy.css`).
- The database on this PC has no Pokopia. Don't add content to it. Build a `/lab` page with a made-up Block of 394
  entries (some with pictures, some without; reuse a few local picture files) to develop, test and measure against.

### Decisions

- **Open: which Blocks get the grid.** Default: every Block whose entries are shown as a list of pieces with names
  (Characters first; Items' own tiles stay as they are unless the shared picture change touches them). Say what you chose.
- **Open: tile size on computers.** Default: as many columns as fit at the phone tile's size, capped so names stay readable.
- The brand rule changes with this build: write the new wording (an entry with a picture shows it whole on its Page's
  tint; the solid piece is for entries without one) into CLAUDE.md, "The piece".

### Leave alone

Chat and forums, the header, the front page, the bottom bar. Build 71's rows except where the switch sits. No SQL expected;
if you think you need some, stop and tell the manager.

### Proof

- **Measure before and after**, same method, at 390 by 844: entries on the first screen and screens to reach the end, on the
  lab Block and on the longest real local Block. Scroll smoothness on the lab Block with the CPU slowed 4 times (dropped
  frames, worst frame), list against grid, three runs each, medians.
- **Tests:** a Block over the number opens as a grid and the switch goes to List and back; one under it is unchanged;
  the rail jumps to a letter and shows its count; an entry with a picture is whole (its natural ratio kept) and one
  without is the solid piece; the first entry is still in the top third; a searched entry lands clear of the pinned rows.
- **Screenshots**, before and after, phone and one computer width: the lab Block (top and mid-list, grid and list), a
  short real Block (unchanged), in Clean; the grid also in Pixel and Fantasy.
- Run only your own specs, one worker. **Never the full suite**: the manager schedules it.
- **Stop rule:** under 10% gain from another change, or 3 failed tries at one thing: stop and report what's left.

### Finish

Update `docs/blocks/characters.md`, `docs/app-design.md` and the brand rule. Add a build-log entry. One commit on your
branch: "Long lists: a picture grid, a letter rail, pictures shown whole". Report to the manager in under 25 lines: the
measurements, the Open choices you made, what changed in the shared picture piece and where it shows, tests and build
results, anything skipped and why, what needs a real phone, the branch and commit, and absolute screenshot paths.

---

## Build 71: the top of a game page gets out of the way

**State:** done, live 2026-12-30 (first Items entry 320 px to 210). **Bar:** 1. **Backlog:** notes 2 and 3. **Branch:** `build-71-page-top`, cut from
`claude/lane-a-63b-5e4f97` (Build 63b, which changes the same files and merges first).

### Why

Matt, 2026-12-30, about a game page on his phone: "the top quarter just feels bloated and distracting instead of pulling the
user to the tool." And: the Block tabs ("Weapons and magic", "Items") "are both critical and overlooked. I've accidentally
searched within one Block, not realizing it was in another below it." He is happy with the header and the breadcrumb row.

A player opens Items mid-game to look one thing up. Today, on a 390 by 844 phone, seven rows sit above the first item and it
starts about 320 px down. The same thing is named twice, twice over: the Block's name is in a chip and again in the Block's
header right under it; the first type ("Sword 24") is in a chip and again in the section header right under that.
Build 63 set the target "the first entry starts in the top third (281 px)" and met it on Units, World and Last chances,
but Items was never measured or tested.

### What should be true after

1. **On a phone, the first entry starts within 281 px of the top on every kind of Page**, in the Clean, Pixel and Fantasy
   skins: Items first (today about 320), and it must not get worse anywhere else. Aim for 240 on Items; report what you reach.
2. **Nothing at the top is said twice.** On a Page with several Blocks, the pinned Block row and the Block's own header
   don't both name the Block. At the top of an Items Block, the first type isn't named in a chip and again right under it.
3. **The Block row reads as "these are the Blocks on this Page", not as filters.** It should look like the heading of what's
   below, with the Block in view clearly the current one. It still scrolls the Page: tabs that hide the other Blocks
   were ruled out (docs/app-design.md, "Sticky chips, not tabs"), and that stays.
4. **Every tool that's there today is still one tap away**: Add ("+"), the "…" menu (Download, Share, Chat with its count),
   the hold menu on a Block, the route filter, the spoiler switch, each section's sort and filter, the stat column heads.
5. **Take away before adding** (CLAUDE.md). This build removes rows. It adds no new control, label or setting.

### How it should feel

Calm, and pulled straight to the tool. The answer is the first thing on the screen; the controls are there when reached for.
A player who has never seen the Page understands in one look that it holds two lists.

### Where things are (checked against the code, 2026-12-30)

Rows on a phone, top down, with today's heights on /g/fortunes-weave/items:

| Row | Drawn by | Height |
|---|---|---|
| Ink bar and path (leave alone) | `TopBar`, `PageLine` in `src/components/Logo.tsx`, `PageLine.tsx` | 80 |
| Page search | `PageSearch` (`src/components/app/PageSearch.tsx`), placed in `PageView.tsx` | 40 + 6 |
| Block chips, route, spoilers | `BlockChips` in `src/components/app/PageView.tsx` (pinned at `--header-h`; `CHIPS_H`, `--chips-h`) | 40 + 2 |
| Block header | `BlockView` in `src/components/app/Blocks.tsx`, `BlockHead.tsx` (`[data-block-head]`) | 32 + 12 padding |
| Type chips (Items only) | `src/components/app/Items.tsx` (`[data-chips]`, `CHIPS_H` 3.25rem, pinned at `--items-top`) | 52 + 8 |
| Section header and stat heads (Items only) | `Section` in `Items.tsx` (pinned at `--items-top` + 3.25rem) | about 44 |

Things that will bite:
- `[data-block-head]` holds the hidden Download, Chat and Share buttons that `BlockMore` clicks, the hold-menu host, and the
  h2 behind `aria-labelledby`. If the header row goes on phones, those need a home. The Block's name must stay a real
  heading for screen readers.
- Sticky offsets are spread out and must agree: `--header-h`, `--chips-h`, `CHIPS_H` (two different ones), `useOffsets`
  (measures `.top-bar` and the first `[data-block-chips]`, but doesn't watch the chips row for changes), the section
  header's hardcoded 3.25rem, and two fallbacks in `Items.tsx` (`jump()` assumes 52 when `[data-chips]` is missing;
  `useCurrentSection` assumes 0). Put the numbers in one place while you're there.
- `[data-entry]` scroll-margin counts only the header and Block chips, so an item found by search on Items can land under
  the pinned type row. Fix it if your change touches it; otherwise say so in the report.
- Pixel and Fantasy restyle `.app-block`, `.surface`, `.page-field`, `.top-bar` and `.path-strip` (Pixel in `globals.css`
  from about line 1133, Fantasy in `src/app/skins/fantasy.css`). Neither names the chip rows, so check both by eye.
- Tests that pin this area and must still pass, or be updated for an honest reason you report: `e2e/page-search.spec.ts`
  (the 281 check, pinned chips, one-Block Pages, the "…" menu), `e2e/items.spec.ts` (`[data-chips]` jumps, one visible "Sort
  and filter" per current section, stat heads), `e2e/jumps.spec.ts`, `e2e/header.spec.ts`, `e2e/tags.spec.ts`,
  `e2e/ways-in.spec.ts`, and the helpers `pageSearch` and `blockTool` in `e2e/helpers.ts`.

### Decisions

- **Search stays a visible box.** (The manager suggested folding it to an icon; not taken: it's the tool that stops people
  missing the other Block.)
- **Computers keep today's layout** unless a change falls out for free. This build is about phones (under `sm`).
- **Open: where the Block's tools go when its header row is gone on phones.** Default: in the pinned Block row, acting on
  the Block in view. If that can't be made clear, say what you chose and why.
- **Open: how the first type stops being named twice.** Default: your call, as long as each section's sort and filter and
  the stat heads stay where the eye expects them. Show it in the screenshots.

### Leave alone

The ink bar and the path row. The bottom bar and Home button. Search's behaviour and scope. Chat, forums, the Workshop.
The database: no SQL is expected; if you think you need some, stop and tell the manager.

### Proof

- **Measure first, with the same method before and after:** at 390 by 844, the y of the first entry on Fortune's Weave's
  Items, Units, World and Last chances, Pokopia's Pokémon Page, and one Page each with a Checklist, a Guides and a Classes
  Block, in Clean; Items and Units also in Pixel and Fantasy. Put the table in your report.
- **Tests:** extend the 281 check in `e2e/page-search.spec.ts` to Items and to each Block type measured above. A test that
  each Block's name and the first type appear once in the visible top of the Page. All the specs listed above pass.
- **Screenshots**, before and after, same Pages, phone width: Clean, Pixel and Fantasy for Items; Clean for the rest.
  One of Items at computer width to show it didn't move.
- **Speed:** `node scripts/perf-items-scroll.mjs` no more than 10% worse than before. Loud: only after 4pm.
- While working, run only the specs for what you changed, on your own port. **Do not run the full browser suite**: the
  manager schedules it (one at a time across all chats).
- **Stop rule:** stop when another change would gain under 10% of the remaining gap, or after 3 failed tries at one thing,
  and report what's left.

### Finish

Update the specs that describe this (`docs/app-design.md`, "A lighter top" and its measurements; `docs/blocks/items.md`,
whose per-section search text is already out of date; the "Block header" rule in CLAUDE.md). Add a build-log entry in the
format CLAUDE.md gives. Commit once on your branch: "Page top: nothing said twice, first entry in the top third". Then
report to the manager in under 25 lines: the measurement table, what you removed, the two Open choices you made, test
results, anything you skipped or changed from this prompt and why, and what needs a look on a real phone.
