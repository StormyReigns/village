# Backlog

Matt's notes, sorted by the manager chat. Newest batch first. Each note keeps Matt's meaning in a line or two, its track
(small fix, build, or parked until after the freeze), the launch bar it serves, and its state.
Builds get their full prompt in `docs/builds.md` when they're next up. Security findings never go here: they stay in `audit/`.

States: **new** (not started), **covered?** (an earlier build may already do it: check before writing anything),
**next** (prompt being written), **running**, **done**, **parked**.

## Batch 7 (drop box, emptied 2027-01-01, 4:15pm)

| # | Note | Track | Bar | State |
|---|---|---|---|---|
| 52 | **The Lab's board meeting:** Matt wants to answer each drop box note there, and wants set times when updates land (for example 3:30pm each day, or the earliest chance after). | The Lab (not Village's stack) | none | new: for The Lab's chat. The manager's side: refresh the floor and the reports by 3:30pm daily from 2027-01-04. |
| 53 | **The Lab: the air effects** (particles, bugs) turned down a little. | The Lab, small fix | none | new: for The Lab's chat |
| 54 | **Pinning and bookmarks in chats:** a message pinned to a chat for everyone, or for yourself, and bookmarks for yourself. "What makes sense, and what is value added?" | Build (options first; SQL likely) | 3 | new: after the freeze. Answer the question first: compare Discord and Slack, say what each would replace here. |
| 55 | **A moderator pointing people at work:** can a moderator highlight an entry or Block in the forum so people work on it? What helps a game's moderators steer its growth? | Build (look first) | 3, 5 | new: start by listing what a moderator can do today (the Workshop's "needs" lists, # cards in chat), then options. |
| 56 | **The forum feels like a white wall:** a little depth or texture, nothing busy. | Small fix (pictures first) | 3 | new: three quiet options for Matt to pick from, every skin. |
| 57 | **The front page on a computer wastes space:** as you scroll, the games could move to the left of the forum content instead of staying on top. | Build (pictures first) | 2 | new: goes with Build 90's front page work. |
| 58 | **A note on a video:** the adder says why it's here ("an alternative strategy", "uses Holy Bark, works the same"), shown like a speech bubble tied to the video. | Build (SQL: one column) | 1 | new: joins the video notes below. |
| 59 | **A poll in an entry's own chat never reaches the front page** (Matt, 2027-01-01, a poll added to Alexandra's chat). The front page lists forum posts only (`forum_list`, `post:` threads), and shows what a post's first message holds; an entry's chat (`card:`) and a reply's poll or picture aren't drawn there. | Build (pictures first) | 3, 5 | new: decide whether an entry's chat with something in it (a poll, a picture) belongs on the front page and the forum lists, and how it reads there. |
| 60 | **On a phone, a hold too near the rank letter on a Profiles card sets that button off** (Matt's iPhone, 2027-01-01). | Small fix | 8 | **done 2027-01-01** (train M; Matt tried it on his iPhone) |
| 61 | **Pixel's strip above the header is a shade off the bar** in the installed iPhone app (Matt, 2027-01-01). | Small fix | 1 | **done 2027-01-01** (train M; Matt tried it on his iPhone) |

## Batch 8 (drop box, emptied 2027-01-02, about noon): the forums as a map of the app

Matt: "mostly chat related and it might involve a sizeable structuring". Notes 63, 64, 66, 70, 71 and 72 are one thing: the forums
should follow the app's own shape (Village, game, Page, Block, entry), and getting around them is hard today. One study first
(what exists, what each note needs, pictures), then builds.

| # | Note | Track | Bar | State |
|---|---|---|---|---|
| 62 | **The bottom bar no longer shows that it scrolls**, most of all in Clean. | Small fix (pictures: two quiet cues) | 8 | new |
| 63 | **From Pokopia the green bubble opens Village > Forums, not Pokopia's forum**, and on a computer there's no good way back to Pokopia: the navigation stays on a phone but not on a computer. "The forum button doesn't account for the page I'm on, which it should." | Build (the forum study) | 3, 5 | study running |
| 64 | **A card opened away from its Page** (Ornius Rider from Recent on Fortune's Weave's home) has no way to its own Page (Classes) without leaving where you are. | Build (the forum study: the path) | 5 | study running |
| 65 | **A search that finds nothing** should offer to add it or ask for it. | Small build | 8 | new |
| 66 | **Hidden filters on Units:** a group filter can be on with nothing in view saying so. Review filter visibility as a site standard. | Audit then small fixes (CLAUDE.md, "Remembered filters") | 1 | new |
| 67 | **Credit, reviewed as a whole:** encouraging sources, crediting builders. | Review (docs/rewards.md) | 5 | new |
| 68 | **Group filters on a phone** (Fortune's Weave's Units: "Promised One's Army"…): the sideways pills don't work well; maybe one "Filters" dropdown or sheet. | Build (pictures first; with 66) | 1 | new |
| 69 | **An entry's path leaves out its Page and Block:** "Village > Fortune's Weave > Alexandra" should be "Village > Fortune's Weave > Units > Units > Alexandra", or "… > Alexandra" for short. | Build (the forum study: the path) | 5 | study running |
| 70 | **Some Blocks have no chat** (Unit tiers). | Build (the forum study) | 3 | study running |
| 71 | **At the top of every forum, a comfortable way to its immediate sub-forums:** from Village each game, from a game each Page, from a Page each Block, from a Block every entry. "Navigating the forums on their own is very challenging, and this is a big detail." | Build (the forum study) | 3 | study running |
| 72 | **A thin front page** (5 cards while the forums are young): Matt to pick A leave it, B every unanswered starter, C staff also see seed. | Small fix | 2 | waiting on Matt |

## Batch 1: 2026-12-30

| # | Note | Track | Bar | State |
|---|---|---|---|---|
| 1 | **Forum button doesn't stand out**: after Build 61 it just looks like a selected tab. Make it a coloured-in chat bubble. Two reasons: it encourages use, and on the endlessly looping bar it's a fixed point to find your place by. Changes CLAUDE.md's "Forum tab, whose gem is always filled". | Small fix | 3, 5 | new |
| 2 | **The top quarter of a game page on a phone is bloated**: it distracts instead of pulling the player to the tool. Breadcrumb placement and space are good; the rest needs optimizing. Matt's screenshot (Fortune's Weave, Items, about 510 px wide, already showing Build 63's page search) has seven rows before the first item: header, breadcrumb, search, Block chips, Block header, type chips, section header. "Weapons and magic" shows twice and "Sword 24" twice. | Build | 1 | new: Build 63 did not solve it. Target stays "first entry in the top third of a phone screen". Direction to test: the Block chips become the Block's header (one row, not two); type chips and the section header merge; search folds to an icon until used. One build, after lane A lands. |
| 3 | **Block tabs ("Weapons and Magic", "Items") are critical and overlooked**; Matt has searched inside one Block not realizing the answer was in another below. | Build | 1 | partly done: Build 63's search now covers the whole page by default. The chips still read as filters, not as "there are two Blocks here". Solve with note 2 (the chips become the Blocks' header, looking like tabs). |
| 4 | **Oversized Blocks feel like an endless scroll** (Pokopia's Pokémon, about 394 entries). Ideas: jump to a letter; switch to smaller tiles past a certain number of entries. Look deeply: one answer for every big Block. | Build | 1 | new |
| 5 | **Logo quality**: looks like it lost sharpness in a recent update. Make sure it's visually optimized and protected. | Small fix (look first) | 1 | new |
| 5a | **An extra hex in the logo** with the builder's split outline (pink and ink), to tell the story better. Space is the worry: under the purple book it would block the back/forward arrows (which stay, open to adjusting); or behind the "v" of "village". | Design mockups first | none | parked: the logo had five rounds on Dec 28 and 29, and CLAUDE.md fixes the approved files. Mock up options after the freeze, change nothing until Matt picks. |
| 6 | **Planner needs a strong, thoughtful pass**: it doesn't feel like something Matt would use. Goal: a Block that helps you take notes and plan ahead, without being a literal notepad. Sheets gets similar investment. Matt's four jobs (2026-12-30): plan what each unit equips; plan who's in the party, maybe in order or by position; don't miss rare finds and events; track collections. It needn't be one Block, and may be several pages depending on the game. "Taking away is generally better than adding." | Build (design first) | 1 | new: start by mapping the four jobs to what exists (Planner's party and builds, Checklist, Last chances, Timeline, Collection, Sheets) and say what to merge or remove before proposing anything new. |
| 6b | **Every Block gets checked against the vision** eventually: does it replace something players make by hand, or get a regular gamer the answer faster than a wiki? | Audit (part of A1) | 1 | new: add a Block-by-Block table to the A1 run |

## Urgent: Vercel's page-cache allowance at 75% (2026-12-30)

Vercel mailed that the free allowance for saving cached pages is 75% used; projects pause at 100%. No reset date given.
**Confirmed on Vercel's Usage page, 2026-12-30:** ISR Writes 154,330 of 200,000, counted over a rolling 30 days (no
reset: each day drops off 30 days later). Near zero until mid-December, then about 20,000 to 30,000 a day from the 26th,
when Pokopia's entries arrived. At that pace about two days were left. **Fix written, not yet built or pushed:** the
entry-link page (`[page]/[item]/page.tsx`) now makes one page per game ahead of time, the rest on first visit. Build
and quick tests after 4pm, then push alone. Also seen: Fast Origin Transfer 4.87 of 10 GB; Deployment Storage 71.6 GB
(check its limit). What the code shows:

- **Most likely: every deploy rebuilds every page.** Eleven routes prerender at build, including one page per entry
  (`src/app/g/[game]/(app)/[page]/[item]/page.tsx`). An older local build made 746 pages for two games; with Pokopia it is
  far more. December had about 247 pushes to main. Pages times deploys is the bill, and each preview branch adds a full build.
- **Also possible:** the short-lived caches (about 15 reads kept "minutes", rewritten whenever someone or some bot asks)
  and the 2026-12-28 move to `'use cache: remote'`.

Until it resets: push to main as rarely as possible (batch merges into one push), no preview branches. Fix to write as a
build: build only a handful of pages per game ahead of time and let the rest be made on first visit; then lengthen the
"minutes" caches that don't need to be fresh. Bar 7 (reliability and cost, A10).

## Batch 2: 2026-12-30

| # | Note | Track | Bar | State |
|---|---|---|---|---|
| 7 | **Pictures inside the hex look bad** (Matt's screenshot: Pokopia's Pokémon list, Pixel skin, the new bulk images). The art is small, clipped by the hex and fights the solid blue behind it. "Maybe we need to reconsider how images are displayed in Blocks." Touches a brand rule (every entry is a piece) and Build 64 (type-tinted placeholders). | Build (design first, mockups for Matt) | 1 | new: do together with note 4 (oversized Blocks), since both are "how a long list of entries looks". Direction to mock up: a real picture shows whole and larger on a quiet tile; the solid hex stays for entries without a picture. Matt (2026-12-30): indifferent about the "every entry is a piece" rule; he likes tying things together where it makes sense, so the hex is free to go where it hurts the picture. |
| 8 | **On a computer the Forum link is almost a sub-button** (Matt, 2026-12-30, screenshot of Pokopia's sidebar in the Pixel skin): Forum sits under the Pages as a small text link beside Workshop and "Village square", while every Page is a big tile. Same goal as note 1: Forum should stand out on every screen size. In the same screenshot the header logo is cut off at the top of the bar (see note 5). | Small fix (with note 1) | 3, 5 | new |
| 9 | **The line at the top of the front page is useful but unattractive** (Matt, 2026-12-30, on Build 63b's "Companion guides for your games, written and checked by players"). It also shows that the search bar and the list of games should be tied together better visually: today they read as separate things. | Small fix | 2 | **picked 2026-12-30: option B2** (the dark stage, a reflection under each gem, the search under the gems reading "Don't see your game? Find it or ask for it"; built so the order can swap once there are many games). Queued behind the small-fix batch. |
| 10 | **The green chat bubble over "village" sits in an odd place** (drop box, 2026-12-30): it used to be close to the "e", to its right. It also isn't always there and Matt can't tell why (since Build 61 it is hidden on phones inside a game, where the Forum tab carries the count; nothing says so). Decide one rule a person can predict, and fix its place against the new logo. | Small fix (with notes 1, 5, 8) | 3 | new |
| 11 | **What sits under each game gem on the front page** (Matt, 2026-12-30, picking option B2): players know the game from its title, so the strip should earn its place. Things they might want: release date, console, how many drafts are open. Look into what is practical. Today: platform and kind, then entries and updates waiting. | Small fix (options first) | 2 | new |

## Batch 3: 2026-12-30, evening (drop box)

| # | Note | Track | Bar | State |
|---|---|---|---|---|
| 12 | **Pictures inside the front page's gems are hard to make out.** They were meant to look like they appear inside the gem, "like a crystal ball showing a fortune". Matt thinks the gems were made smaller at some point and the pictures went with them. | Small fix (look first: before and after pictures) | 2 | **done 2026-12-30** (small-fix batch 2) |
| 13 | **The dropdown in the search bar should look like part of the bar**: the whole thing white, a short divider, then the choice with a subtle chevron. | Small fix | 1 | **done 2026-12-30** (small-fix batch 2) |
| 14 | **The front page's forum view should show what posts hold** (charts, pictures, cards). Matt wasn't sure it was tracked. | Build | 3 | after the freeze: it is Build 66's ground (home feed). Add this note to that build's prompt when it's written. |
| 15 | **Credit to each game's developers.** At least an optional field when a game is made; best if it fills itself from the game's name. | Build (a database change: one column) | 5 | new: goes with "what link previews and search engines read" (stack item 6), which touches the same game details |
| 16 | **"Your next game?" will be pushed out of sight** once there are more games, because it always sits at the right end. Align left, or make it always the third gem. | Small fix | 2 | **done 2026-12-30** (small-fix batch 2) (always third: it stays on a phone's first screen) |
| 17 | **The old logo is still the browser tab's icon and the phone's app icon**, though Matt asked for it to go. | Small fix (look first) | 2 | **done 2026-12-30** (small-fix batch 2). The icon files in the repo were remade on 2026-12-29; find what still serves the old one (a stale file, the phone app's saved copy, or Matt's browser) |

## Trust levels (bar 6): Matt's picks from options 11 (2026-12-31)

The options page: `.claude/town/options-11.html` (https://claude.ai/artifact/4KNNkmpmQ6MTCnG3JTKFFV). His answers, in his words:

| Question | Pick | What he added |
|---|---|---|
| 1. Levels | **1B** | "but also ensure mods have the ability to add/remove" (a moderator can give or take a level by hand) |
| 2. A new account's first days | **2B** | |
| 3. What a vote weighs | **3C** | "but expect this to change over time. It might be useful to add ArchMod tools to modify this (per game, or for the whole site)": the thresholds are settings, like the limits in `docs/staff.md`, "Settings" |
| 4. The automatic first pass | **4B** | "let's give all mods the ability to add a 'free pass' to an individual for a set amount of time. Removes restrictions so they can work unimpeded." |
| 5. Reports | **5B** | |
| 6. What players see | **6C** | "but let's be sure to use appropriate verbiage across the board, not just 'not trusted'": every level and state gets a kind, plain name |

| # | Note | Track | Bar | State |
|---|---|---|---|---|
| 42 | **No Market Day** (Matt, 2026-12-31): "I don't think we need a market day? We just need a way to handle stale drafts." So: drop the weekly Market Day (CLAUDE.md "Rewards", `docs/rewards.md`, the Market Day thanks, the word in builder tools), and design what happens to a draft nobody settles (how long it waits, who is nudged, when it closes and what its author is told). Say what Market Day did that still needs a home. | Build, with trust levels; options first for the stale-draft rule | 6 | new |

## Video build (collecting; Matt is still dropping notes, 2026-12-31)

Matt: "I'm dropping a lot of video player-related feedback as I work them into the apps. If you have any video work planned, it
might be worth combining." One build from all of these, pictures first where the look changes. Don't pick them off singly.

| # | Note (Matt's words, shortened) | Kind | State |
|---|---|---|---|
| 39 | "After deleting a video I wasn't able to re-add it. I get the error 'That video is already on this entry.' after confirming it was removed." | Bug: find where the removed one is still counted (may need SQL) | cause: `remove_video` only marks the row removed and `unique (card_id, youtube_id)` still counts it, on purpose. Fix needs SQL: an `add_video` function that brings back a row you removed yourself (or as a moderator); a moderator's takedown still holds |
| 40 | "I don't have a way to adjust the starting timestamp on videos." | Missing control | today a link's t= is read and "Start at" shows once the link's card has loaded, but its number keypad has no colon on an iPhone (no-SQL fix); after adding nobody can change it. Needs SQL: `set_video_start` for the adder and moderators, reusing the `StartAt` box |
| 41 | "Video thumbnails can be useful, not just the video itself. When only a single video is present, let's use the large view that we have when multiple videos are present." | Look | cause: `Videos.tsx:125` gives a lone video the small `VideoRow`; always use `VideoCard`. No extra requests, about 200 px taller on a phone. Matt: the big picture only, no row under it |

## Small-fix batch 5 (collecting)

| # | Note | Track | Bar | State |
|---|---|---|---|---|
| 38 | "I added image as a field to habitats, but when I click the pencil on a habitat card, there's no way to add an image." (Pokopia; the card's Fix editor doesn't offer a picture field a builder added.) | Small fix | 1 | cause: card mode opens only fields the entry already has something in (`EntryForm.tsx:232`), so a new field hides under "More fields", which doesn't say what's inside. Fix: always open a shown Picture field, and the button names what it holds. Separate gap: a Checklist entry's own small picture has no input at all (habitats is a Checklist): Matt meant the field he added in Set up; the Checklist picture stays a separate, smaller gap |
| 43 | "I can't tell what sort of block is used for Habitats in pokopia. This should be very apparent within the Workshop." | Small-fix batch 5 | 4 | new |
| 44 | **Pokopia's Habitats (a Checklist) is impractical for what a player wants** (Matt, 2026-12-31): two buttons, "With what I have" and "Brings someone new", that he doesn't know how to use ("I assume I have to mark items as I have... since it's not intuitive, I imagine nobody will use it"). "As a gamer I want to quickly find the name/num of the habitat I'm looking for and then immediately see an image example and/or list of items required + description of how to assemble, as well as which pokemon can be obtained by it. Right now I have a bunch of numbers, dots and lists, multiple clicks to get what I need." Judge it as design for any game (a recipe-like thing: what you need, how to make it, what it gives), not Pokopia's data. | Matt picked 1B (picture grid), 2A (no buttons), 3A (a recipe look on the Checklist): Build 83 | 1 | new |
| 45 | A full-screen option for the production floor. | Matt's own floor project (he is preparing it and will hand it over) | 8 | new |
| 46 | **A one-off "first draw didn't match the server" error (React 418)** on a guide page at phone width: `ghosts.spec.ts:178` failed once in a full run on 2026-12-31 and then passed 81 of 81. The same error showed in chat and forum tests the night before. Likely something drawn from the clock or the device on first paint. Find it before it becomes a flicker players see. | Small fix (find the cause first) | 7 | **built 2026-12-31** (`ux-fixes-1`) |
| 47 | On a phone the title in a Block's Set up is cut to "Set up …", so the Block's name doesn't show; drop the words "Set up" from the title on phones. (Seen by the train D worker.) | Small-fix batch 6 | 4 | **built 2027-01-01** (`small-fixes-6`) |
| 48 | A jump of about 8,000 px down the Items Page sometimes leaves the target row off screen while the sections above it are drawn (seen by a speed script, not with normal scrolling; the long-list code on main). | Small-fix batch 6 (find out first) | 3 | **looked into 2027-01-01** (`small-fixes-6`): no player's jump misses, nothing to fix; why: docs/blocks/items.md, "Long jumps" |
| 49 | A builder's profile still links to their updates in a game that has been taken down; the links lead to a missing page. | Small-fix batch 6 | 6 | **built 2027-01-01** (`small-fixes-6`) |
| 50 | The name form still makes a new person pick a username as well as a name; someone who joined as "Alex 2" may only want to change the name. | Small-fix batch 6 | 8 | **built 2027-01-01** (`small-fixes-6`) |
| 51 | **Tests that fail now and then, and may be small real faults** (found 2026-12-31 across six full runs; they spoil about 1 run in 5): `walkthroughs.spec.ts:60` (the bar names the next step after a scroll; 3 of 40), `maps.spec.ts:229` at phone width (after a swipe the lit card stays only 30% in view; from tonight's Map cards), and the React 418 of note 46. Find each cause; fix the site where it is one, the test where it isn't. | Small build, before the next big night | 7 | **built 2026-12-31** (`ux-fixes-1`) |

## Batch 4 (drop box, emptied 2026-12-31 9:30am)

| # | Note (Matt's words, shortened) | Track | Bar | State |
|---|---|---|---|---|
| 22 | Picture upload's framing "still looks like it's trying to put it into a hexagon even though images don't do that. In the case of some pictures, a frame would be preferable." | Small-fix batch 4 | 2 | written, waits for its checks |
| 23 | Workshop, a Block open: click a thing in the preview and its row in the list lights up for a moment, so you can find it by name. | Small build (Workshop) | 4 | new |
| 24 | Set up: the example for "Add your own field" hides under the sample card. "Anytime I click on a field, I see the sample." | Small-fix batch 4 | 4 | written, waits for its checks |
| 25 | Front page: the gems' pictures look nice, "but the text looks out of place. What about a bronze placard or something the text is beveled into? Open to better ideas." | Pictures first | 2 | Matt picked 1D (name in the box, no plate): Build 79 |
| 26 | Map: "one of my favourite features, but the List view could use an overhaul." The list under the map, ready to pick from, lighting the place on the map on hover. | Build (Map), pictures first | 3 | Matt picked 1C (cards under the map): Build 80a |
| 27 | Production floor (low priority): real measures of how Village is doing, not charts for looks. Timeline? Tokens, Supabase and Vercel limits? What we spend and what's coming? | Parked with the floor; the limits part is cheap and worth doing early | 8 | new |
| 28 | Map: a second set of Zones, shown one at a time: "a region where an enemy might spawn, or where an item might appear, with no defined location worthy of a pin." | Build (Map), with 26 | 3 | Matt picked 2B (one chooser): Build 80b-2, after 80b-1 |
| 29 | Front page on a phone: keep the gems and search pinned (smaller), let the boxes under them scroll away and the forum scroll beneath. "There's plenty of space." | Pictures first, with 25 | 2 | Matt picked 2A (small gems and search pinned): Build 79 |
| 30 | The floor's snapshot said 5:05pm at 11:15pm: refresh it whenever the drop box is emptied. | Manager's own job | 8 | new |
| 31 | Remove "new home page" from the avatar menu: "no reason to retain that old home page." | Small-fix batch 4 | 2 | written, waits for its checks |
| 32 | Long pages need a way to jump back to the top. | Small-fix batch 4 | 3 | written, waits for its checks |
| 33 | Long pages: tapping a letter on the right shows a pop-up that blocks the page; it should fade within about 2 seconds. | Small-fix batch 4 | 3 | written, waits for its checks |
| 34 | Maps: can't add several maps to one Block, and the Workshop gives no way to add another Map Block (tried on Pokopia). | Small-fix batch 4: find out why first | 4 | Matt picked 3A, and wants several Map Blocks too, maybe maps inside other Blocks: Build 80b, SQL. Written on `build-80b1-more-maps`; its SQL waits for Matt |
| 35 | Block headers (and other things) show over the bell's menu. Tried in Pokopia, World, Workshop. | Small-fix batch 4 (layers) | 7 | written, waits for its checks |
| 36 | **A second account on the same device inherits the first one's marks, links and parties** (found reviewing Build 78, 2026-12-31; marks and parties do this on the live site today). A shared phone or family PC mixes two people's lists for good. Fix: the device keeps apart what matches the account, what that account hasn't been sent yet, and what was marked signed out; a new sign-in gets only the signed-out part. No SQL. Before launch. | Small build | 7 | new |
| 37 | If a builder removes a gear slot, holding a unit to change the party can fail with "Couldn't save that" for a player whose saved party still has gear in that slot, until they change their party on the Party Page. Probably live since Build 73. Closing it fully (and gear lost when a Block is unticked while a player edits) needs SQL in `save_party_plan`. | Small fix, with 80b's migration | 7 | written with 80b-1; waits for its SQL |

## Small-fix batch 3 (collecting)

| # | Note | Track | Bar | State |
|---|---|---|---|---|
| 18 | **Visitor view doesn't show what a visitor sees** (Matt, 2026-12-30): the front page's line above the gems ("Companion guides for your games...") stays hidden. `WhatLine.tsx` asks `useAccount` (who is really signed in), not `useVillager` (who the page should treat you as, `viewAs.ts`); `HomeEarly.tsx` hides it by this device's memory too. Sweep the front page and game home for the same mistake: Visitor view must match a private window. | Small fix | 2 | built, waits for its suite |
| 19 | Two lint errors in `workshop/ChoiceList.tsx` (found by small-fix batch 2). | Small fix | 7 | built, waits for its suite |
| 20 | Fortune's Weave pictures look soft in the front page's gems (tiny originals, 80 to 110 px); Ocarina's gem has no pictures at all. | Small fix (look first) | 2 | new |
| 21 | Visitor view still shows two of your own things: updates you chose to "Show in my app" on cards, and an Agree/Disagree split you see only because you voted (left by small-fix batch 3). | Small fix | 7 | new |

## Load time (Matt, 2026-12-31)

"The biggest loads I've seen are on the forum/chat wherever they appear, and slightly less so on the pokemon tab for pokopia with the images."
Measured the same night on the live site, signed in as Matt, phone width, a fast home connection (one visit each, not a proper run):

| Page | Server answers | First paint | Last database answer | Database requests | What it shows |
|---|---|---|---|---|---|
| A game's forum (`/g/pokopia/forum`) | 0.04 s | 0.48 s | 1.78 s | **67**, in six or seven waves, each waiting on the one before | "who am I" asked 8 times, `chat_messages` 10, `drafts` 6, `card_pointers` 5, the game's Pages and Blocks 3 times each |
| The forum home (`/forums`) | 0.04 s | 0.19 s | 1.13 s | **33**, five waves | the same pattern |
| Pokopia's Pokémon | 0.18 s | 0.56 s | 1.94 s | 23, and 84 pictures at once | 392 of 394 pictures wait until scrolled to, but the first 84 all start together |

On a phone network every wave costs a round trip, so six waves is where the wait comes from. `docs/database-use.md` rule 5 (who's signed in is asked once per page) is broken on the forum.

| Item | Track | Bar | State |
|---|---|---|---|
| **A forum opens in one trip**: what a forum or chat needs to draw arrives together (one function, or with the page), not in waves; "who am I" once. Target from the launch plan's bar 3; measure Discord web the same way first. | Build (likely one read-only function: SQL for Matt) | 3 | next: prompt to write, after Build 74 |
| **The first screen of a long picture grid loads only what shows**: 16 to 20 pictures, the rest as they near the screen; pictures at the size they're drawn. | Small build | 1 | new: with the forum build or small-fix batch 3 |

## What the paid database plan opens up (2026-12-30)

Matt moved Supabase to Pro with Micro compute and said "make use of it". Checked the same night: the plan shows as Pro; Supabase's
own advice for the project has no errors (its security list is kept in `audit/`).

| Item | Track | Bar | State |
|---|---|---|---|
| **Backups with a tried restore**: daily backups come with the plan. Matt confirms they show in the dashboard (Database, Backups); then one restore is tried into the database on this PC and timed, and the steps written down. | Small build (Matt starts the download) | 7 | next: stack item 7 is now mostly a check |
| **Tidy-ups Supabase suggests**, for the next migration that is open anyway (Build 73 slice 2): `player_maps`' "read own map" rule asks who you are once per row (wrap it in a select); `chat_thread_marks` has no primary key; `is_seed` sets no search_path (Safety rule 1). 86 unused indexes are mostly on links between tables: leave them until there is real traffic to judge by. | With slice 2's SQL | 7 | new |
| **The quick live check after each merge** (`npm run test:live`, each question asked once): cost was the reason it is "only when Matt asks". | Rule change, Matt decides | 7 | proposed |
| **Sign-in's share of connections** is a fixed 10; Supabase suggests a percentage so it grows with the compute size. A dashboard setting. | Matt, a setting | 7 | proposed |
| **Not changed by this**: Vercel is still free, so saved pages (154,000 of 200,000 on 2026-12-30) and deploys remain the tight limits; a sitemap still leaves entries out (Build 74). | | 7 | note |

## The planning pass: what the study found (2026-12-30, backlog 6)

Read from code and specs; nothing was run. The parts mostly exist but are scattered.

- **Equip each unit:** only the Planner's builds, only in Fortune's Weave, only for units already in the party, only from the
  Party Page. An item's card says "Planned for X" but can't start a plan. Removing a unit erases their build with no undo.
- **Party, order, place:** order is saved but only sets the display; no front/back or position; one party per route.
- **Don't miss things:** three separate "what's next" lists (home "Coming up", the Party Page's "Next up", Last chances'
  own) with different rules. A player can't flag something themselves. "My run" would misfire outside Fortune's Weave
  (it takes every Checklist, deadline or not; the home got that fix on 2026-12-27, My run didn't).
- **Track collections:** ticks exist ("Got it", "Recruited", Checklist) and share one store, but Items and Characters
  show no "212 of 394" and no "still to get"; an item's tick is three taps deep. Sheets ignore the ticks.
- **Reads as a form:** a row of empty class slots per unit before anything is decided; "0 of 3" gear counts.
- **Also:** Fortune's Weave's own words are in the code (`my-run.ts`, `deadline.ts`, `planner.ts`); ticks are not per
  playthrough and there is no "new playthrough"; the Planner's spec describes notes that were never built; Collection is
  listed in CLAUDE.md but no longer offered.

**Directions put to Matt:** (1) one "My run" gathered from marks players already make: merge the three lists, hide the
empty slots behind "Plan next step", counts and "Still to get" on Items and Characters, start equipping from an item's
card with undo, and one "Remind me" on every card (the notes-without-a-notepad piece; needs a database change for the
cap); (2) fold party and builds into Sheets; (3) keep the Blocks and fix the three worst frictions. Manager recommends 1,
in two slices: the parts with no database change first.
**Open for Matt:** does "location" mean front/back row or a spot on a map; should a second playthrough start with clean ticks.

**Matt's reaction to the pictures (2026-12-30, late, "I might be too tired for this"): leaning to direction 1, reshaped.**
- "In general we overdo it on these big pill buttons everywhere." Instead of a button per action: one universal **"My play"**
  button on every entry that opens a menu and lets you add any entry to any other (assign a character to a sword, or a
  sword to a character), alongside the other things a player marks. Those links **fill the Planner Block, which could
  just be a Sheet**, "though I'd definitely welcome an alternative view for the sheet".
- **Party position** as one tool, not two: the builder sets the number of slots, or lets the player choose, per game; the
  player places any entry the builder enabled. Also usable inside Guides for strategies; the normal map might be the
  better home if location pins can be other entries, with a grid overlay option. (Manager's note: My map, Build 55,
  already places any entry on a grid or over a picture; this may be My map with a builder's preset.) "May or may not be
  worth the effort." Parked until a game needs it.
- **More on "My play" (Matt, later the same night):** be thoughtful about the button; it could be a press and hold, or anything
  that doesn't take up excessive space. How it's switched on: "the builder makes a Planner, and assigns blocks from the page
  to the planner. Those blocks in return gain this button." On the Planner the same mark shows, "so you can see where to
  interact", and you can also add from the Planner itself, "click and add whatever you need wherever".
- Next: pictures of "My play" (the button, its menu, the Planner as a sheet and one other view) before any build.
- **Matt's pick from pictures 4 (2026-12-30, 9pm): 1c, press and hold, no button.** And: "Let's visually differentiate things
  that can be held for the planner to add, such as an outline or texture on the icon, etc. and tie it back to the planner
  itself." So the hold needs a mark a person can learn: the same mark on every holdable entry's icon and on the Planner.
  It must not look like the split outline ("not there yet"), the amber dashes ("editable") or a ghost's violet hatch.
  Pictures 5 show options for that mark. **He picked the inner ring** (2026-12-30), not loving its look: pictures 6 try ring stylings. The Planner's second view wasn't picked: Cards unless he says otherwise.

## Rules Matt approved, to add to CLAUDE.md at takeover

- **Take away before adding** (approved 2026-12-30). A build that adds a control, row, label or setting to a screen names
  what it replaces or removes. If nothing can go, the prompt says why the screen can carry one more thing.

## Standing items (from the 2026-12-30 planning talk)

| Item | Track | Bar | State |
|---|---|---|---|
| Trust levels: new accounts reviewed first, trusted builders live at once, "Looks wrong" weighted by history | Build (needs Matt's thresholds) | 6 | new |
| New accounts: no pictures or links, and drafts out of public view, until they have some history | Build (with trust levels) | 6 | new |
| Automatic first pass on text: narrow list, holds not deletes, author told and can appeal, trusted accounts skip it, rules public | Build | 6 | new |
| Reports to Matt's phone (private Discord channel); a pause switch for pictures or posting; a short rules page | Small builds | 6 | new |
| Refuse very new Discord accounts; Vercel's bot filter on (Matt approves the setting); per-visitor limits on signed-out calls | Small builds | 7 | new |
| Usage data: one privacy-friendly tool, no cookies, nothing stored in our database; six questions (return visits, where newcomers give up, pages never opened, searches with no result, which shares bring people, fixes started vs sent) | Build | 1, 8 | new: before the friends phase |
| What search engines and link previews read from each page (titles, descriptions, preview cards) | Build | 5 | new |
| Imported work: maker's name and link on the thing itself, they're told, one-step removal | Rule + build | 5 | new |
| Backups with a tried restore; account deletion; privacy policy, terms (13+), fan-site notice | Builds + Matt | 7 | new |
| DMCA agent registration; legal wording in Report a concern (Build 52 TODO); a lawyer's hour before any income | Matt | 7 | new |
| Realtime: eleven tables published, probably only chat needs it | Checked 2026-12-30, no build now | 7 | **mostly not the lever.** Ten of the eleven published tables have a listener; only `draft_votes` has none (drop it with the next migration; no measurable gain). By `docs/database-use.md` the cost is the once-a-second change check while anyone is connected, whatever the table count, and tests left the live database on 2026-12-27, so December's figure is mostly our own testing. What is left, for the reliability audit (A10) to measure before anyone builds: every signed-in page holds two live lines (chat bubble and bell) that could be one; the front page opens lines for every visitor; a 60-second count on every header page (signed in) and a 2-minute read on every game page (visitors too); six 30-second timers on /staff. |
| The Duskbloods: check the Blocks fit a multiplayer, build-focused game | Look first | 4 | new |
| Public "Now / Next / Later" page linked to Village talk; usage numbers in the Staff room | Build | none | parked until after the freeze |
| Funding: supporters with a badge and two public progress bars (hosting, development); cosmetics; affiliate links; ads decided later | Plan | none | parked until the pilot shows people come back |
| Bots for Discord and deeper integrations; bringing outside tools in | Builds | none | parked until after launch |

## Parked ideas (not Village's stack)

- **A 2D village you can walk around, with each agent shown in the town** (Matt, 2026-12-30, "suddenly interested"). A
  view of the production floor: which chats are working, waiting or done. Fun, and on theme, but it moves no launch bar
  and isn't part of the site. If wanted, it's a separate small project (one page reading the sessions' states), after
  the freeze.
  - **Queued for after 4pm, 2026-12-30** (Matt: "if it's within budget, I'd like to mock it up"). One page, one Opus
    worker, a private link for his phone, outside Village's code. Scope he added: reports inside it (the path to target:
    the 8 bars and the soft timeline; the history of builds from the build log), and talking to each agent so it says
    simply what it's doing. In the mockup that's a speech bubble with the agent's latest status in plain words, from a
    snapshot; a live conversation with real chats is a later step, because each reply costs usage.
  - **Matt, after walking the CraftPix version (2026-12-30):** fine for now, low priority, wants to expand it later; more
    art is sorted into folders under `.claude/town-assets/craftpix/` for a future pass. To fix in that pass: some areas
    that look walkable are blocked; a cat pops out of a wall (it should sit in a bush); the agents "sound very much like
    talking to robots": rewrite every line in natural, simple speech.
  - **Long term (drop box, 2026-12-30):** visit all of Matt's builds in it (Hint Hint, ShastApp, Village, future ones), each
    its own area: separate towns, businesses in one city, or one big building whose labs and offices get added on.
    Village is the biggest and the priority. A central business office that shows useful data (a folder to open, a
    whiteboard to read); a timeline and/or mission on a wall or large board, readable just walking past. Stretch goal:
    real agents managing the business in a coordinated way, which he expects to need funds for. Parked: a project of
    its own, not Village's stack.
