# The village square (the front page)

**Status:** Redesigned 2026-12-11; header banner Build 19 and games-first Build 20, 2026-12-20; calmer header, one card on phones, Build 21, 2026-12-21 · **Code:** `src/app/page.tsx`, `src/components/home/`
(`BannerParts.tsx`, `BannerStage.tsx`: the build animation; `Asks.tsx`: "No app for … yet" and
Most wanted; `Square.tsx`: an entry's piece;
`RememberGame.tsx`: the games this device opened), `src/components/GameBrowser.tsx` (the search),
`src/lib/home.ts` (what each section picks from the apps; tested in `home.test.ts`), `src/lib/home-data.ts` (the latest
published Drafts, cached), `src/lib/banner.ts` and `banner-data.ts` (the banner's cards; tested in
`banner.test.ts`), `src/lib/banner-pace.ts` (the card's timings, all in one place), `e2e/home.spec.ts` · No SQL: everything it reads was already public.

## The new home (Builds 37 and 37b, 2026-12-24), the standard one

"I'm still not happy with the home page. The header doesn't feel like a header; it feels like more content and buttons …
Reddit's landing page pulls me into something of interest instantly" (Matt). So: a plain header, find your game, and what's
happening right now. It is the home at `/` since 2026-12-24 (Matt: "Make it default"). Everything under this section is the **old home**, deleted 2027-01-01 (nothing linked to it) and kept here for its reasons: the gems, the search, Most wanted
and the build animation came from it.

**Code:** `src/app/page.tsx`; `src/components/home/`: `HomeBar`, `HomeFind` (the stage), `HomeStrip`, `HomeTiles`, `HomeFeed`,
`HomeEarly`, `HomeFooter`; `src/lib/home-feed.ts` (which rows, in what order, how much of each),
`src/lib/home-built.ts` (fresh builds in words) · **SQL:** `20261231000000_starter_threads.sql` (optional) · **Tests:** `e2e/home-new.spec.ts`, `e2e/home.spec.ts` (asking for a game, Most wanted), `e2e/home-chats.spec.ts`, `e2e/home-holds.spec.ts`, `e2e/home-more.spec.ts`,
`src/lib/home-feed.test.ts`, `post-holds.test.ts`, `front.test.ts`

- **The header** (changed 2026-12-24, after Matt tried it: "Chat bubble looks best next to the village, I don't see my avatar, or bell
  which hold critical options"): the bar every page has, 64 px: the logo, the chat bubble out of the "e", the bell and your account.
  One thing more: a search icon, to the big search from anywhere down the page. The wordmark has the slice, as everywhere (2026-12-29). Signing in
  comes back to this home.
- **The top is one dark stage** (2026-12-30; Matt picked "B2": "I like it but we lose depth from the shadow under the gems, maybe a reflection
  instead?", "Does the search bar make more sense under the gems?"). `HomeFind`: the header's own ink, then what Village is (signed out), the
  gems, and the search. `first` ("games" or "search") is the one thing that sets the order, and the search's words go with it: under the gems it's
  the way out, "Don't see your game? Find it or ask for it" (short on a phone); on top it's "Find your game". **Put the search back on top once
  there are many games**: `first="search"` in `home/new/page.tsx`; `/lab/home-games` shows it with 24.
- **The reflection** (`.gem-reflection`): each gem's lower third, mirrored in the floor and faded out within that third. It's the stone's own SVG
  facets drawn again with `<use>`, a CSS mask for the fade, no blur and no picture; it holds still, and sinks 8 px as a stone lifts 8. What
  drifts inside a gem isn't mirrored. The strip under each gem has the same words as before and lies over the reflection's end.
- **The name is in the box under the gem** (Build 79, 2026-12-31; Matt: "the text looks out of place", picked "1D"), not across the stone, so the
  picture gets the whole of it. Two lines at most, then cut, and always room for two, so every box is as tall. Under it "Continue" on the
  game opened last, else how many entries. Gone: the name and its dark shading on the stone, the kind of game in the box ("Tactics
  RPG"; still read out, and in the search), the number of entries on the game that says Continue, "Start a game" and "Any game" ("Your game next?", "Start it").
  The box is about 14 px taller, and the feed starts that much lower.
- **The row that stays, on a phone** (Build 79; Matt: "sticky the Gems and search bar, scroll away the boxes under the gems, and allow the forum
  content to scroll beneath it", picked "2A"): once the big gems have gone, small ones (44 px, the name under them) and the search stay
  under the header, 124 px (`--gems-h` in globals.css). 672 px of an 844 px screen are left for the talk, 796 before.
  - **One search, not two.** The stage itself sticks (`position: sticky`), with only its foot in view, so the box is the very same one, with whatever
    was typed. The small gems are drawn over the place of the boxes and only fade in (`HomeTiles`, `.gem-pins`). The big ones never shrink.
  - **Nothing moves**: the row is out of the page's flow and always there. `FindPin` tells the stylesheet how tall the stage is and when it's stuck;
    it does nothing while the page scrolls.
  - **Every game is in it**, however many (no "All N games"), in the big ones' order: yours first, the last one's name in yellow, "Your game?" third.
  - The header's search icon is gone on phones: the search is always there. Computers keep it, and nothing stays there.
  - What a search finds scrolls inside its own panel, which ends above the phone's keyboard (`useKeyboard('fit')`, the chats' helper, without
    their jump to the top).
  - Only while the search is under the gems. With `first="search"` there is no such row yet: decide it when that changes.
- **Its height is kept** while the gems load (`GemsRoom`). The feed's first card at 390 by 844: 397 px down (398 before), 541 on a first visit (542);
  at 1280 by 800: 437 (440) and 581 (584).
- **Find your game** finds **games only** (Matt, 2026-12-25: people here are looking for a game; it used to list Blocks' entries
  too): by name, short name, alias or initials, refining as they type (`findGames` in `src/lib/game-search.ts`). Every word typed has to
  be in the game's names, one letter off allowed from 5 letters, so an item called "Fire …" isn't Fire Emblem. Genres don't count.
  What's inside a game is searched in that game. It's `GameBrowser`; a miss still says "No app for X yet" with Start it and
  Ask for it; signing in to ask comes back to this home. Above it the gems, small: on a phone one row that swipes, the fourth peeking in (2026-12-27; it was rows of three, and a third game pushed the feed down by 226 px). The games this
  device opened lately come first, the latest saying **Continue** (in place before the page's code has loaded: `HomeEarly`).
  Five games, then "All N games". **"Your game next?" is always the third gem** (Matt, 2026-12-30: at the end, more games pushed it out of sight).
- **What's happening: conversation leads** (Build 37b, 2026-12-24: "The new home's feed links updates rather than chat … pull people into
  conversation as quickly as possible … alive, never empty or dead"). Conversations from games' forums (`homeChat`): the most
  rising one leads, whichever game it's in, then your games' first. Spoiler posts show only their title.
- **They keep going** (Build 92, 2027-01-01; Matt picked 2B: "this should feel like a discovery point, similar to reddit's home page"). Eight at first, eight more by themselves as the reader comes within
  1,800 px of the end (`FEED.rows`, `AHEAD_PX`), until there are none: then "That's every conversation for now", with the forums' link. It replaces "More in the forums". No button, no tabs.
  - **The order** after the first eight: your games' talk from the last 14 days, the newest first, then everyone's, the newest first. Never a spoiler post, never the same one twice. Nor the starters or the seed, which only fill a quiet feed.
  - **Each lot is read whole before it's drawn**, in between the reader's own scrolling, so nothing in it comes in later. Two grey cards stand at the end until then. If it can't be had: "The next ones didn't come. Try again".
  - **What's drawn keeps its place.** New talk changes a card's words where it is. The order is made again only while the reader is at the top of the page. Back from a chat, the page is as it was left.
  - **Signed out** each lot is a shared answer too (`/api/asked/front?page=2`, and `?game=<id>&page=1` for up to four of your games), a minute old at most; `feedPager` puts them in order. Signed in the list is here already (400 posts at most, what
    `forum_list` gives), so a lot is one question for its messages.
- **On a wide screen** (Build 92, from 1,200 px; Matt picked 1C: "maybe we can have it shift to the left of the forum content?"). Once the big gems have scrolled away, the games wait, small, in a column at the left (`GamesColumn`): as many as
  fit without scrolling, then "All N games", which opens the rest in the same place, and always "Your game next?". Just built is a column at the right from the start. Both stay in sight all the way down. The conversations are 680 px wide (720 before).
  Narrower, and on phones, Just built is among the posts. Look: `.home-wide` in `globals.css`.
- **Cards read as chats** (Build 45, 2026-12-25: "it isn't obvious these are chats. They read like article headlines"). Each card: where it
  lives, the title, then its latest messages as bubbles (`Bubble`: the chat's own row, picture, name and words, on a soft ground), the
  newest at the bottom, new ones arriving by themselves (signed in). The one that **leads** is a little larger, with five messages. One people are talking in shows three, any other two; one fewer
  where the post holds something to see. The post's own words count as its first message; a post that is only a title
  has it in the bubble. Older messages in the smaller cards are one line. Every number: `FEED` in `src/lib/home-feed.ts`.
- **What a post holds** (Build 90, 2027-01-01; Matt picked 17B: "Vertical expansion is perfectly ok for the home page which is intended to be a discovery and/or draw players in. Chips don't do that"): the real thing in every
  card, drawn by the chat's own components (`PostHolds.tsx`), under the title. One thing a post, the first it holds (`holdsOf`, `src/lib/post-holds.ts`): its poll, a picture or a video placed in it, an attached picture, the card of what
  a # tag or a link of ours points at, a plain YouTube link. More than one: "See all 3 pictures" or "See the rest", into the chat.
  - **Its height is there from the first draw**: a picture whole, 168 px at most; a poll 44 px a choice (134 px for two, 226 for four), its names on one line; a poll of two pictures 216 px; a video 216 px (one that is only a link, 190); a card 68 px. A poll of three or four pictures shows its
    choices' names and "See the pictures", into the chat.
  - **It works here**: vote (signed in; otherwise "Sign in to vote"), open the picture, open the entry's card over the page, play the video. Anywhere else on it opens the chat.
  - **Said once**: what's drawn isn't in the words again. A # name inside a sentence stays. A reply's video address reads "a video"; a reply's own picture or poll is still words ("A picture"), since only the post's is drawn.
  - **Nothing from a spoiler post**, drawn or sent. Hidden messages and the made-up villagers are as in the forum.
  - **Light**: pictures and video frames load as they come near; YouTube's player only once one is tapped; the poll's code only where there's a poll.
  - **Signed out** everything comes in one answer, `/api/asked/front` (docs/database-use.md, "Signed out"), a minute old at most, and read again on coming back to the tab: no live line, so no "3 here now" either. Signed in it's live, as before.
- **An entry's chat** (Build 93, 2027-01-02; Matt picked 3A; why it is as it is: `docs/build-93.md`): an entry's own chat that holds a poll or a picture is a card among the posts, named after the entry with its picture. Under the name what was asked or said, then
  the poll (vote right there) or the picture, then the latest answers to it. The **second of every four** cards at most (`withChats`), so a post always leads; 12 in all, one from each game before a second from any; spoken in within 14 days (`entry_chats`, `20270203000000_entry_chats.sql`).
  Chats with only words stay out, and so do spoiler entries, a picture marked as a spoiler, a walkthrough's steps and the made-up villagers. None until that SQL has run.
- **Reply from the card**: a box like the chat's small one, "Reply…", or "Say something first…" when nobody has. It's a link: it opens the chat at its **newest** message with
  the keyboard up; nothing is typed on the home. An iPhone only brings the keyboard up for a box focused in the tap itself, so the tap
  focuses an unseen stand-in and the chat's box takes over (`src/components/chat/reply-now.ts`). Signed out: the same place, with "Sign in to
  chat". Anywhere else on the card opens the chat where "Reading" in `docs/forums.md` says; a bubble, at that message.
- **Signs of life**: "4 talking" with up to three faces, when two or more people spoke in the last day; otherwise the time. The dot is Build 35's (a
  message in the last 5 minutes), and "3 here now" counts the whole forum, as there: nothing knows who is in one chat. The home listens without being
  counted (`useWatchHere`).
- **Never empty**: with fewer than four real ones it's *quiet* (`FEED.quiet`), and fills up to four: the latest older conversations, then
  up to three pinned **starters** nobody has answered (a different question from each game), then the seed. Real talk always
  ranks above both; an answered starter is real talk. Quiet also shows "Ask something about X" for two games, one tap to a new post. Seed is
  known by its author's id (`5eed0000-…`), only staff are ever given it, and `npm run seed:live -- remove` takes it away.
- **Starters** (`20261231000000_starter_threads.sql`, checked by `supabase/tests/starters-check.mjs`): three posts a game by the Founder,
  listed in `pinned_posts` with a `key` (what people pin since has none, and isn't a starter; docs/forums.md, "Pins"). The feed works without it: until it's run there are no pins.
  Run it again after a game is added.
  Fortune's Weave and Ocarina have questions of their own (`20261231900000_starter_questions.sql`, checked by
  `starter-questions-check.mjs`; run 2026-12-25); a new game starts with the three general ones. One somebody has answered keeps its words.
  Answers to start them off: `docs/day-one.md`.
- **Just built** is a small sideways strip between the 4th and 5th conversation, or a column at their right on a wide screen (Build 92; under them all before): at most four, always fewer than the conversations when there are two
  or more, a second from the same Page only after every other Page had one (`homeBuilds`). Read game by game (`readBuilds`, 2026-12-27): each game's
  newest 12 single changes, and 3 entries from each of its newest 4 batches, so one big paste never hides the other games. The old home's list uses the same. One with a chat shows how many messages
  and opens that chat; otherwise its entry. `/lab/home-feed` is the feed with no builds and one pin; `/lab/home-games` the tiles with 24 games.
- **The build animation** (`HomeStrip`): the banner's card changing in place (`BannerStage`), in a 144 px strip under
  the stage (2026-12-30; under the bar before, which now runs into the stage, and the games moved when it folded) on a device's first visit to this home. One card (about 12 seconds), which then
  rests there, finished, for the rest of that visit. It's gone the next time, also if they left halfway (`village:home-played`). It used to fold away as it ended, which moved
  every conversation under it up 144 px, out from under a finger (2026-12-31). Reduced motion: the finished card, for
  that visit. Any time: "What is Village?" among the links.
- **What was at the bottom** (Build 92, pictures 20, option A): there's no footer, since the posts keep going. **Most wanted** is a card after the first eight posts, or under Just built on a wide screen. Its
  "Start it" isn't yellow: always in sight, three would be the loudest thing on the page. **The links** (`HomeLinks.tsx`: Village talk, the village's Builders page, "What is Village?", Report a concern, Credits) are under it, or under the
  games in a wide screen's left column. The forums aren't among them: the chat bubble is in the header. **Credits** opens the small print: the license, Twemoji, who made each game.
  A wide page too short to scroll past the big gems shows the left column at its end.
- **Left out**: the diagonal banner with its line, "Start building" and the video card; the Try chips; the Market Day countdown;
  Just built as its own section; Built by the village and the Founding Builder spots;
  "Know a game? Help build its app"; the creators' videos and Discord lines.
- **Taps**: 1 to a chat, a reply, a new question, an entry or a game. **How far down** the feed's first row sits at 390 px: 517 px on a first visit
  (with the strip), 373 px after; 558 and 414 since the gems swipe (2026-12-27), however many games there are.

**What Village is** (Build 63b, 2026-12-30, `WhatLine.tsx`): someone signed out reads one line at the top of the stage, "Companion guides for your
games, written and checked by players". It's in the page's HTML, and never flashes for someone this device knows is signed in.
A moderator in Visitor view reads it too, and isn't shown the made-up villagers in the feed (2026-12-31): what's shown by "signed in" asks
`useVillager`, never `useAccount`.

## Why

Matt, 2026-12-11, the goal: helpful players' knowledge is scattered (Reddit answers, tier lists, guides); Village pulls
those people into one place to build each game a real, polished app (not a wiki). Contributing should be easy and feel
recognized; Village goes where players already are (Discord, creators' videos); it starts with Fortune's Weave and
games like it, and hopes for every kind of game, each app with its own look. "Ultimately I want everyone to feel
valued, welcome, and comfortable navigating and getting what they need."

The old front page was the banner, a search, two big placeholder tiles and "Start a game". It never said what a Village
app is, showed nothing inside one, and showed nobody who builds them.

## The moments

| | First visit (primary) | Back to my game | Looking something up | A helper | A creator |
|---|---|---|---|---|---|
| **Trigger** | A link from Reddit, Discord or a friend, or the logo after a shared entry | Opened the site or the phone app | A name in the game | Answers questions or makes tier lists; heard of Village | Sees their video in Village |
| **State** | Curious, a little skeptical, scanning | Wants back in | Wants the answer | Interested, protective of their effort | Protective of credit and views |
| **Knows** | Their game's name; none of Village's words | Everything | The name as the game shows it | The game deeply; not how Village works | Their channel |
| **Done** | Gets it, opens their game's app (or starts it) | In the app | The entry is open | Knows the steps and that they'll be credited; in a Workshop | Sees their name on it |
| **Time** | 10 to 30 seconds | One tap | Seconds | A minute or two | A glance |

Research (2026-12-11): NN/g's homepage guidance (say what the site is at a glance; a tagline unless the name explains
it; show what's inside); Maxroll (welcome, its creators' faces, search, then games each with two deep links); Letterboxd
(three verbs, one button, then real members' reviews with names); Prydwen and Mobalytics (game picker first, then "how
we help"); Duolingo (plain promise, one button); wiki.gg (editors first). The common complaint about Fandom wikis: ads
and pages that are close to, but not, what you searched for. Community-landing advice: show what's happening, not an
essay.

## Top to bottom

1. **The banner** (Build 19, 2026-12-20; replaces the hill picture, which was AI-made: no made-up art anywhere on it).
   A short header, 210 px on a computer, that says in a glance what Village is: players find their game on one side,
   and builders' work turns into the apps on the other. Finding a game stays the main thing.
   - **The top line sticks** (Build 29, `StickyBar.tsx`): logo, chat bubble and account stay on screen, on white once you
     scroll, like every other page's header.
   - **Computer** (1024 px and up; 232 px tall from Build 21): the two sides meet on a **diagonal** (where it crosses the top and bottom are
     `--lt` and `--lb`, offsets from the centre, under "Home banner" in globals.css, so the background and the content
     agree at every width). **Left, the players' side** (white): the logo and "village" (with the slice again
     from 2026-12-29), one line ("Game companion apps, built by the players"; the page's h1, read as "Village: …"), the
     search and its chips (below), and from 1280 px a framed **video card**. **Right, the builders' side**, narrower, in
     the ghost look (a light violet hatch, a dashed violet seam on the line): "Built by players", the card stage, and
     the one yellow button, **Start building** (to "Know a game? Help build its app." further down). Market Day and your
     account sit in an ink pill at the top right, and the builders' side **keeps the band under it free** (Build 21; Matt,
     2026-12-20: the pill covered the waiting ghosts): the cards sit below the pill, "Built by players" and Start
     building below the cards, so the pill never covers a card or a button, signed in or out.
   - **Phone** (under 1024 px): no diagonal. The players' part first (logo, line, search, chips), so **the search is the
     first thing a thumb reaches**, then the builders' strip under it: "Built by players" and Start building on one
     line, and **one card that changes in place** (Build 21; Matt, 2026-12-20: the finished card stayed on the hatching,
     so it never read as becoming a player's entry): it starts as the ghost on the hatched strip, the change fills in,
     its edge turns solid, then the **strip's hatching fades away** behind it (a layer of its own, `.banner-builders::before`),
     so it ends as a player's entry on the players' white. The next ghost fades in with the hatching. No waiting
     stack, no crossing, no video card. The card is as wide as the strip, up to 360 px.
   - **The centrepiece: a ghost becomes an entry** (`BannerStage.tsx`). A real published Draft as a small card (216 ×
     100). It waits on the builders' side as a **ghost** (the app's own ghost look, `.ghost-part`: dashed violet edge,
     hatch, faint) saying "Waiting for players to check", and the next one or
     two ghosts stacked behind it. On a computer it **slides across the line** (overhanging onto the players' side); the **part it
     changed fills in**, then its edge **turns solid** (the dashed edge and hatch fade rather than switch off) and
     "**Added by <builder>**" shows; it **rests** a few seconds, finished, then fades and the next ghost steps up (only
     while it's on screen and the tab is in front).
   - **Pace** (Build 21; Matt, 2026-12-20: "a bit too exciting"): about half Build 19's speed, with a pause on the
     finished card. Every timing is in `src/lib/banner-pace.ts` (`PACE`; the CSS transitions read theirs from variables
     the banner sets): waiting as a ghost 3 s, crossing 1.9 s (computers only), filling in 2.6 s, turning solid 1.4 s,
     resting 4.5 s (on a phone the hatching fades in the first 1.4 s of it, `SETTLE`), fading out 0.9 s. About 14 s a
     card on a computer, 12.5 s on a phone (Build 19: about 7 s).
   - **The waiting stack** (computers only): the next ghost, wearing the same ghost face the card will have (so when it
     steps up nothing cross-fades), and the one after it as a blank edge, each peeking out to the right. Both are opaque
     and sit under the one in front (z-index by depth). Build 19's stack was see-through (opacity 0.5 and 0.25), both
     at the same z-index so the deeper one was drawn on top, and each carried a name: once the card had crossed away,
     two names showed one over the other ("Almamet" over "Agave"), on phones and computers alike.
   - **The card's size** stays the same from card to card (124 px tall), so the banner never jumps: the game and type
     line wraps to two lines instead of being cut off ("Fortune's Weave · Ite…"), and stats show two bars. On this page's
     narrow card on a computer, a Page and Block too long for that show as the Block alone (`shortWhere`, 2026-12-28: "Fortune's Weave · Dungeons and places"). The card shows only that part, so
     the change is what people watch, picked in this order (`partOf`): a **picture** added (the split-outline piece, then
     the picture snapping in with the piece's `snap`), **stats** (up to two bars filling from the old numbers to the
     new), **symbols** (a new one's dashed slot fills; a removed one fades), a **map pin** (a small window on the
     Block's map, the pin dropping or moving into place; not for straightened maps), then a few plain **words** (the key
     fact, a tag or a short description; never a spoiler field or a write-up). Tapping the card opens the entry. The
     Drafts are already published, so a ghost here has no ghost view in the app to open: tapping it opens the entry too.
   - **Which cards** (`src/lib/banner.ts`, `banner-data.ts`): entry Drafts published within **24 hours of the newest
     published one** (`WINDOW_HOURS`; anchored to the last burst of activity, not the clock), the newest 40 of them,
     each built from its **base** revision (the ghost) and the revision it published (the entry) with
     `changesBetween`. Spoilers never show (the entry, its base or what went live marked spoiler). In the browser, after
     the page shows: picked **at random**, visual changes first, each entry once, at most **8** (`BANNER_MAX`), games
     taking turns. When fewer than 4 come from the burst, or all from one game, the **fallback set** fills in
     (`FALLBACK_DRAFTS`: six real Drafts, picked 2026-12-20 for a visible change: Dragoon, Bishop and Dancer's
     pictures, and pins for Hyrule Castle, Death Mountain Crater and Niraga Mine), other games first. The banner draws
     at once; the cards arrive a moment later (the split outline holds their place). Cached with the apps, refreshed
     when a moderator publishes. On 2026-12-20 the burst was four Fortune's Weave Items fixes taking off the Poison
     symbol, so Ocarina of Time joins from the fallback.
   - **The video card** (`BannerVideo.tsx`): the site's highlights video, "What Village does", through the entries'
     tap-to-load player (`Player` in `Videos.tsx`: nothing from YouTube loads until it's tapped). The video doesn't
     exist yet: `HIGHLIGHTS_VIDEO_ID` in `src/lib/banner.ts` holds its YouTube id for later. Until then the slot is a
     framed still of real Blocks (four real pieces from the most popular game's app on their Page's colour) with "What
     Village does · Coming soon", never an empty box.
   - **Reduced motion**: the finished card where it lands, still, no queue, no autoplay (on a phone, without the
     hatching behind it).
   - **Skins**: the front page has none today (skins are picked per game), but the banner uses only the skin tokens, so it
     works in each: `/lab/banner` draws it in Clean, Pixel and Fantasy.
2. **The search**, in the banner's left side: "Find your game, or anything in it" (`GameBrowser` with `banner`: the box
   fills its column, the chips keep to one line, with "Try" kept beside its first game, and the **results open as a
   panel under the box**, over the page; Escape or the X closes it). **Finding your game comes first**
   (Matt, 2026-12-12: "finding the game you're after should be the easiest thing in the world"). A game is found by its
   title, short title, each part of its title ("Fire Emblem", "Fortune's Weave"), its **aliases** ("oot", "zelda", "fe";
   `aliases` on the game, from the database once 20261212100000_game_aliases.sql is run, until then from
   `src/data/games.ts`) and the initials of those ("fw", "loz"), so a game with no aliases still answers to them. A game
   that matches is always the first result, with its picture (rules in `src/lib/game-search.ts`, tested). Searches of
   **3 letters or fewer** only show entries whose name, or a word of it, starts with what was typed ("oot" is no longer
   Hover Boots and Iron Boots); longer ones match loosely as before. Under the box, one row: **Back to <game>** (yellow,
   the last game this device opened; `village:recent-games`, written by the game app's layout) and, while the box is
   empty, **Try** chips with the other games' names, each opening that game's app. The row keeps its height so nothing
   jumps when "Back to" fills in, and **keeps to one line** (Build 20): a chip that would wrap is hidden, "Try" going with
   its first game, so a narrow phone shows "Back to …" alone.
   **When no game matches** (Build 20; anything of 2 characters or more): "**No app for “<what they typed>” yet**" above
   whatever matched inside the games, with **Start it** (yellow: the start-a-game form, `/start?name=`, the name filled in)
   and **Ask for it**. Asking adds the player's ask for that name (`game_asks`, 20261221000000_game_asks.sql: one per
   player per name, the name matched by its letters and digits, so "elden ring" and "Elden-Ring!" are one game; 30 an
   hour; a player adds and takes back only their own) and says "Asked. 4 players want Elden Ring.", with "Take it
   back". Before asking, it says how many already did. Signed out, Ask for it opens the sign-in sheet, which comes back to
   `/?q=<name>&ask=1`: the search filled in and the ask sent. A game already in Village can't be asked for.
3. **The games**, straight after the search (Build 20, 2026-12-20: "Pick your game", its paragraph and "N games so far"
   were wasted space; the section keeps a hidden heading for screen readers): a **gem** per game (the four most popular),
   then **Your game next?** as an empty gem in the
   split outline ("not built yet"), its name in its box like the others. Gems replaced the cards on 2026-12-13 (Matt; mockup: the "Game gems" canvas,
   https://claude.ai/artifact/7TwG9MAHm6zywA95iGgs2N). `GameGem` (`src/components/home/GameGem.tsx`, styles under
   "Game gems" in globals.css): a **step cut** in the game's color (its hue in its shade; Matt, 2026-12-14): the
   logo's hexagon (Build 54; it was a square with clipped corners), two stepped rings of facets around a flat table, one SVG so it stays crisp small. Each
   facet is its own shade, lit from the top left (lighter there, darker bottom right), with hairlines where facets meet
   and one sharp white highlight on the upper-left facet. The table has a soft glow inside. The game's **short name is
   in the box under it** since Build 79 (it was set into the stone's lower half). Inside the table, like a crystal ball, the app's **real pictures** come
   one at a time (Matt, 2026-12-30: "hard to make out"; the stones had shrunk from about 137 px to 91 on a phone, leaving each
   picture 33 px wide, two at once, half behind the name; then 54 px, and 60 px from Build 79): a blurred ghost gathers from below, the picture clears and stays about
   4 s, then thins out upward as a random next one gathers. Its edges are feathered, and the gem's color closes in around it, with the
   glass's sheen over it, so it's in the stone and not on it. A game with no pictures shows three sparkles in its color
   (never letters like "BP"). The pool (`gemPeeksOf` in `src/lib/home.ts`, tested) is the app's pictures from every
   Block, one Page at a time. Under the stone, on the page, two soft shapes (gradients, no filter): a small dark contact
   shadow and a wider glow in the gem's color, like light through glass. A small star twinkles at the highlight, and
   hovering with a mouse lifts, tilts and shines it.
   How it's built, so it stays smooth and whole (2026-12-29): everything with an edge is SVG, drawn from the one hexagon, and nothing
   is cut out with `clip-path`. The pictures' box is a plain rectangle that never moves, its corners under the facets, whose edge is
   the table's. Only the outline meets the page: edges stacked on one line harden into steps. On an ordinary screen the outline and
   the lines between facets are two soft lines each, as dark together, since one thin line breaks into dots on a slant; from 200% it's
   one clean line. The row leaves room above for the points and the lift on hover (`.home-tiles`), which it used to cut off flat. Motion
   is transform and opacity only (the blur is a still, pre-blurred copy that fades out as the sharp one fades in; each
   picture's ghost moves on its own, a little ahead); gems off screen pause; with reduced motion one picture stands
   still. The stone is 80% of its column, centered, and rests on its **stand** (Matt, 2026-12-15): a white label
   edged in the gem's color, starting under the stone's lower part so its shadow and glow fall on it, which ties the
   details to their gem without boxing the stone in. Since Build 20 the stand is a **slim strip**: its name (Build 79), what it's
   played on and its kind ("Switch 2 · Tactics RPG"; "Nintendo" dropped before Switch), then what's live in it ("517
   entries · 3 updates waiting": entries a visitor sees, `entryCount`, and waiting updates from one query for the whole
   page, `waitingCounts` in home-data.ts, a paste-in batch counting once; `gemLines` in home.ts, tested). "Out" and
   "Look" are gone (Matt: Look doesn't matter to players); the full name is read out with the tile. "Your game next?"
   stands on one in the split outline ("Its Workshop opens right away" and Start a game). The stand's fill stays white and the names ink on purpose, so neighboring gems' colors (Fortune's
   Weave's red beside Ocarina of Time's green) don't add up to a festive look. The whole tile opens the app; the Workshop is reached from the
   app and from "Know a game? Help build its app" below. Two to a row on a phone (as before), three on a tablet, and
   **five on a computer** with the stone capped at 168 px (Build 20: they were oversized there); hover still lifts, tilts
   and shines it with a mouse, never under reduced motion. More than four games add **All games** (A–Z or genre) under
   the grid. A game's cover picture (`GamePicture`) still shows in the search
   results and All games.
4. **Most wanted** (Build 20): the games players asked for most (`wanted_games`, counts only, never who), each with how
   many and **Start it** (the same form, the name filled in). **Only games two or more players asked for** (Matt,
   2026-12-21: a name one player typed never shows to everyone, so a rude or joke name needs company first; `MIN_ASKS`
   in `src/lib/asks.ts`, and `wanted_games` itself from 20261221100000_wanted_two_asks.sql). The one asker still sees
   their own count in the search ("1 player wants …"). Five, then **See all**. Read in the browser after the page
   shows, and again after an ask; hidden while there are none. A game that gets started takes its asks with it (linked
   by a trigger on `games`) and leaves the list.
5. **Just built**: the newest changes to reach every app, by day, **one row each saying what changed** (Build 20,
   `changeLine` in `src/lib/change-line.ts`, tested, from Build 14's change keys and the version each Draft was written
   on): "Anna: HP growth 45 to 50, by <builder>"; several stats of one chart are one row ("3 stat growths"), several
   fields "Picture, Growths and 1 more"; a new picture shows as the row's piece, added symbols show small. A tag or key
   fact shows its words when short and not a spoiler; anything longer only says it was added or updated. New entries, and
   rows whose versions can't be read, keep the old words ("new in the app", "updated"). Hidden until something is
   published.
   Then **Market Day thanks** (docs/rewards.md, 2026-12-12): the builders of the last Market Day across every game, with
   their changes, games and Founding Builder numbers, linking to their profiles. Hidden until the weekly job has kept a
   week, and when the newest is over three weeks old.
6. **Built by the village** (docs/rewards.md), then **Know a game? Help build its app.** (on ink): three steps whose pieces fill in (outline, outline, solid), a yellow
   button into each game's Workshop, How it works, and **Credit where it's due**: your name on what you build (with the
   newest real one), **Founding Builder, numbered #1 to #100** with the numbers left (the recruiting line; hidden until
   the rewards SQL is run), the title ladder from `src/lib/ranks.ts`, a badge per game.
7. **Goes where players already are**: the newest videos on entries with the creator's name across the top (from
   YouTube, never from whoever added it; "Videos from N creators so far"), each opening the entry it's on; and three
   lines on Discord (Share cards, posts when an app gets better, servers listed on a game's app).
8. **Footer**: the logo, "Made by players, for players", CC BY-SA, who made each game listed (docs/games.md, "Who made it"; Build 75), the fan-project line.

## Rules

- **When a list can't be read** (2026-12-26): Just built and the creators' videos are asked for once more (`src/lib/home-read.ts`); if that fails too the
  section stays away and the answer is kept about a minute, not an hour, so it's back soon after. On the server each try needs a signal of its
  own, or Next answers the second with the first reply. Rehearsed on a copy built while both lists failed: back 71 seconds after they answered.
  A game's own Just built (`JustBuilt.tsx`) asks twice too.
- **Nothing made up.** Every name, count, credit and video comes from the apps and the village's records. A section that
  needs community content shows only once there is some.
- **Nothing names a game in code.** What shows is picked by rule (the builders' Page order, pictures first), so it works
  for any game.
- **Spoilers stay off** the front page, in the search, the tiles, Just built and the videos.

## Checked

2026-12-11, local dev server against the live database: computer (1366 px) and phone (375 px), every section with real
data, "Dead Hand" from Try filling the search with results, "Back to Fortune's Weave" after opening the game, no sideways
scroll on the phone, no console errors.

2026-12-12, the search pass: "oot", "zelda", "fe" and "fire emblem" each put the right game first ("oot" and "fe" show
nothing else), "iro" still finds the Iron items, Items reads 372 on both cards, the wordmark is whole, computer and phone
signed out.
