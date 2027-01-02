# Build log

What changed, newest first: one short entry per change, with the date and the spec that holds the details. Started 2026-12-24;
earlier builds are in git and in each spec.

## 2027-01-02: The village's notes in a chat are never cut (note-not-cut)

- **Seen** (Matt, on an iPhone): on Alexandra's chat, "Updated in the app" was cut through its first line of words. It was never meant to fold: once a chat was longer than its box, the list squeezed every
  such note, and in a longer one they were gone altogether, on computers too.
- **Now** every row of a chat is as tall as what's in it. All 11 kinds: updated, new, removed, back, withdrawn, new version, declined, put back, and a sheet's batch added, declined or undone.
- **Areas**: one class in `Chat.tsx` (every chat's list); a test in `discussion.spec.ts`. **Migrations**: none. **Spec**: docs/chat.md, "System notes".
- **Open**: nothing.

## 2027-01-02: The front page's left column can't stay missing (last-report)

- **Seen**: train O's full suite, once. On a wide screen the small games and the links (Credits too) stayed hidden, even at the page's end.
- **Why**: a busy browser hands a screen watcher several reports at once, oldest first, and ours read the first. The column kept the old answer until the next crossing. All seven watchers written that way read the last one now.
- **Kept out**: a rule in `rules.test.ts`, and a test in `home-more.spec.ts` that holds the reports back and hands them over together. Only the column is proven by that test; the others are the same one-word mistake.
- **Areas**: `HomeTiles`, `HomeFeed`, `FindPin`, `GameGem`, `BannerStage`, `TierList`. **Migrations**: none. **Open**: the full suite, with the train.

## 2027-01-02: A message in an entry's chat is sent from the entry's game

- **Now** the database refuses one that isn't ("That isn't in this game."), as it already did for chats under posts. Nothing changes for anyone using the site, and messages already there stay.
- **Areas**: `chat_place_check`. **Migrations**: `20270204000000_chat_in_its_game.sql`, run by Matt (2027-01-02). **Spec**: docs/chat.md. **Test**: `chat-in-its-game-check.mjs`.

## 2027-01-02: An entry's chat with a poll or picture is on the front page (Build 93)

- **Seen** (Matt): a poll added to Alexandra's own chat was nowhere on the front page. He picked 3A, pictures 19.
- **Now** such a chat is a card among the posts: the entry's picture and name, the question, the poll to vote in (or the picture), and the latest answers. The second of every four cards at most, so it takes a post's place and adds no row. Words-only chats and spoilers stay out.
- **Areas**: `HomeFeed`, `useFeed`, `useFeedPosts`, new `EntryHead` and `useEntryChats`, `home-feed.ts`, `front-answer.ts`, `front.ts`; shared: `usePosts.ts`, `post-holds.ts`. **Plan**: `docs/build-93.md`. **Spec**: docs/home.md.
- **Migrations**: `20270203000000_entry_chats.sql` (one reading function and two indexes), run by Matt (2027-01-02). The site works before it, without these cards.
- **Tests**: `entry-chats-check.mjs`, unit tests, new `e2e/home-entry-chats.spec.ts`. Looked at on phone and computer; the home specs pass. **Open**: the full suite, with the train. Answers from before chats had names (before 2026-11-01) are in a card's number but not among its latest answers.

## 2027-01-02: A long list scrolls smoothly again, and a flick goes further (grid-stops-waiting)

- **Seen**: scrolling 394 pictures on a slowed phone dropped more frames than it had. Two causes, both ours.
- **The big one, live since train M (search-box-shrinks)**: the rule that gives a Page's search the whole row on a phone asked with `:has()`. With it, the browser worked out a long list's styles again some 20 times in one scroll, about 90 ms each. It now says "what follows the search in its row", and the row behaves as it did. `rules.test.ts` keeps `:has()` off it.
- **The small one (small fixes 3)**: pictures past the first screen came to be one by one as they neared. From the first touch, key or scroll none is held back now, and the browser's own waiting does the rest. Opening a phone page still starts only 22 pictures (39 on a computer). Takes away the watcher that followed the scroll.
- **Measured** on built copies, medians of 9, one night, a new graphics driver. Frames dropped, and the longest:

  | | Train L | Main before this | Now |
  |---|---|---|---|
  | Grid | 14.4%, 50 ms | 33.6%, 133 ms | 14.2%, 50 ms |
  | List | 21.8%, 34 ms | 29.8%, 150 ms | 21.7%, 34 ms |
  | Flicks to the grid's end | 13 | 13 | 7 |

- **What the small one is worth**: flicks that carry about twice as far over the same page (8 and 14 the evening before), not fewer dropped frames: train L still had the old waiting. The first touch takes one frame of 50 ms (67 at most), 17 before.
- **Areas**: `LongList.tsx`, `long-list.spec.ts`; shared: `globals.css` (`.find-row`), `rules.test.ts`, comments in `PageView.tsx` and `capture.ts`. **Migrations**: none. **Spec**: docs/blocks/characters.md, "A long cast".
- **Open**: the full suite, with the train.

## 2027-01-01: The front page is where you discover (Build 92)

- **The posts keep going** (2B): eight at first, eight more by themselves before the end is reached, until none are left. Then it says so and links to the forums.
- **On a computer from 1,200 px** (1C): once the big gems have scrolled away the games wait, small, at the left. Just built is at the right. Both stay in sight. On a phone Just built is between the 4th and 5th post.
- **No footer** (Matt picked A, pictures 20). Most wanted is a card after the 8th post with the links under it, or under Just built and under the games on a wide screen. The small print opens from "Credits".
- **Takes away**: the Just built strip under the posts, "More in the forums", the footer and its "Forums" link, and the yellow on Most wanted's "Start it".
- **Signed out** it still asks the database nothing: later posts are shared answers, a minute old at most.
- **Areas**: `HomeFeed`, `HomeTiles`, `useFeed`, `HomeLinks`, `Asks`, `front-answer.ts`, `/api/asked/front`; shared: `globals.css`, `asked.ts`, `usePosts.ts`, `GameGem.tsx`. **Migrations**: none. **Specs**: docs/home.md, docs/database-use.md. **Tests**: new `home-more.spec.ts`; new `scripts/perf-feed-more.mjs`.
- **Measured** (a built copy, Pixel 7 screen slowed 4x, 4G, 72 made-up posts flicked through, 9 runs): nothing moves (layout shift 0). A bare end is in sight for 0 to 0.3 s in all, over the whole way down. Each lot costs 2 to 5 dropped frames as it arrives; 9 to 15% of frames drop around an arrival, 0 to 6% otherwise (6 runs). The longest single frame was 133 ms, 83 or less in 8 of the 9.
- **Open**: nothing to compare that with. Reddit's home page answers the speed check with "Prove your humanity", and that wasn't got round, so "not worse than Reddit" is neither shown nor ruled out. The full suite hasn't run on this.

## 2027-01-01: The strip behind the clock and the bar under it are one color (strip-matches-bar)

- **Seen** (Matt, the app on his iPhone): in Pixel the brown at the top didn't quite match the bar. The bar's plain color was a darker brown than the wood painted over it starts with, and an iPhone may take the plain one. Fantasy had the same, harder to see.
- **Now** each look names its bar's top color once (`--bar-top`): it's the bar's plain color, its first 4 px, the page's canvas above it and what the phone is told. The wood and the night sky look as they did.
- **Also fixed**: going from Clean to Pixel in Safari left all of that ink until the next page. `HeaderColor` reads the bar itself now and hands its color on.
- **Areas**: `HeaderColor.tsx`, `fantasy.css`; shared: `globals.css`. **Migrations**: none. **Test**: `e2e/header-bounce.spec.ts`, one of them in Safari's engine. **Open**: only a real iPhone shows the strip itself.

## 2027-01-01: A game's forum holds no live line signed out (Build 91, slice 1)

- **Signed out, a game's forum list is only read**: no live line, no chat read before it's pointed at or touched, and "Busy elsewhere" comes from the forum home's kept answer. It's read again on coming back to the tab, or from a chat, after a minute.
- **A chat opened from it is live as before**, and signing in makes the list live again. Signed in, the page works as it did.
- **Counted** (Fortune's Weave and Ocarina, a dev server, its doubled question left out): live lines 5 and now 0; questions as it opens 8 and now 7; Busy elsewhere's 2 and now 0.
- **Takes away**: "3 here now" on that list for someone signed out. They aren't counted in it either, so everyone else's number there can be lower.
- **Areas**: `usePosts.ts`, `useWorkshop.ts`, `here.ts`, `ForumShell.tsx`, `GameForum.tsx`, `catch-up.ts`. **Migrations**: none. **Specs**: docs/database-use.md, "Signed out"; docs/forums.md. **Tests**: three in `forum-live.spec.ts`, a row in `database-use.spec.ts`.
- **Open**: slice 2, the 7 questions left (docs/builds.md, Build 91).

## 2027-01-01: The Staff room says when phone alerts aren't working (push-says-so)

- **For the Admin only, under Trouble**: a quiet line when errors or serious reports can't reach Discord, and why: no link, not a webhook, or Discord doesn't know it any more. Nothing is shown while both work.
- **It asks Discord about the link** when the Admin opens the Staff room, which posts nothing. So it's how things are now, with no table. The link itself never leaves the server.
- **Vercel's log** says once, for each server, that a link is missing. Before, nothing did.
- **Areas**: new `push-check.ts`, `/api/pushes`, `PushCheck.tsx`; `StaffRoom.tsx`; shared: `oops-send.ts`, `oops-server.ts`, `serious.ts`, `serious-server.ts`. **Migrations**: none. **Specs**: docs/errors.md, "Is it working?"; docs/staff.md.
- **Open**: the full suite and a built copy haven't been run on this. Discord's real answer can only be seen on the live site.

## 2027-01-01: A hold on a card's controls is a hold on the card (hold-near-controls)

- **Seen** (Matt, on an iPhone): a hold that landed on a profile's tier letter opened the tier list, not My play.
- **Why**: a card's hold left out every button and link on it. **Now** on a card that can be marked they act on a tap only, and a hold anywhere opens the menu. A control's own long-press tip gives way there.
- **Areas**: `Talk.tsx`, `Tip.tsx`, `TextLinks.tsx`, `globals.css`; `hold-quiet.spec.ts`, `rules.test.ts`. **Migrations**: none. **Spec**: docs/blocks/my-play.md, "On an iPhone".
- **Open**: that no link preview shows beside the menu is for Matt's iPhone to prove.

## 2027-01-01: What you type in a Page's search stays in view on a phone (search-box-shrinks)

- **Fixed**: with words typed and "Whole game" picked, the room to type was 1 px on Fortune's Weave's Units, so the words couldn't be seen, and "In the app" above the results broke over three lines. The box shared its row with the
  route, and where it looks never gave any room back. At 320 px it was 28 px with nothing picked at all.
- **Now** the search has the whole row while someone types in it or reads its results; the route or spoilers beside it step aside and come back when it's put away. 120 px or more for the words at 320, 375 and 430 px, in every skin.
- **The route's chip** is one of what steps aside, on a phone only. It's back, naming the route, once the search is put away; meanwhile each find says which route it's on (`e2e/kept-filters.spec.ts`).
- **Since when**: Build 63 on a Page with one Block, and Build 71 on every Page with a route, which put the route beside the search. Train L's switch (Build 87) only made it easier to see.
- **Areas**: `PageSearch.tsx`; shared: `PageView.tsx` (the row's name), `globals.css` (`.find-row`); `e2e/page-search.spec.ts` (fails before the fix). **Migrations**: none. **Spec**: docs/app-design.md, "Page search".
- **Open**: with the search put away on a 320 px screen, the route's chip still runs to the screen's edge, as before. The full suite hasn't been run.

## 2027-01-01: Trouble shows on coming back to the Staff room (small-fixes-7)

- **The Trouble list is read again** when the Staff room comes back into view, or its Tools tab is picked. It was read once, so what broke while the page was open waited for a reload (Matt, on an iPhone). No timer, no live line.
- **"Nothing waiting in your games. Nice." no longer stands over an error**: the line is gone while Trouble has one, and "Nice." is gone for good.
- **Tests**: the made-up creature's card is a test of its own in `my-play.spec.ts`, left out on a dev server, which hasn't got that game.
- **Areas**: `TroubleList.tsx`, `StaffRoom.tsx`, `mods.spec.ts`, `my-play.spec.ts`. **Migrations**: none. **Spec**: docs/errors.md, "The list in the Staff room".
- **Open**: the made-up creature's test hasn't run since it was split off; it needs the built test copy.

## 2027-01-01: Four speed scripts run to the end again (speed-scripts)

- **They follow the site as it is**: `perf-phone` (My list is a tab now; the tray on a map's place is gone, so it isn't timed), `perf-chat` (picks the site forum's own chat with the most replies, and prints which; post 225 isn't
  on this PC), `perf-page-search` (focuses the box instead of clicking it) and `perf-long-list` (waits for its list, not for a quiet network).
- **A thing that's gone stops the run** with what the script was doing and what it looked for, and no numbers (`scripts/local/must.mjs`). Tried on all four by taking something away.
- **Measured** on a built copy of `545334a3`, local database, medians. CPU 4x slower, except the chat's first row:
  - Page jumps, ms: home to game 389, Units 579, Classes 305, Items 1,360, World 486, back to the game 223; the second time Units 340, Classes 322, Items 896. The tier tray follows the finger in 25 ms, 28 after a flick, no frames dropped.
  - A chat of 2 messages, no picture, ms: fresh link 253, again 83, the list 230, opened from it 32, back 17, reopened 17. On a 4x slower CPU: 852, 336, 894, 149, 73, 56.
  - Page search, from the pause to the list, ms: this Page 44, the whole game 61 the first time and 48 after, the home 71.
  - Long list, frames dropped to the end: grid 29% (84 ms at worst), List 30% (83 ms).
- **Areas**: the four scripts, new `scripts/local/must.mjs`. **Migrations**: none.
- **Open**: on a phone with a game's route beside it, the search box is 1 px wide once words are typed and "Whole game" is picked, so the words can't be seen. The long list drops more frames than Build 72's record (12% and 21%), and why isn't known.

## 2027-01-02: Who can set a message aside with a report (audit-fixes-8)

- **A report for a child's safety or private information hides the message at once** when it's from a villager whose votes count, or one trusted there. Anyone else's reaches staff the same way, first and urgent, and the message stays until they've read it.
- **The form says "may be hidden"**, and the Staff room marks such a message "Still in its chat" when it hasn't been hidden.
- **Areas**: `reports.ts`, `OpenReports.tsx`, `hold_reported` in the database; `package.json` (the new check). **Migration**: `20270202000000_whose_report_hides.sql` (not run yet; before or after the site, either way). **Spec**: docs/staff.md, "Serious reports".

## 2027-01-01: A hold on an iPhone opens only our menu (hold-on-iphone)

- **Seen** (Matt, on an iPhone): holding a portrait in Profiles opened the phone's own picture menu and never ours, and on an item's card the phone's magnifier stood over the gem.
- **Why**: rows in lists told the phone to keep out of it, cards never did, and Profiles draws cards. **Now** one rule covers everything that can be held. Words on a card can still be picked.
- **Areas**: `globals.css`; new `e2e/hold-quiet.spec.ts`, one rule in `rules.test.ts`. **Migrations**: none. **Spec**: docs/blocks/my-play.md, "On an iPhone".
- **Open**: Matt's iPhone after the deploy is the real proof; no test browser has those menus.

## 2027-01-01: A game Page stops fetching screens nobody has opened (audit A9-2, cuts 1 to 3)

- **A link to another part of the site is fetched as a finger or the mouse reaches it**, not as soon as it's on the screen (`SoonLink.tsx`): the Workshop, the front page, and the account menu's and bell's links.
  Next fetches every link in view, scripts and all. A Block's "+" and the pencils open a sheet over the app, so they fetch no page at all. A game's own Pages are still fetched ahead.
- **The forum comes by itself once the page has loaded and is idle** (`useFetchWhenIdle`), so its first tap is as quick as it was; on a phone asked to save data it waits for the touch.
- **Measured**, built copies of main and this, phone width, signed out. Scripts on a first visit to Fortune's Weave's Items: 1,042 KB and now 863 (63 files and 53), requests 97 and 82, everything together 1,346 KB and
  1,151. The game's home: scripts 1,058 and 847. About 58 KB of what's left is the fix form, fetched when the page is idle (`FixSheet.tsx`).
- **First taps**, CPU slowed 4x on a 9 Mbit line, from the finger lifting to the screen drawn, the middle of 5 taken in turns with main: the forum 0.51 s and now 0.50. The Workshop 0.64 and 1.12: that wait is the price.
- **Tried first**: the forum only from the touch. Scripts were 728 KB, but the forum's first tap went from 0.89 s to 1.45 (that run was slower for both), and it's the tap we most want people to make.
- **Kept so**: `rules.test.ts` fails on a new link of this kind that fetches ahead; `e2e/fetch-ahead.spec.ts` checks a built copy and prints its KB of scripts.
- **Areas**: new `SoonLink.tsx`; shared: `PageLinks.tsx`, `PageLine.tsx`, `Logo.tsx`, `AccountButton.tsx`, `ModPowers.tsx`, `Inbox.tsx`, `ChatBubble.tsx`, `Blocks.tsx`, `AppNav.tsx`, `ForumLobe.tsx`, `FixButton.tsx`, and the other Workshop links on
  a game's screens. **Migrations**: none.
- **Open**: the full suite (the train's). The front page and the forum home still fetch the screens their own links lead to.

## 2027-01-01: The Forum bubble, after Matt tried it on his phone (Build 89b)

- **Home's end of the bar is 8.5 px higher**: the stick, its outline, the bubble and Pixel's tile. The stick's middle is now level with the middle of the tabs' symbols. The bar itself and the page's room for it are as they were.
- **The bubble by Home is turned round**, its tail toward Home. One constant turns it back (`TAIL`, `ForumLobe.tsx`). The header's is untouched.
- **The phone app's strip behind the clock**: on an iPhone it was ink in every look. The app asked for a black strip and gave one color for the whole app, which can't follow a look. Both are gone: the page's own color is the only one it's given
  (`HeaderColor`), on one tag that stays from page to page.
- **Areas**: `ForumLobe.tsx`, `HomeStick.tsx`, `HeaderColor.tsx`, `manifest.ts`; shared: `globals.css`, `layout.tsx`. **Migrations**: none. **Spec**: docs/home-button.md, "The Forum bubble".
- **Open**: the strip can only be proved on a real iPhone, and the app may have to be taken off the home screen and added again first. The full suite and a built copy haven't been run on this.

## 2027-01-01: Signed out, the forum home listens to nobody (train L)

- **The forum home** opened up to eight live lines for "3 here now" for someone signed out. Now none, as on the front page. Signed in it is as before.
- **Why no test saw it**: who is here is never listened for in a test browser. The signed-out tests and `perf-signed-out.mjs` now look like a person's browser.
- **Areas**: `ForumsHome.tsx`, `e2e/database-use.spec.ts`, `scripts/perf-signed-out.mjs`. **Migrations**: none. **Specs**: docs/database-use.md, "Signed out"; docs/forums.md, "The forum home".

## 2027-01-01: Every post on the front page shows what it holds (Build 90)

- **The real thing in every card** (Matt's note 14, pick 17B): a post's picture, poll, entry card or video, drawn by the chat's own components. Vote, open the picture or the card, and play the video without leaving. What's more than one is a
  link into the chat.
- **Gone**: the leading post's cropped picture and grey poll pills; "A poll", "A picture", "#Name" and raw addresses standing in for a post's things; one message on each other card that holds something; signed out, the feed's live lines (new messages by
  themselves, "3 here now") and the chats read ahead.
- **Nothing moves**: each kind has its height before anything loads.
- **Signed out it asks the database nothing**: one answer a minute for everyone (`/api/asked/front`), Most wanted too (`/api/asked/wanted`).
- **Areas**: `src/components/home` (new `PostHolds.tsx`), new `post-holds.ts`, `front.ts`, `front-answer.ts`, `things.ts`; shared: `asked.ts`, `usePosts.ts`, `linked.ts`, `LinkCards.tsx`, `useWorkshop.ts` (one way to write a vote), the chat's `Poll.tsx`,
  `VideoCard.tsx` and `Player.tsx` (moved out, unchanged), `globals.css`. **Migrations**: none. **Specs**: docs/home.md, "What a post holds"; docs/database-use.md, "Signed out". **Tests**: new `e2e/home-holds.spec.ts`.
- **Open**: a chat has no chart of its own: a shared sheet shows as its card. A reply's picture or poll is still words. The full suite and a built copy haven't been run on this. Not tried on a real iPhone.

## 2027-01-01: Builders is in the front page's footer (builders-link)

- **The village's Builders page** (`/builders`) has one plain link, "Builders", in the front page's footer. Nothing led to it since the old front page went. So that all five links fit on a line, the footer's parts sit side by side from 1024 px (640 before).
- **Gone**: what only the old front page used in the search box (entries inside the games, its chips, "Back to …"), in the build animation (the card crossing the line, the ghosts stacked behind it) and in what the front page reads
  (the videos row). The search and the animation look and work as before.
- **Areas**: `HomeFooter.tsx`, `GameBrowser.tsx`, `BannerStage.tsx`, `HomeStrip.tsx`, `HomeFind.tsx`, `banner.ts`, `banner-pace.ts`, `game-search.ts`, `home-data.ts`, `home-read.ts`; shared: `globals.css`. `home/Continue.tsx` is deleted.
  **Migrations**: none. **Spec**: docs/home.md.
- **Open**: the full suite and a built copy haven't been run on this.

## 2027-01-01: Two more forum jumps (no-jump-4)

- **A Village line whose entry or comment is gone is never drawn.** It was drawn, looked up, then taken away, moving the whole list. All now waits for its lines' look-ups, 1.2 s at most, so their words are whole from the
  first draw too. It never waits for the game's entries (Build 84): while those are on their way, a line's own entry is asked for. Ocarina's forum: a shift of 0.15 to 0.23 before, 0.001 now.
- **Rising on the Village forum** holds the height of five cards on a first visit, not of one. `/forum`: 0.20 to 0.30 before, 0.009 now.
- **Builders' titles** are kept on the device, as the lists they're in are: on a return visit they came a moment after the kept list and pushed it down a line.
  On a first visit a forum asks for them as its list starts loading, and its first draw waits for them, half a second at most from then.
- **Areas**: `ForumLine.tsx`, `GameForum.tsx`, `VillageForum.tsx`; shared: `linked.ts` (a live card already looked up is drawn at once), `forum.ts` (one number, named), `BuilderName.tsx`, `usePosts.ts`. **Migrations**: none. **Spec**: docs/app-design.md,
  "Nothing moves once it's drawn".
- **Open**: measured on a dev server; a built copy's numbers, and how much later All is drawn, are still to come.

## 2027-01-01: A shared link opens the card, and the card shows its hold (Build 85)

- **A link to an entry opens its card over its Page** (Matt's pick 5A), the one a tap in a list opens. Closing it leaves you at that entry's row, ringed for a moment. Before, a link to a character turned the cast to
  Profiles, and the search, the chips and a row of faces came before the name. Guides and Timelines are as they were. A cast small enough to open in Profiles gets the card too, and closing it stays on them.
- **The card shows the hold** (pick 1B): on a phone, on the first card that can be marked, the picture presses itself in and says "Hold to say you have it". Two cards at most, never after a hold. The list's hint says it in words too.
- **Gone**: the switch to Profiles on a link, with the faces and chips above the name; the welcome note while a card is open (it waits for the Page); the list hint's picture of a menu.
- **Fixed on the way**: a list's hint was counted as shown while a card was open over it, where nobody could see it. And an address with a card on top of another (a reload, or shared) could draw them the wrong way round.
- **Areas**: `Characters.tsx`, `MyPlay.tsx`; shared: `blockParts.tsx` (every Block's card), `Peek.tsx`, `entries.ts`, `PageView.tsx`, `useHint.ts`, `my-play.ts`; new `e2e/first-card.spec.ts`, and nine specs that looked for a linked profile in the
  page. **Migrations**: none. **Specs**: docs/blocks/README.md, "An entry is a link"; docs/blocks/my-play.md, "The hint"; docs/blocks/characters.md.
- **Open**: after closing a card far down a list the welcome note is at the top of the Page, out of sight until they scroll up. The full suite and a built copy haven't been run on this. Not tried on a real iPhone.

## 2027-01-01: The tab's and the app's icon are the current logo (old-logo-out)

- **Every icon is made from the header's mark**, `header-mark.svg`, as it is: the browser tab, the phone's home screen and the phone app. The six-gem badge with the house in its middle was still there. On a phone the mark is on a white
  square; in a tab it's on nothing.
- **They reach phones that had the old one**: the icons' addresses carry a number (`ICONS`, `site.ts`), raised whenever they're remade, and the phone app drops its kept pictures once. The pages it kept stay.
- **Deleted**: the AI-made logo (two files) and hill picture. Village's posts to Discord still ask for the old logo's address, so it gives the app's icon now (`next.config.ts`); Discord may show the old one for a while.
- **Areas**: `scripts/build-logo.ts`, `manifest.ts`, `sw.js`, `site.ts`, `next.config.ts`, `Logo.tsx`, `og-card.tsx`, `globals.css`, `page.tsx`, the icons. **Migrations**: none.
- **One mark everywhere** (Matt: "Six-gem logo should not exist"): the footer, builder cards, every share picture, pictures of a Block and the page for when nothing loads wear the header's mark too. The
  six-gem files are deleted, `LogoMark` and `build-logo.ts` know one file, and `rules.test.ts` fails if a six-gem name comes back.
- **The old front page is gone** (`/?home=old`), with `/lab/banner`, its own parts and the switch between the two (`home-switch.ts`): only tests opened them. The front page's file is `src/app/page.tsx` again. Tests of
  asking for a game and Most wanted now run on it.
- **Open**: nothing (the Builders page's link and the last old-front-page code: builders-link, above).

## 2027-01-01: The forum's bubble lives by Home (Build 89)

- **On a phone in a game the way to the forum stays put**: the green chat bubble, with its number, sits in a lobe of the Home button's own outline, in the same spot on the game's home, every Page and the
  forums, on both sides and in all three looks (Clean's soft outline, the same in Fantasy's glass and gold, a small parchment tile in Pixel).
- **Taken away**: the Forum tab from the turning row, and the straight divider beside Home in Clean and Fantasy. The next tab shows a little further there, and opens from there too.
- **Home's stick is 12 px nearer the edge**, as in the picked pictures. Its chip and hold menu open a little higher, clear of the bubble. Its gestures are unchanged.
- **Areas**: new `ForumLobe.tsx` and `forum-count.tsx`; `AppNav.tsx`, `HomeStick.tsx`, `nav-tabs.ts`; shared: `globals.css`, `fantasy.css`. New `e2e/forum-bubble.spec.ts`. **Migrations**: none. **Spec**: docs/home-button.md, "The Forum bubble".
- **Open**: to try on a real iPhone, where the outline goes on down past the stick.

## 2027-01-01: Trouble reaches the staff (Build 88)

- **The Staff room has a "Trouble" line** for the ArchMods and the Admin: what broke on the live site in the last 14 days, on which page, how often, when last and in which deploy. It's the error that goes to Discord, cut down the same
  way first. Nothing is taken away for it: it's one folded line, only there when something broke. One count for all of Vercel's servers now, instead of one each.
- **A serious report is told in Discord**, in a channel of its own: that one is waiting, its reason and the link. Off until Matt sets `REPORTS_DISCORD_WEBHOOK` (docs/staff.md, "Serious reports").
- **Areas**: new `serious*.ts`, `call-staff.ts`, `cron.ts`, `/api/serious`, `TroubleList.tsx`; shared: `oops-send.ts`, `oops-server.ts`, `StaffRoom.tsx`, the seven places a report is sent from, `vercel.json` (a timer every 10 minutes, which
  needs the Pro plan), `package.json`, `.env.example`. **Migration**: `20270201000000_trouble.sql` (Matt ran it 2027-01-01).
- **Specs**: docs/errors.md, docs/staff.md. **Open**: neither Discord message has been sent to a real channel yet.

## 2027-01-01: One pair of votes under the change, and Report for everyone (Build 86)

- **One way to check an update**: "Looks right" / "Looks wrong" in the same box as the words that changed, on the card, in the chat and in the forum. Nothing opens or closes. "Looks wrong" offers one line, "What's in your game?".
  **Gone**: the wide yellow "I saw this in my game", "2 players saw this" (the front page's too), the line over the card, the chat's "Vote" button, "Matches mine", "Different in mine", and "Show in my app" before you've said it looks right.
- **In the forum's list** the box never changes height: the pair, and two lines of the change whose place is held till the game's entries are in. The whole change is one tap away.
- **Holding a message**: one gives a little and says "Hold a message for more", twice at most, signed out too (it slid aside three times before). "Feedback or report" is "Report".
- **Signed out, Report** opens the form with the message in it, no account needed.
- **A visitor's serious report calls the staff** at once too, like everyone's (with Build 88).
- **Areas**: new `ChangeCheck`, `WaitingWords`, `Diff`, `MessageReport`, `/api/report`; `Ghost.tsx`, `DraftVotes.tsx`, `checks.ts`, `human-check.ts`; shared: `Chat.tsx`, `Blocks.tsx`, `useHint.ts`, `globals.css`, `package.json`.
- **Migrations**: `20270131000000_visitor_reports.sql` (Matt ran it 2027-01-01). **Specs**: docs/blocks/ghosts.md, docs/chat.md, docs/staff.md ("Without an account").
- **Open**: a production build and the full suite.

## 2027-01-01: Conversations in a game's search (Build 87)

- **"Whole game" finds what was said, too**: one quiet line on top of the results, "In the app 9" and "Conversations 2". Matt picked the switch, so the two never mix. A conversation is found by its title or any message in it, once however many of its messages match.
- **What may be found** is the forums' search, asked for this game only. No new rights.
- **Replaced**: when nothing is in the app but someone talked about it, "See the conversations" stands where "Ask the village" was; asking is under them. The line is only there in Whole game with words typed, so nothing is added to a screen at rest.
- **Areas**: `PageSearch.tsx`, new `page-chats.ts` and `PageChats.tsx`; shared: `src/lib/chat-search.ts`. **Migrations**: none. **Specs**: docs/app-design.md, "Page search"; docs/forums.md, "Search".
- **Checked**: unit tests, the type check, lint, `e2e/page-search.spec.ts` and its neighbours on a dev server, both skins by eye, and the database checks for search and for a message that waits (a new one: nobody finds it by searching). The build and the full suite wait for their turn.
- **Open**: the Home button's own search (swipe up) still finds entries only.

## 2027-01-01: Signed out, a page asks the database next to nothing (audit A9-4, second half)

- **Questions from a signed-out reader's browser**: a game's home 7 to 0, Items 5 to 0, Units 8 to 0, an item's own address 7 to 2 (its videos, its chat's number), the forum home 3 to 0 and its live line gone. After counted on a built copy, before on a dev server without React's repeats.
- **How**: what every reader would ask alike, the site asks once a minute for all of them. Signed in, nothing changed. When that answer can't be had, the browser asks as before.
- **After review**: only an address written our own way is answered; an answer's wait at the edge counts towards its minute; votes that can't be read fail the answer instead of showing as none.
- **Gone**: Communities asked twice on a game's home; ten chats read ahead on the forum home before anyone points at one (signed out).
- **A minute behind at most**, signed out: counts, questions, and an update a moderator takes down.
- **Areas**: new `asked.ts` (two), `api/asked/[what]`, `scripts/perf-signed-out.mjs`; `JustBuilt.tsx`, `talk-counts.ts`, `waiting.ts`, `useCommunities.ts`, `news.ts`, `useQuestions.ts`, `useTierList.ts`; shared: `usePosts.ts`, `checks.ts`, the tests' `helpers.ts`, `forum-world.ts`, `seeded.ts`. **Migrations**: none. **Spec**: docs/database-use.md, "Signed out".
- **Checked**: types, lint, unit tests, and the specs it touches most on a built copy. The full suite waits for its turn.
- **Open**: the front page (6) and a game's forum (8), counted the same way. Fetching pages ahead (the audit's first half).


## 2027-01-01: A game's forum doesn't jump as it opens (no-jump-3)

- **A game's forum draws its list once**, when the posts and the Workshop's chats are both here. Since the posts got faster (Build 77, slice 2) they were drawn first, and the newer Workshop chats then pushed
  them all off the screen: a shift of 0.61 to 0.71 on a slowed phone, now 0.001 or less, signed out and signed in (Fortune's Weave, a production build). A first visit's list shows when it did before that build
  (1.3 s); a return visit's first rows come about 0.2 s later than before, in place.
- **It doesn't wait for the game's entries** (Build 84): a Workshop chat about one shows at once, its name's place held till they're in.
- **Areas**: `GameForum.tsx`, `ChatWindow.tsx`; `perf-shift.mjs` and `no-jump.spec.ts` cover game forums now. **Migrations**: none. **Spec**: docs/app-design.md, "Nothing moves once it's drawn".
- **Open**: two other jumps the check found, both on main already; fixed in no-jump-4. A "went live" line whose entry has since been removed is drawn, then taken away (Ocarina's forum with made-up content, 0.15 to 0.23). The Village forum's Rising
  grows as it arrives (`/forum`, 0.20 to 0.30).
- **Open, from the full suite on a busy computer** (both pass on a calm one): a link to a walkthrough's step can stop about 21 px low, likely because `land.ts` keeps it in place for 2 seconds and a very slow device may need longer (not
  proven). And `goes-with.spec.ts`'s Set up test, when its click takes over a second, tries again for a button that's now behind the open window; it should first look whether Set up is open.

## 2027-01-01: Every database function's current text, in a file (audit A8-3)

- **`supabase/current/functions`** has each of the 309 functions as it is now, and which migrations changed it. 97 were changed by more than one (`ship_draft` by 8). A fix starts from there. `npm run db:current` writes them in
  about 15 seconds; `npm test` fails when they don't match the migrations.
- **Areas**: new `scripts/current-functions.mjs`, `supabase/current/`; shared: `package.json` (one command, one step in `npm test`). **Migrations**: none. **Spec**: docs/hub.md, "Reviewing a migration".
- **Checked**: all 308 functions in the database on this PC match, letter for letter (the other one is an old `share_tier_list`). The check fails for a changed file and for one too many.

## 2027-01-01: Checks on every push (audit A8-2)

- **Every push, to main or a branch, gets a green or red mark on GitHub**: type check, lint and `npm test`. No browser tests, no secrets, no live database.
- **It doesn't stop a deploy**: Vercel still puts main live by itself. Read the mark on the branch before merging.
- **Areas**: new `.github/workflows/checks.yml`. No site code.
- **Open**: it hasn't run on GitHub yet; the first push shows whether it passes there and how long it takes (`npm test` is about 15 minutes on this PC). Whether main should wait for it.

## 2027-01-01: A made-up address is a true 404 (audit A9-5)

- **A made-up game, Page or entry answers 404** to search engines and apps that draw a link's card (docs/games.md, "Found by search"). A person sees the same page as before, and never waits for the check.
- **Areas**: `proxy.ts` (shared), new `there.ts` and `/api/there/[game]`. No page file changed.
- **Checked**: type check, lint, its unit tests, and one new test in `e2e/link-previews.spec.ts` on a dev server. Not yet: a production build and the full suite.

## 2027-01-01: Errors can reach Matt (errors-reach-matt)

- **When the live site breaks for somebody**, a short message goes to a private Discord channel: the page's path, the error's name and first line, the top of its stack and the deploy. Never who it was or what they wrote.
- **Off until Matt makes the channel** and sets `ERRORS_DISCORD_WEBHOOK` on Vercel (three steps in docs/errors.md). Off, nothing is sent.
- **Seldom**: the same error once in 10 minutes, 30 an hour from each server.
- **No screen changed.**
- **Areas**: new `oops*.ts`, `src/app/api/oops`, `instrumentation.ts`, `instrumentation-client.ts`, docs/errors.md; shared: `Trouble.tsx`, `global-error.tsx`, `.env.example`. **Migrations**: none. No new package. **Spec**: docs/errors.md.
- **Checked**: types, unit tests, `oops` and `trouble` specs on a dev server, and real errors sent to a stand-in for Discord. The build and the full suite wait for their turn.
- **Open**: what the code catches and carries on from isn't told of.

## 2027-01-01: Items and an entry's own address stay put too (no-jump-2)

- **Shift** at phone width, slowed 4x, on a dev server: Items 0.18 to 0.00, an item from its own address 0.11 to 0.00, Units 0.04 to 0.03 at most. The forum home for someone signed in with no chats, 0.32 to 0.04. To be measured again on a built copy.
- **Items**: a section not drawn yet was guessed at one height for all, so the next one's name showed for a moment, then left. It's guessed from its rows now.
- **A Page on its way** has its own color and shape (`PagePlace`). **Gone**: the gray box there, which sat lower than the Page.
- **Areas**: new `PagePlace.tsx`; `EntryWords.tsx`, `Items.tsx`, the Page and entry routes; shared: `badge.ts`, `whose.ts`, `first-draw.ts`, `globals.css`, `fantasy.css`, `perf-phone.mjs`, `perf-shift.mjs`. **Migrations**: none. **Spec**: docs/app-design.md, "Nothing moves once it's drawn".
- **Checked**: types, unit tests, and the specs of Items, Pages, the Page search, the forum home and `no-jump` on a dev server. The full suite waits for its turn.
- **Open**: signing in for the first time straight onto the forum home, with no chats, still jumps once. Scrolling down Items isn't timed again yet (`perf-items-scroll`, on a built copy).

## 2027-01-01: Several maps in one Block, and Map in Add Block (Build 80b-1)

- **A Block can have up to 8 maps**, with a row of their names over the map: the town, the cave under it. Pins, groups, zones and cards follow the map showing. Search, and a link to a place, turn to its map by themselves. With one map nothing changed.
- **The Workshop's Map** adds, names and takes out maps, and moves a place from one to another. A map with places on it can't be taken out.
- **Add Block offers Map**, so a game can have several map Blocks.
- **A player's own pins** stay on the map they were put on.
- **Parties lose nothing** when a builder removes a gear slot or unticks a Block: the account keeps what it already had that the Planner can’t show, and holding a unit no longer fails with "Couldn't save that" (backlog 37).
- **Gone**: nothing. The row of names shows only with two maps or more, so no screen gained a row by default.
- **Areas**: World's map, its editor, the entry form, Add Block, your own pins, shared maps, the Planner; shared: `find-entry.ts`, `Talk.tsx`, `EntryForm.tsx`, `Workshop.tsx`, `block-types.ts`, `sample-game.ts`, `setup-draft.ts`, `banner.ts`, `data/pages/types.ts`, `app-rows.ts`, `package.json`, `scripts/test-mymap.mjs`. **Migrations**: `20270129000000_more_maps.sql`, waits for Matt; run it before the deploy. **Spec**: docs/blocks/world.md, "Several maps".
- **Checked**: type check, unit tests, every database check, and the specs for maps, pins, My map, page search, the Planner, the Workshop and the new `e2e/more-maps.spec.ts` on a dev server. The build and the full suite wait for their turn.
- **Open**: 80b-2 (a second set of zones). Gear a device kept and the account never had stays on that device. Class steps with no Classes Block ticked need not have been saved before (gear must); the older check for the same member twice minds capital letters. Not tried on a real iPhone.

## 2027-01-01: A forum opens in fewer trips (Build 77, slice 2)

- **A forum's list** and **"Yours"** on the forum home are one question each, where each took several. A game's forum asks the database 20 things, was 28; the forum home 14, was 21. On a slowed phone a game's list shows about 0.4 s sooner.
- **Reply counts are whole**: a long or old thread on the forum home used to count only its recent replies.
- **Less asked for nothing**: a forum's list no longer reads reports, saves, or reactions and poll votes on their own.
- **Areas**: `usePosts.ts`, `early-chat.ts`, `your-chats.ts`, `my-chats.ts`, `linked.ts`, `work.ts`, the two forums and the forum home; shared: `chat-data.ts`, `useWorkshop.ts`, `Chat.tsx`, `people.ts`; the tests' stand-in databases. **Spec**: docs/forums.md, "Fewer trips".
- **Migration**: `20270130000000_forum_list.sql`. Matt hasn't run it. **It has to run before this code goes live**: without it every forum list says it can't reach the village.
- **"Yours" in a busy game**: today's `my_chats` looks at every update's message in the game for each entry you follow. With 30,000 messages in one game and 21 chats followed, 33 s in the in-memory database; 16 ms now.
- **Checked**: `npm test` on main `2fdf2186`; before that rebase, the build and the browser tests for forums, chats, the Workshop and the header. The full suite hasn't run.
- **Open**: the targets were under 20 and 3 rounds for a game's forum. It's 19 before any line about something the page doesn't have, and the 4th round is the reading ahead.

## 2027-01-01: Serious reports, and reporting a person

- **Four serious reasons** in every report list: Threat or harassment, Someone may hurt themselves, A child's safety, Private information. They go straight to the ArchMods and the Admin and stand first, marked "Urgent".
- **Two of them hide the message** until staff decide. Its author hears that it's being looked at, and how it ended.
- **Someone may hurt themselves** shows a line with where to get help.
- **Report a person** for their name, username or picture: from their profile, or from a message's report form.
- **Reset name**, for ArchMods and the Admin: with a reason the person reads, and 7 days before they can pick another.
- **Takes the place of**: the report form on messages and suggestions is one shared form now (`ReportPicker`).
- **Areas**: reports, the Staff room, profiles, the inbox, the mod log; shared: `reports.ts`, `inbox.ts`, `mod-log.ts`, `useWorkshop.ts`, `Chat.tsx`, `bits.tsx`, `Workshop.tsx`, `Questions.tsx`, `Videos.tsx`, `TierList.tsx`, `SharedSheet.tsx`. **Migrations**: `20270128000000_serious_reports.sql`, before the code; not run yet. **Specs**: docs/staff.md, "Serious reports", "Reporting a person" and "Names".
- **Open, for Matt**: the line with help and the service it names; the words of the four reasons. An alert outside the site for a serious report isn't built.

## 2027-01-01: Steadier when something fails (reliability-1)

- **A page that breaks** says "That didn't load" with Try again and a way back, inside the game's header, navigation and skin. Pressed twice, Try again loads the whole page anew. Gone: Next's bare error page.
- **The games list keeps its last good answer** when it can't be read, and asks again after a minute. Gone: the two starter games standing in for it. A build that can't read the list now stops, and the site that's up stays.
- **A server read gives up after 8 seconds.** All of them go through one reader (`src/lib/supabase/reader.ts`), in place of 15 of their own.
- **Chats catch up** after a phone sleeps, changes network or a tab is put away: one read when it's back, none while the line is up.
- **Areas**: new `error.tsx` (three), `global-error.tsx`, `Trouble.tsx`, `last-good.ts`, `catch-up.ts`, `supabase/reader.ts` and `timed.ts`; shared: `games-read.ts`, `games-data.ts`, `app-read.ts`, `supabase/server.ts`, `useWorkshop.ts`, `usePosts.ts`, `usePostVotes.ts`, `useQuestions.ts`, `useInbox.ts`, `StaffRoom.tsx`, `e2e/live-line.ts`. **Migrations**: none. **Specs**: docs/forums.md, "Alive"; docs/games.md; docs/database-use.md, rule 10.
- **Checked** on a dev server: new `e2e/trouble.spec.ts` and `catch-up.spec.ts`, the specs around them, and the unit tests. The build and the full suite wait for the merge.
- **Open**: errors don't reach Matt yet (his choice of how). Not tried on a real iPhone.

## 2027-01-01: Pages stay put as they fill in (no-jump-1)

- **A game's home and the forum home** hold every place from the first draw. Shift at phone width, slowed 4x, on a dev server: a game's home 0.31 to 0.00, the forum home 0.26 to 0.01 signed out, 0.12 to 0.03 signed in (the worst of any visitor is 0.06; under 0.1 is good). To be measured again on a built copy.
- **A first visit** reads "New to …?" and the route question at once: they're in the page's own HTML now.
- **Gone**: the gray bar in place of the route question, and the signed-out flash of an empty "Yours".
- **Areas**: new `first-draw.ts`, `scripts/perf-shift.mjs`, `e2e/no-jump.spec.ts`; `HomeNext.tsx`, `JustBuilt.tsx`, `ForumsHome.tsx`, `PartyHome.tsx`; shared: `PageView.tsx`, `BuilderName.tsx`, `useStored.ts`, `entries.ts`, `play-store.ts`, `shelf.ts`. **Migrations**: none. **Spec**: docs/app-design.md, "Nothing moves once it's drawn".
- **On a built copy** the forum home was still empty until its code ran: it read the clock even with no posts, and a page built ahead leaves out whatever does. It no longer does (found on train I).
- **Checked**: types, unit tests, and the specs of the home, credit, the planner and the forum home on a dev server. The full suite waits for its turn.

## 2027-01-01: Small fixes 6 (backlog 47 to 50)

- **Set up on a phone shows the Block's name whole**, on two lines when it's long. **Gone** there: the words "Set up", and "setup" on a moderator's Save button.
- **A profile never links to a game that was taken down, or names it.** The update keeps its title. What's live counts only games that are here.
- **Change only your name**: the form starts with the username you have. **Gone**: the empty username box a new person had to fill.
- **A long jump on the Items Page**: looked into, nothing to fix. Only a script's bare jump misses; what players tap lands right (docs/blocks/items.md, "Long jumps").
- **Areas**: `EditorShell.tsx` (shared by every Workshop editor), `FieldSetup.tsx`, `PlannerSetup.tsx`, `standing.tsx`, `BuilderHeadline.tsx`, `PublicProfile.tsx`, `me/Profile.tsx`, `ProfileDialog.tsx`. **Migrations**: none. **Specs**: docs/workshop.md, docs/staff.md.
- **Checked**: the type check and the touched browser specs, on a dev server. Not yet: `npm test`, a build and the full suite (the PC was kept quiet).

## 2027-01-01: Lighter saved pages (Build 84)

- **A game's home, forum and Workshop no longer carry every entry of the game.** The browser gets the entries once and keeps them for all three, so one changed entry doesn't save all of them again.
- **A Page no longer carries every entry's name.** Names of its own entries link at once, the rest a moment later.
- **Unknown addresses save nothing.**
- **A page isn't drawn again 15 minutes after a deploy** any more: for a day, only a publish does that (a game's home and Builders page look each hour).
- **Measured** on Pokopia, in saved pieces: one field edit 2,386 → 737, a rename 3,480 → 1,039, a visit to the home after a deploy on a phone 2,259 → 1,179. On a slowed phone the home, forum, Items and guides are as quick or quicker; the Workshop's tabs show 0.11 s later and its first entry 0.13 s sooner.
- **What now comes a moment later**: on the home, the first guides (their places are held), "Coming up" and search results; in the forum, Workshop chats and any chat about an entry; the whole Workshop. Posts don't wait. If the entries can't be had, the Workshop, search and those chats say so; the Workshop and search offer "Try again".
- **Areas**: new `whole-game.ts`, `whole-game-server.ts`, `useWholeGame.ts`, `fresh.ts`, `Fresh.tsx`, `entry-names.ts`, `WorkshopDoor.tsx`, `/api/entries`, `/api/names`; shared: `next.config.ts`, `PageView.tsx`, `PageSearch.tsx`, `HomeNext.tsx`, `GameForum.tsx`, `linked.ts`, `PageLinks.tsx`, `TextLinks.tsx`, `Guides.tsx`, `useVideos.ts`. **Migrations**: none. **Spec**: docs/database-use.md, "Pages Vercel saves".
- **Checked**: type check, lint, unit tests, and the browser specs for these screens on the dev server, with a new one, `e2e/whole-game.spec.ts`. The count and the times are from a production build. On the train with small fixes 6: type check, lint, `npm test` and the full browser suite (1,380 passed, 174 skipped).

## 2027-01-01: A check that the migrations folder matches live (db-compare)

- **`npm run db:compare`** puts the newest copy of live beside a database built from `supabase/migrations` and lists what differs, in about a minute. With `--with <folder>` it also says whether a branch's new SQL would run on live. Both databases are throwaways on this PC; live is never asked anything.
- **First run**: one difference, an old function (`share_tier_list` with three parts) that the folder makes and live doesn't have. The site doesn't use it.
- **Areas**: `scripts/db-compare.mjs`, `scripts/compare/schema.mjs` (new); shared: `package.json` (one command). **Migrations**: none. **Spec**: docs/db-compare.md.
- **Checked**: its unit tests, the type check, lint, and real runs on the copy of 2026-12-31. No screen changed, so no browser tests.
- **Open**: a migration that drops the old function, so the answer becomes SAME.

## 2027-01-01: Page colors you can read, in every shade and skin

- **Small words in a Page's color read at 4.5 to 1 or better** on a card, a box inside it, the Page's tint and a tag. Pokopia in Pixel was the worst (3.1 to 4.0). Each Page color has a word color beside it: the same hue, darkened only as far as it needs. Gems, tiles and backgrounds didn't change; nor did Fantasy.
- **The "you can edit this" outline** is a darker amber (#b07b0f), one in every skin: 3.0 to 1 on parchment, 3.7 on white.
- **Gone**: Fantasy's own list of word classes, and three hand-mixed darker shades (a recipe's "You have", the letter rail, a guide's small headings).
- **Areas**: new `contrast.ts`, `words.test.ts`; shared: `shades.ts`, `skins.ts`, `globals.css`, `fantasy.css`, `PageView.tsx`, `Guides.tsx`, `LongList.tsx`, `LinkCards.tsx`, `InboxRow.tsx`, `TextRef.tsx`, `Chat.tsx`, `Workshop.tsx`. **Migrations**: none. **Spec**: docs/skins.md, "Words in a Page's color".
- **Checked**: `npm test`, the build, five browser specs on a built copy, and the words on drawn Pages in Pixel and Fantasy. The full suite waits for its turn.
- **Open**: the forums' green "here now" words are still 3.3 to 4.1, and Fantasy's violet words and report red about 3: none is a Page's color. A pop-up over the page (an entry's sheet) wears the standard colors instead of its game's shade; that was so before.

## 2026-12-31: Votes that count (Build 81a)

- **A vote counts once the voter has a change in an app that someone else let in.** Anyone may still vote; the vote waits until then. Chosen moderators' votes always count.
- **A game launches** at 5 votes that count. Its card says how many more are waiting. **A picture blurs by itself** at 3 people whose votes count.
- **Moderators** read both numbers beside the vote buttons. Players see no new control and the same totals.
- **A change a moderator puts back stops counting**, and counts again if they bring it back (docs/staff.md, "Levels").
- **Trusted**, by hand, is in the database: given, taken, logged. In one game it acts in that game only. It has no button and no name yet (Build 81d).
- **Stricter at once**: an account under 2 days old with an old Discord account now has a new account's amounts, until it has a change that counts.
- **Gone**: "any 5 votes" for ready to publish and for launching, the Discord-age exception for new accounts, and the refusal to let a new account vote for a game. For moderators, the hidden totals and "leaning yes".
- **Areas**: Workshop updates and sheets, the forum's update card, the launch card, mod log; shared: `standouts.ts`, `src/lib/votes.ts` and `launches.ts` (new), `src/app/actions.ts` and `ModTeam.tsx` (publishing or choosing a moderator can launch a game, so both refresh the games list), `DraftVotes.tsx`, `ChatWindow.tsx`, `scripts/test-db.mjs`, `package.json`. **Migrations**: `20270127000000_votes_that_count.sql`, run by Matt 2027-01-01, before the deploy. **Specs**: docs/staff.md, "Levels" and "New accounts"; docs/games.md.
- **Checked** on main `2425e47`: type check, every database check, the build and the full browser suite, with a new spec, `e2e/votes-count.spec.ts`. On a phone the launch card's words now have the full width.
- **Open**: nobody can be marked trusted from a screen yet (Build 81d).

## 2026-12-31: The experience audit's first fixes (ux-fixes-1)

- **Fixing something on a phone**: Cancel and "Post my update" are one row pinned at the top of the card, in reach however far down you are and with the keyboard up. The card opens on the words people fix. **Gone**: the button at the foot.
- **Fantasy's bottom bar is solid** on a phone: the page passing under it no longer shows through its words.
- **Nothing moves under the finger**: the party picker stands alone while you pick, and the front page's first-visit strip rests, finished, and is gone next time. **Gone**: the party drawn above the picker, and the strip folding away.
- **The Workshop's three views are words**: Drafts, In the app, Questions, with what waits on the word. **Gone**: three icons, and the line under the Page's name saying which was on.
- **A map's cards**: after a swipe the lit card always ends up whole (it could rest cut off at the edge). `maps.spec.ts:229` was right.
- **A walkthrough's bar** could go on naming the next step when that step only touched its line and went back. That was found on the way; the test that failed now and then had its own cause, fixed there: it measured where the bar sticks before the page had.
- **React's 418 on a guide**: on a slow phone the waiting updates could be here before the Page took over what the server drew, so the browser threw the whole Page away and drew it again. The stores of waiting updates, shown updates, chat counts and tagged names now start from what the server knew.
- **The blank error page after a reply** (`localeCompare`): no real path reaches it. The database always sends a message's time; the audit's stand-in didn't. Nothing changed.
- **Areas**: the card editor, Workshop, Planner, front page, maps, walkthroughs; shared: `EntryForm.tsx`, `EntryPanel.tsx`, `Characters.tsx`, `Workshop.tsx`, `globals.css`, `fantasy.css`, `BannerStage.tsx`, `waiting.ts`, `shows.ts`, `talk-counts.ts`, `people.ts`. **Migrations**: none. **Specs**: docs/workshop.md, docs/home.md, docs/blocks/ghosts.md, planner.md, world.md, guides.md.
- **Checked**: `npm test`, the build and the full browser suite (1355 passed, none failed), on main `46b72de8`.
- **Open**: not tried on a real iPhone.

## 2026-12-31: Easier to tap, plainer words, and forums that lead with talk (the experience audit's fixes)

- **Small controls on a phone take a 44 px touch**, looking as they did. What stays small, and why: docs/app-design.md, "Tap room". A test measures 11 screens.
- **A sent report says so**: the thank-you was written but taken off the page at once. It now stays 6 seconds, on messages and suggestions.
- **Players' words**: the reply box, the chat search, a section's feedback, How it works, the inbox and profiles say list, section and suggestion. A chat with unsent words says "Unsent". The Workshop's own tools keep Block and Draft.
- **A forum leads with what people said**: a starter nobody has answered sits under it all, without a pin, two at most under All. "Busy now" looks back 14 days when the last 3 have nothing.
- **Gone**: the line "It shows in the main chat too.", the pin on unanswered starters, and the word Block in most players' paths.
- **Areas**: small controls across the game app, forums and Workshop; shared: `Chat.tsx`, `bits.tsx`, `Workshop.tsx`, `ScrollRow.tsx`, `ShareButton.tsx`, `forum.ts`, `usePins.ts`, `usePosts.ts`, `parts.tsx`, `inbox.ts`. **Migrations**: none. **Specs**: docs/app-design.md, docs/chat.md, docs/forums.md "Pins".
- **Checked**: `npm test`, the build and the full browser suite (1346 passed, none failed), on main `6ded0670`.
- **Open, for Matt**: reporting while signed out, the message menu behind a hold, "Village talk" against "Village forum", Village talk's topic "Blocks", and starter questions as suggestions in the new-post box.

## 2026-12-31: Recipes: a list you read without opening (Build 83, backlog 44)

- **A Checklist can show as recipes**: a picture grid where each tile says its number, name, what it needs and what it gives. The card adds the large picture and how to make it.
- **"What does #12 need?"** is 0 taps by scrolling and 1 by search, which finds a number first (before: 1 tap and a hunt, or 2).
- **Each small piece** opens its own card, and holding it offers the same as holding that entry itself: "I have it", "In my party", "Use with…". "You have 3 of 4" shows only once something is marked, and never calls an amount enough.
- **Gone on this look**: the dots, folding groups, "Next up", the totals line, and the filters "With what I have" and "Brings someone new". Other lists and boards are as they were.
- **Set up** has "Each entry looks like: a line to tick, or a recipe", which fills in which field is which. **Add Block** offers "Recipes" to moderators.
- **Areas**: new `Recipes.tsx`, `recipes.ts`, `RecipeSetup.tsx`; shared: `Blocks.tsx`, `EntryPanel.tsx`, `EntryLinks.tsx`, `MyPlay.tsx`, `Peek.tsx`, `PageSearch.tsx`, `PageView.tsx`, `Items.tsx`, `ListFields.tsx`, `FieldSetup.tsx`, `AddBlock.tsx`, `ChangeType.tsx`, `globals.css`, `fields.ts`, `collect.ts`, `entry-links.ts`, `page-search.ts`, `block-types.ts`, `setup-draft.ts`, `sample-game.ts`, `types.ts`; tests: `recipes.test.ts`, `recipes.spec.ts`, `test-games.mjs` (one more made-up Page). **Migrations**: none. **Specs**: docs/blocks/checklist.md, "Recipes".
- **Checked** on main `7066941`: `npm test`, the build and the full browser suite, where one map test (`maps.spec.ts:229`, a phone swipe; backlog 51) failed. Alone it passed 31 of 32 here, and 23 of 24 on main without this build, failing the same way.
- **Speed**, 275 tiles without pictures on a phone slowed 4 times: about 8 dropped frames a second while flicking, the same as the Items Page; longest task 76 ms (Items 117), 6 redraws (Items 73), nothing shifts.
- **Open**: tiles with real pictures, and a real iPhone, haven't been measured. A suggested "Recipes" Block needs a database change. Habitats is unchanged until a builder switches it, and has no pictures or how-to lines yet.

## 2026-12-31: Putting an entry back, and undoing a sheet

- **Earlier versions**: a game's moderators can put an entry back to any earlier version, from its Fix or from a published update's card. It shows what would change first.
- **Undo this sheet**: a published sheet comes out in one step. Later work is kept, and entries it had to leave are named.
- **Nothing is deleted**: putting back adds a version. The entry's chat and whoever's change came out are told, and it's in the mod log.
- **Gone**: "Published to the app." on a published update's card.
- **Areas**: the entry's editor, Draft and sheet cards, chat notes, mod log; shared: `EntryForm.tsx`, `Workshop.tsx`, `Chat.tsx`. **Migrations**: `20270123000000_put_back.sql`, Matt ran it 2026-12-31. **Specs**: docs/workshop.md, "Earlier versions, and undoing a sheet"; docs/blocks/spreadsheets.md.
- **Checked**: `npm test` and the full browser suite on main `437b39a`; one map test (`maps.spec.ts:229`, a phone swipe) failed once there and passed 12 of 12 alone. **Open**: nothing.

## 2026-12-31: The Planner, drawn from what you put together (Build 78b)

- **A card for each party member**: the next thing to do, with its tick, their class, their gear, and "Also with". A pale gem is an empty place: a tap opens the "Use with…" sheet with what fits.
- **Table** shows the same party in gems only. Under the party, folded: "Not in your party" and "Pairs".
- **What's put with someone anywhere** takes its place on their card, and what's picked here shows on the entries' own Pages. Everything on a card can be held.
- **Set up** is one list, "What players plan with": a tick for each Characters, Classes and Items Block.
- **Gone**: "Your plan for…" on a unit's card, the "Next up" box for a member's own step (their line turns yellow), the party's steps in "Your run", "To recruit" tags, Compare's own button (now in "…"),
  and in Set up "Party comes from", "Class steps" and "draws from".
- **Areas**: `plan-cards.ts`, `plan-setup.ts`, `PickSheet.tsx`, `PartyCards.tsx`, `PlacePicker.tsx`, `ClassSteps.tsx`, `things.tsx` (new), `BuildPlan.tsx` (gone); `Planner.tsx`, `MyRun.tsx`, `useParty.ts`, `usePlan.ts`,
  `PartyHome.tsx`, `Runs.tsx`, `PlannerSetup.tsx`, `UseWith.tsx`, `party-store.ts`, `planner.ts`, `my-play.ts`; shared: `MyPlay.tsx`, `PageView.tsx`, `Peek.tsx`, `EntryPanel.tsx`. **Migrations**: none.
  **Specs**: docs/blocks/planner.md, docs/blocks/my-play.md.
- **Speed** (`scripts/perf-my-play.mjs`, new; slowed 4 times, against main the same evening): the Party Page with four members is there in 2.1 s (2.1 before), the hold menu in 541 ms (518), a scroll through all Items the same.

## 2026-12-31: Two accounts on one device

- **Each account's marks, links and parties are apart** on a device two people sign in on. Signing in brings your own and what was marked signed out; what the last person couldn't send waits for them.
- **Signing out** leaves none of your marks, links or parties on screen.
- **Once per device**: one from before this can't say whose things it holds, so all of it goes to the first to sign in.
- **Areas**: `shelf.ts`, `whose.ts` (new); `synced.ts`, `play-store.ts`, `party-store.ts`, `usePlan.ts`, `useParty.ts`, `useVillager.ts`. **Migrations**: none. **Specs**: docs/blocks/my-play.md.

## 2026-12-31: My play: "Use with…" (Build 78a)

- **"Use with…"** in the hold menu puts an entry with another the same Planner picks from (a sword with Anna, from either side): a hold and 2 taps. For someone in the party it's their gear, as before;
  otherwise it's a link, shown on both entries and on the Planner as "Also with". Classes can be held now too.
- **A tick taken away on one device stays away on the others.** It used to come back from any device that still had it.
- **Areas**: `together.ts`, `synced.ts`, `play-store.ts`, `put-together.ts`, `UseWith.tsx` (new); `MyPlay.tsx`, `my-play.ts`, `party-store.ts`, `planner.ts`, `useParty.ts`, `BuildPlan.tsx`, `Classes.tsx`, `Talk.tsx`,
  `entries.ts`, `app-search.ts`, `e2e/helpers.ts`. **Specs**: docs/blocks/my-play.md.
- **Migrations**: `20270118000000_my_play_links.sql` (links, caps on marks and links, three tidy-ups the database's advisor asked for). Matt ran it on 2026-12-31, before the code.
- **Speed**: a tap on "Use with…" to the first names 512 ms slowed 4 times, 347 at full speed; a pick to its tick 175 and 31.
- **Open**: Matt's yes on the words.

## 2026-12-31: The rights form: a check without an account, and restored stays

- **Without an account**, the form at `/concern` has Cloudflare's check above Send. Most people only see its tick. Signed in, nothing changes.
- **If the check can't be looked at**, the form still reaches staff, and they blur the picture themselves.
- **A picture staff put back stays**: a later form or quick concerns don't blur it again. Staff still get each one.
- **The form says what's true**: the picture usually blurs at once, unless staff have looked at it before and put it back.
- **One more thing on the screen**, and why: it's the one form anyone can send without an account. Someone signed in never sees it.
- **Areas**: `/concern`, `/api/concern`, `src/lib/human-check.ts`; shared: `.env.example`, `scripts/local-db.mjs` (test keys), `package.json`. **Migrations**: `20270125000000_rights_form.sql` (Matt ran it 2026-12-31); `20270126000000_rights_form_after.sql`, only once this is live, **not run yet**: nothing in the site needs it. **Specs**: docs/staff.md, "Concerns".
- **Open**: the privacy page needs a line about Cloudflare when it's written.

## 2026-12-31: One name each

- **A name is one villager's.** Nobody else takes it, or one that only looks different. Names people have now stay until they change them.
- **Someone new** from Discord whose name is taken joins with the next free number ("Alex 2"). A name never stops anyone from joining.
- **The team's names** are compared the same way, and beside a staff word too. "Matthew" is fine where the Admin is Matt.
- **Gone**: seeing your Discord name on your own screens when others see your username.
- **Areas**: signing up, the profile's name form; shared: `useVillager.ts`, `e2e/helpers.ts`, `package.json`. **Migrations**: `20270124000000_one_name_each.sql` (Matt ran it 2026-12-31). **Specs**: docs/staff.md, "Names".

## 2026-12-31: Putting an entry back, and undoing a sheet: the database part

- **A game's moderators** can put an entry back to an earlier version, and undo a whole published sheet. Nothing is deleted: putting back adds a version.
- **The buttons** came after it, the same day (above).
- **Areas**: `supabase/`, `package.json`. **Migrations**: `20270123000000_put_back.sql` (Matt ran it 2026-12-31). **Specs**: docs/workshop.md, "Earlier versions".

## 2026-12-31: Taking a game down, and putting it back

- **Any game**: an ArchMod or the Admin can take one down, launched or not, from its row in the Staff room, and put it back there. Each asks why, for the mod log.
- **While it's down** it's off every list, its pages don't open, its chats are closed and search leaves them out. Nothing is deleted, and it comes back as it was.
- **Gone**: the browser's own "are you sure" box on the launch card, and the site filling in a game from `src/data/games.ts` that the database doesn't list.
- **Areas**: Staff room, launch card, mod log; shared: `games-read.ts`, `src/app/actions.ts`, `package.json`. **Migrations**: `20270122000000_take_a_game_down.sql` (Matt ran it 2026-12-31). **Specs**: docs/staff.md, "Taking a game down"; docs/games.md.

## 2026-12-31: Who can see and close a report

- **One rule**: a game's reports are read and closed by the Admin, the ArchMods and the mods chosen for that game. They're also who is told of one.
- **Someone who started a game** sees "A message here was reported" on its Notice Board, with Remove message and Mark as spoiler. Hiding, Drafts and 1-hour bans are as before.
- **A report stays open** until one of those staff closes it, whatever happens to the thing it's about.
- **Gone** for a starter: the number, the reasons, the notes and "It's fine, dismiss".
- **Areas**: Notice Board and its Communities part, the red outline in chats, Staff room, feed and log; shared: `useVillager.ts` (`chosenIn` replaces `appointed`), `e2e/helpers.ts`, `package.json`. **Migrations**: `20270121000000_who_closes_reports.sql` (Matt ran it 2026-12-31). **Specs**: docs/staff.md, "Reports"; docs/chat.md.

## 2026-12-31: The migrations folder holds only what live has, and what sends "Your fix is live"

- **Two files that were never run are moved** out of the migrations folder to `supabase/not-run`, with their checks and a README, so
  `npm test` builds the same database as the live one. The one on this PC left them out already, by name; now it needs no list.
- **"Your fix is live"** and "not added, and why" were sent by a trigger only one of those files had. It has a small migration of its own.
- **The profile page doesn't offer a picture upload** until its database part is written. It said "almost ready" before.
- **Areas**: `supabase/`, `scripts/local-db.mjs`, `package.json`, `src/app/me/Profile.tsx`, `src/lib/avatar.ts`. **Specs**: `docs/inbox.md`,
  `docs/local-database.md`.
- **Migrations**: `20270119000000_draft_news_trigger.sql` (Matt ran it 2026-12-31).
- **Open**: news of mentions, waiting Drafts and titles, and profile pictures, need new migrations if wanted.

## 2026-12-31: Small closes: work folders, copied pictures, one comment

- **Three work folders are ignored by git**: `.claude/sql/`, `supabase/.temp/` and `valley-almanac/`.
- **"Copy as image" fetches only public pictures from our own storage.** The other sites it draws from are the same.
- **A comment** in `src/lib/supabase/server.ts` says what keeps someone signed in.
- **Areas**: `.gitignore`, `src/app/api/picture/route.ts`, `src/lib/picture-proxy.ts`. **Migrations**: none.

## 2026-12-31: The front page's gems: names in the box, and a small row that stays on a phone (Build 79)

- **The name is in the box under the gem** (Matt picked "1D"), two lines at most, and the picture has the whole stone. The old home's gems too.
- **On a phone small gems and the search stay under the header** once the big gems have scrolled away ("2A"), 124 px. It's the same one search: the
  stage sticks by its foot, and the small gems fade in over it. Every game is in the row, the last one opened in yellow.
- **Taken away**: the name and its shading on the stone; the kind of game in the box; the entries on the game that says Continue; "Start a game" and
  "Any game"; the header's search icon on phones.
- **Areas**: `src/components/home/` (`GameGem`, `HomeTiles`, `HomeFind`, `HomeBar`, new `FindPin`), `forum/useKeyboard.ts` (a `'fit'` mode), `globals.css`, `e2e/home-new.spec.ts`. **Migrations**: none.
  **Specs**: docs/home.md.
- **Open**: layout shift and dropped frames on a slowed phone are still to be measured; not tried on a real iPhone.

## 2026-12-31: With a keyboard, and with less motion

- **"Skip to content"** is the first thing Tab reaches on every page, seen only then.
- **Every sheet holds the keyboard**: focus moves in, Tab goes round inside, Escape closes the one on top, focus goes back to what opened it. Done once, in `Overlay`; also on the
  Workshop's editor and its chat on a phone, a map full screen and the phone's share menu.
- **Less motion**: the scrolls in code that glided for everyone go straight there for whoever asked their device for less.
- **Gone**: 16 sheets' own Escape listeners.
- **Areas**: `SkipLink.tsx`, `FocusHold.tsx`, `src/lib/focus.ts` (new), `Overlay.tsx`, `motion.ts`, `layout.tsx`, `globals.css`, `Tip.tsx`, every sheet that had its own Escape, every scroll in code. **Migrations**: none.
  **Specs**: docs/app-design.md, "With a keyboard".
- **Open**: contrast and tap sizes (they wait for the audit's browser walk); a try with a real screen reader.

## 2026-12-31: The Workshop says what kind each Block is (backlog 43)

- **Beside every Block's name** in "In the app", and under the title in Set up, Map, Paste rows and Wiki links: its kind, with its symbol ("Checklist").
- **Gone**: the Block's own symbol in front of its name there.
- **Areas**: `Workshop.tsx`, `EditorShell.tsx` (shared by every editor), `BlockKind.tsx`, `block-types.ts`. **Migrations**: none. **Specs**: docs/workshop.md, "A Block's kind".
- **Tests**: `e2e/block-kind.spec.ts`, `block-types.test.ts`.

## 2026-12-31: A field a builder just added is there when you tap Fix (backlog 38)

- **Fix on a card** opens a box for every Picture field, also when the entry has no picture yet. Adding one takes 4 taps.
- **"More fields" names what it holds** ("More fields · Where, Notes"), in place of the bare words.
- **Areas**: `EntryForm.tsx`, `completeness.ts`; tests: `completeness.test.ts`, `setup-defaults.spec.ts`, `test-gallery.mjs` (one more made-up entry). **Migrations**: none. **Specs**: docs/blocks/ghosts.md.
- **Open**: a Checklist entry's own small picture can't be added in the form.

## 2026-12-31: Set up: tap the preview to find a field (backlog 23)

- **In a Block's Set up**, a tap on any part of the sample card brings that field's row into view and rings it for a moment. One tap, no new control; nothing opens or changes.
- **In a map's editor**, a tapped pin brings its place's row into view, and clears a search that leaves it out.
- **Gone**: in Set up's preview, the sample's numbers and pictures no longer open anything.
- **Areas**: `FieldSpot.tsx`, `find-field.ts` (new), `FieldSetup.tsx`, `MapSetup.tsx`; shared: `Ghost.tsx`, `CharacterCard.tsx`, `ListFields.tsx`, `Items.tsx`, `Walkthrough.tsx`, `find-entry.ts`,
  `land.ts`, `globals.css`. **Migrations**: none. **Specs**: docs/workshop.md.

## 2026-12-31: Adding a removed video back (Build 82b)

- **Put it back**: a video you deleted can be added again, with its likes, and so can one another player took back. "That video is already on this entry" no longer says so when it isn't.
- **Said before the tap**, above the pasted video, in place of "Is this the one?": yours, another player's, or a moderator's takedown, never by name.
- **A takedown holds** for everyone but that game's moderators. **"Ask the staff"** opens the entry's own chat with a note to them already written; you send it.
- **Areas**: `Videos.tsx`, `useVideos.ts`, `Talk.tsx`, `unsent-chat.ts`, `open-talk.ts` (new), `mod-log.ts`, `package.json`, `e2e/videos.spec.ts`, `supabase/tests/video-back-check.mjs` (new).
  **Migrations**: `20270120000000_video_back.sql`, run by Matt 2026-12-31. **Specs**: docs/blocks/videos.md.
- **Open**: a video put back starts where the box says (0:00 when empty), not where it started before.

## 2026-12-31: One video shown large, and a start time you can type (Build 82a)

- **One video** on a card or an entry gets the large card, as several do. On a phone about 379 px tall (168 before, both measured on the drawing). No row of thumbnails under one.
- **Start at** is there as "Add a video" opens, on the normal keyboard, and says back what it understood ("Starts at 4 minutes 32"). What you typed stays when the link comes.
- **Gone**: the small row on cards, with its own Like, "⋯" and play button (it's only in Copy as image now), and the number keys without a colon.
- **The thumbnail stays as it is**: YouTube has no public picture for a given second.
- **Areas**: `Videos.tsx`, `videos.ts`, `videos.test.ts`, `e2e/videos.spec.ts`, `scripts/perf-videos.mjs` (`PERF_VIDEOS=1`: a lone video, and the part's height). **Migrations**: none. **Specs**: docs/blocks/videos.md.

## 2026-12-31: The places as cards under the map (Build 80a)

- **A map's places are cards in one row under it**, by region, so the map stays in view while you look through them.
- **A card lights its pin**: a swipe or a first tap on a phone, hover on a computer. The lit card opens the place. A pin still opens it in one tap, and its card is in view after.
- **The Page's search** brings the map to the top, slides the row to the place and lights it.
- **Gone**: the Map · List switch, the List view of a map and its region chips. "Add my own pin" and "My pins" are under the row.
- **Areas**: `PlaceCards.tsx`, `place-row.ts`, `scripts/perf-map-cards.mjs` (new), `PictureMap.tsx`, `MapBlock.tsx`; shared: `Blocks.tsx`, `find-entry.ts`, `MapCanvas.tsx` (on a low computer screen the map is lower, so a whole card shows under it). **Migrations**: none.
  **Specs**: docs/blocks/world.md, docs/app-design.md.
- **Speed** (`scripts/perf-map-cards.mjs`, 2026-12-31): moving the map is as smooth as before (16.7 ms a frame, worst 17); a swipe along the cards 16.7 ms, worst 83 in four runs; a tapped card's pin is lit in 41 to 51 ms.
- **Open**: a try on a real iPhone. 80b (more than one map, a map in Add Block) is its own build.

## 2026-12-31: Small fixes, batch 4: menus on top, back to the top, samples in view

- **The bell's and your picture's menus** open over everything on the page. They were drawn inside the header, on a layer the Workshop's toolbar and an update's bar shared.
- **Back to the top**: on a long page, the page's own name in the path (which led nowhere) goes to the top, with an arrow once you're far down. On a phone, the tab you're on does the same.
- **The letter marker** on a long list goes within 2 seconds and never catches a tap.
- **Set up**: the field you tap, or the kind you pick for a new one, shows on a sample card at the top of the preview, on every screen and for Checklists and Timelines too.
- **A picture you upload** shows whole, as the app does. The hexagon, for share pictures and map pins, is under a fold in "Adjust framing".
- **Visitor view** leaves out the updates you keep in your own app, your checks and your votes.
- **A second map**: why it can't be added is written down (docs/blocks/world.md). It needs SQL, so it isn't built.
- **Gone**: the switch back to the old home in the avatar menu and its cookie, the framing view after every upload, its two small previews.
- **Areas**: `Inbox.tsx`, `AccountButton.tsx`, `ModPowers.tsx`, `PageLine.tsx`, `AppNav.tsx`, `HomeStick.tsx`, `HomeBar.tsx`, `LongList.tsx`, `Ghost.tsx`, `shows.ts`, `PostVotes.tsx`, `usePostVotes.ts`, `useVillager.ts`,
  `EditorShell.tsx`, `FieldSetup.tsx`, `Framer.tsx`, `PictureInput.tsx`, `Workshop.tsx`, `globals.css`, `home-switch.ts`, `forum-votes.ts`, `page-top.ts` (new), `home-choice.ts` (gone). **Migrations**: none.
  **Specs**: docs/workshop.md, docs/forums.md, docs/home.md, docs/home-button.md, docs/blocks/ghosts.md, docs/blocks/characters.md, docs/blocks/world.md.
- **Open**: the old home's own files, still opened by tests at `/?home=old`.

## 2026-12-31: A forum opens in fewer trips, slice 1 (Build 77)

- **Measured** (docs/forums.md, "Fewer trips"): a game's forum 56 → 28 questions in 5 rounds, not 8; the forum home 28 → 22 in 4, not 5, so not under 20 as hoped. The last answer is in 0.6 s sooner in a forum.
- **Asked once**: who you are (each win asked, and saved, by itself), the Workshop's chats on a new device's first page, Yours on the forum home, unread reports and news.
- **Asked together**: cards, people and messages named in a game's forum; what's to vote on. Yours comes in three steps, not five.
- **Not asked at all**: what the page has already (Pages, Blocks, entries, its newest updates and their builders); when the forum was last spoken in, on the forum itself.
- **Later**: "Busy elsewhere" is read as you near it, as one list with one live line (two before).
- **Older than before, by a little** (each in the spec): a card in a game's forum can be up to a minute old; a chat you don't follow can show new words in Yours up to 5 minutes late while you watch
  (1 before); a win cheered on another device in the last minute can cheer here too.
- **Areas**: `linked.ts`, `usePosts.ts`, `GameForum.tsx`, `BusyElsewhere.tsx`, `news.ts`, `useYourGames.ts`, `badge.ts`, `your-chats.ts`, `work.ts`, `useInbox.ts`, `wins.ts`, `useVillager.ts`, `useWorkshop.ts`,
  `Workshop.tsx`, `early-chat.ts`; new: `asked-user.ts`, `gather.ts`, `page-offer.ts`, `inbox/unread.ts`, `scripts/perf-forum-trips.mjs`. **Migrations**: none. **Specs**: docs/forums.md, docs/database-use.md.
- **Checks**: `npm test`, and the full suite (1,206 passed, 156 skipped, none failed).
- **Open**: three rounds, not reached in either; a card's wait after a server refresh has no test of its own. Slice 2 (SQL): one function for a list's posts with their votes, and `my_chats` with words and titles.

## 2026-12-31: Small fixes, batch 3: Visitor view, the choices list, a long grid's pictures

- **Visitor view** on the front page: the line saying what Village is shows, from the first moment, and the feed leaves out the made-up villagers' posts,
  replies and counts, as a private window does. On a game's home that hasn't launched, a moderator seeing the site as a villager no longer gets the launch buttons.
- **The choices list** in Set up keeps lint's rules, with no change to how it works. `npm run lint` has no errors.
- **A long grid** starts only the first screen's pictures. On 394 made-up entries, before and now: a phone 71 and 22, a computer 111 and 39, a big one 133
  and 47. The browser's own waiting starts everything within about 1,250 px of the screen; now that begins at the first scroll. Nothing moves. On paper none are held back.
  Time till the first screen's pictures are all in (built copy, Pixel 7, CPU slowed 4x, a 1.6 Mbit line, HTTP/2 like the live site; before is the rule switched off):
  7.6 s to 6.6 with the lab's tiny pictures (4 KB), 9.4 to 7.5 at 10 KB, 15.7 to 10.2 at 25 KB. With no slowed line it gains nothing (1.13 s and 1.19). Measure this
  over HTTP/2: six pictures at a time, as HTTP/1.1 sends them, hides nearly all of it.
- **Areas**: `WhatLine.tsx`, `HomeEarly.tsx`, `HomeFeed.tsx`, `useFeedPosts.ts`, `usePosts.ts`, `viewAs.ts`, `LaunchCard.tsx`, `ChoiceList.tsx`, `LongList.tsx`,
  `capture.ts`, `globals.css`. **Migrations**: none. **Specs**: docs/home.md, docs/blocks/characters.md.
- **Checks**: `npm test`, and the full suite (1,196 passed, 156 skipped, none failed).
- **Open**: in Visitor view a card still shows the updates you chose to "Show in my app", and a poll-like bar you see
  because you voted. Lists that aren't the long grid still use the browser's own waiting.

## 2026-12-31: Our own copy of the live site, with a restore that's been tried (Build 76)

- **`npm run backup:live`** copies the whole live database and every picture into a dated folder on this PC, outside the repo, and keeps the last 8. It only reads.
- **`npm run backup:try`** restores a copy into a throwaway database with no network, compares every count, checks every picture, says PASS or FAIL and removes the throwaway.
- **Run for real**: 117 tables, 23,845 rows and 546 pictures, all equal; 17.1 MB; 157 s to take, 18 s to try.
- **Areas**: `scripts/backup.mjs`, `scripts/backup-try.mjs`, `scripts/backup/parts.mjs`, `src/lib/backup.test.ts`, `package.json`. **Migrations**: none. **Specs**: docs/backups.md.
- **Open**: whether it runs weekly by itself, and a second place for the copy (it's on one PC).

## 2026-12-31: What a pasted link and a search engine read (Build 74)

- **Words without scripts**: a Page's entries are real links (Fortune's Weave's Items: 374 of 374, none before), and an entry's page has its words. A tap and a hold work as before.
- **A pasted link** has its own title, line and picture on every public page, from one helper. A chat's link shows that chat.
- **Search**: one address per thing, `robots.txt`, a sitemap without entries, "noindex" on every page of a game not launched, spoiler names out of titles.
- **Measured** (phone, CPU slowed 4 times): the first item is on screen at 931 ms (1728 before), a class at 788 (1181). Units and World are as before. Jumps between Pages are within 4%.
- **Gone**: each page's own way of making its tags (22 pages).
- **Areas**: every page's tags; `page-meta.ts`, `page-cards.ts`, `chat-links.ts`, `chat-preview.ts`, `chat-names.ts`, `chat-words.ts`, `chat-meta.tsx`, `EntryAnchor.tsx`, `EntryWords.tsx`, `useAddress.ts`, `/og/page-card`,
  `robots.ts`, `sitemap.ts` (new); every list of entries, `PageView.tsx`, `ScrollRow.tsx`, `links.ts`, `share-card.ts`, `og-share.tsx`, `next.config.ts`, `scripts/test-*.mjs`. **Migrations**: none.
  **Specs**: docs/games.md, docs/forums.md, docs/database-use.md, docs/blocks/README.md.
- **Entry pages aren't saved any more**: 20 opened write nothing (160 files before). A crawl of Fortune's Weave would have used a third of the month's allowance. An item's page is 418 KB (382), its card shows at the same moment.
- **A spoiler entry's share picture** says "Spoiler: Units", as its title does. A picture an app already kept stays until its entry changes.

## 2026-12-30: My play, slice 1: hold an entry to mark it (Build 73)

- **Hold an entry** on its row, tile, picture or card: "I have it" and, for a unit, "In my party". Right-click on a computer, the menu key on a keyboard. On a card its own
  rows (Discussion, Fix, Share, Report) are under them in the one menu. The same saved ticks and parties as before.
- **The cut gem** marks what can be held, in every skin, and on the Planner. Marked, it catches more light and wears a small mark.
- **Gone**: "Mark as got", "Mark as recruited", "In your party" and "Planned for". One quiet line on the card instead, with Undo for a moment.
- **Measured**: from a list a hold and 1 tap (3 taps before). The icon gives in 64 to 80 ms with the CPU slowed 4 times; the menu is there at 475 ms at full speed, 540 to 640 slowed (450 wanted).
- **Areas**: `MyPlay.tsx`, `party-store.ts`, `my-play.ts`, `gem-cut.ts` (new), `PartyMark.tsx` (gone), `useHold.ts`, `Talk.tsx`, `Piece.tsx`, `EntryPiece.tsx`, `Icon.tsx`, `AppNav.tsx`, `PageView.tsx`, `Peek.tsx`,
  every list and card of entries, `Planner.tsx`, `Runs.tsx`, `usePlan.ts`, `useParty.ts`, `globals.css`, `fantasy.css`. **Migrations**: none. **Specs**: docs/blocks/my-play.md.
- **The shine** on square pictures is the quiet one of three (Matt). **Every floating menu** (`Popover.tsx`): opened by touch or a mouse, its first row no longer wears the keyboard's ring.
- **Open**: a try on a real iPhone.

## 2026-12-30: Small fixes, batch 2: gem pictures, the search's box, the third gem, Ocarina's board

- **The pictures in the front page's gems** can be made out: one at a time, 54 px wide on a phone (33 before, two at once behind the name), sharp for about 4 seconds,
  with less of the gem's color over them. The name sits in the stone's lower half. The stones are the size they were.
- **Where the search looks** is part of its one box: a short line, plain words, a quiet arrow, in all three skins.
- **"Your game next?"** is always the third gem.
- **A Checklist board on a phone** starts its first area at 263 px (579 before), 277 with five counters: slim counters, Next up and the filters in one row
  that swipes, the total and "Sign in" under the list. Computers as before.
- **The old icon**: every icon file, here and on the live site, is the new logo; what still shows the old one is a copy saved on the device. Nothing changed.
- **Areas**: `GameGem.tsx`, `HomeTiles.tsx`, `HomeEarly.tsx`, `PageSearch.tsx`, `CollectBoard.tsx`, `Blocks.tsx`, `globals.css`. **Migrations**: none. **Specs**: docs/home.md,
  docs/app-design.md, docs/blocks/checklist.md. **Left open**: new addresses for the app icons, so installed apps pick the new one up.

## 2026-12-30: Credit to each game's developers (Build 75)

- **A game can say who made it**: one optional line, set when a game is started or in Game settings. It's the last line of the game's home and its
  Builders page, with "Village is a fan-made companion, not affiliated with them." A game without it gets the plain fan-made line.
- **The front page's foot** reads the makers from the games; the two company names written into it by hand are gone.
- **Filled in** for the three games from their makers' own pages. Ocarina of Time's names a publisher only, so its line does too.
- **Migration**: `20270117000000_made_by.sql`, run by Matt 2026-12-30, before the push. Areas: starting a game, Game settings, the game
  app's home and Builders page, the front page. Open: filling it in by itself (docs/games.md, "Who made it").

## 2026-12-30: Header: the logo and the word as one lockup on computers

- **From 1024 px** the bar comes down behind the bigger logo, so "village" is level with the house and every letter is on the dark; it crossed onto the
  light strip before. A slanted end, then the path, which starts 136 px further right and folds a little sooner. The header is as tall as it was.
- **Each skin in its own material**: ink; Pixel's plank cut in steps with its dark edge; Fantasy's night with its gold rule down the slant.
- **The front page** has no path, so the shape can't be seen on the dark stage; it hangs from the bar once the page scrolls. From 1024 to 1279 px the stage's line
  starts 16 px lower, clear of the logo. **Phones and tablets**: unchanged.
- **Areas**: `globals.css`, `fantasy.css`, `Logo.tsx`. **Migrations**: none. **Specs**: CLAUDE.md ("Brand rules"), docs/forums.md ("On every page").
## 2026-12-30: Long lists: a picture grid, a letter rail, pictures shown whole (Build 72)

- **An entry's picture is never cut to the hexagon** in lists and on cards, in any Block, the chats, the Workshop, Planners and Tier lists: whole, on a pale tile of its Page's
  color. Without a picture it's the solid piece, as before. Map pins, share pictures, games' covers and the logo keep the hexagon. The brand rule changed (CLAUDE.md, "The piece").
- **A Characters Block past 60 entries opens as a grid**, four pictures across on a phone, with a Grid and List switch where Profiles and List were. Letters down
  the side: tap or slide, with a marker that says how many. A Block of 60 or fewer is as it was.
- **Measured** (390 by 844, 394 made-up entries): 20 whole entries on the first screen (8 before) and 14 screens to the end (38 before). Scrolling
  with the CPU slowed 4 times: 27 dropped frames of 225 and 34 ms at worst in the grid, 150 of 728 and 50 ms in the List.
- **Areas**: `EntryPiece.tsx` and `LongList.tsx` (new), `Characters.tsx`, `EntryIcon.tsx`, `Items.tsx` (its small square), every caller that drew an entry's picture in a `Piece`, `cast.ts`,
  `block-views.ts`, `framing.ts`, `letters.ts` (new), `globals.css`, `/lab/long-list`. **Migrations**: none. **Specs**: docs/blocks/characters.md, docs/app-design.md.

## 2026-12-30: Front page top: one stage, reflections, search under the gems

- **One dark stage** under the header, in its ink: what Village is, the games, then the search. Three separate pieces before. The first visit's
  strip moved under it, so the games stay put when it folds.
- **Reflections** under the gems in place of the shadow, which a dark floor hides: the stone's lower third in SVG, still, sinking as the stone lifts.
- **The search is the way out**: "Don't see your game? Find it or ask for it". Same search, same results. One setting (`first`) puts it back on top.
- **The feed starts no lower**: 397 px at 390 by 844 (398 before), 437 at 1280 by 800 (440). Layout shift is the same, and lower on a first visit.
- **Also**: Forum's green bubble has a darker edge on white (3.7 to 1; the fill alone is 2.3).
- **The header's logo is bigger on computers** again (Matt), 92 by 74 px from 1024 px wide, was 75 by 61; phones as they were. It hangs over most of
  the path's strip, which starts further right for it. The word is 28 px (was 25) and stands on the bar's edge; the header is as tall as before.
- **Areas**: `Logo` styles, `HomeFind.tsx` (new), `home/new/page.tsx`, `GameGem.tsx`, `HomeTiles.tsx`, `WhatLine.tsx`, `GameBrowser.tsx`, `globals.css`, `/lab/home-games`.
  **Migrations**: none. **Spec**: docs/home.md. **Left open**: what belongs in the strip under each gem.

## 2026-12-30: Small fixes: Forum stands out on phone and computer, the header bubble and logo

- **Forum on a phone** is the header's green chat bubble, filled in, in every skin; in a gem only when you're on it. It replaces the always-filled
  olive gem, which read as the tab you're on. Its number and live dot stay.
- **Forum on a computer** is the sidebar's first tile, as big as a Page's, with the same bubble, number and dot. It replaces the small link beside Workshop.
- **The header's bubble** sits just right of the "e", inside the bar; it floated above the word.
- **The logo**: measured, not changed. The file is drawn sharp at every density and nothing cuts it off, in all three skins. What changed on
  2026-12-30 is its size: 92 by 74 px became 75 by 61 on computers when the bar got slim.
- **Areas**: `AppNav.tsx`, `nav-tabs.ts`, `globals.css`, `fantasy.css`. **Migrations**: none. **Specs**: docs/home-button.md, docs/forums.md.

## 2026-12-30: Pictures for Pokopia's Pokémon (Build 68)

- **On the live site** since 2026-12-30, with Matt's OK: 390 added, 0 skipped, 4 unmatched, 0 failed. Checked after: only the picture, its framing and Source changed.
- **The list** (`docs/drafts/pokopia-pictures.tsv`, read from the live site): 394 entries, none with a picture then. 390 got their Pokémon HOME render from the
  PokeAPI sprites repo, the 12 forms with entries of their own among them. 4 have none there and are left out: Professor Tangrowth, Peakychu, Mosslax
  and Stereo Rotom are Pokopia's own, and the ordinary Pokémon would be the wrong picture.
- **How** (`scripts/pokopia-pictures.mjs`): as an upload on the site (512 pixels, WebP, `guide-pictures`), whole and centered in the piece, 10 at a time. An
  entry with a picture is skipped. The credit joins the entry's Source. Each is a new version of the entry, and `undo` takes them all back
  (it reads `docs/drafts/pokopia-pictures-added.jsonl`, what was added).
- **Tried** on three entries in the database on this PC, and taken out again. **No SQL.** No app code changed.

## 2026-12-30: Deploys stop rebuilding every entry page

- **Why**: Vercel counts every saved page. Each deploy made one for every entry and Block of every game, about 25,000 a day once Pokopia was in: 154,000 of the free 200,000, counted over a rolling 30 days.
- **Changed**: `[page]/[item]/page.tsx` makes one link per game ahead of time; every other entry link is made on its first visit and kept. Nothing a player sees changes, except a first open that is a moment slower after a deploy.
- **Areas**: entry links (share links, "#" cards that go to a page). **Migrations**: none. **Proof**: the build and the quick set pass (12 of 12); a local build now makes 204 pages in all.
- **Left open**: the short-lived caches (about 15 reads kept for minutes) and deployment storage, for the reliability audit (A10). Until the count falls: few pushes, no preview branches.

## 2026-12-30: Audit A0 ran: the intent file

- **`docs/village-intent.md`** is written: what Village is for, how it should feel, the tests for any Block or page, the standing rules, the 8 bars, where things live, and 18 places where the plan, the docs and the code disagree (listed, not settled). No launch-blocking findings: A0 judges nothing.
- **Areas**: docs only. **Migrations**: none. **Left open**: the conflicts list, and the freeze line in `docs/launch-plan.md`, which waits for Matt.

## 2026-12-30: A manager chat replaces the hub

- **How we work** changed (CLAUDE.md): workers report to the manager, Matt approves merges in the manager chat, the manager merges. New: "Take away before adding", quiet hours, the build log rule. `audit/` is ignored by git.
- **New files**: `docs/manager.md`, `docs/launch-plan.md` (8 bars, soft timeline, audits), `docs/backlog.md`, `docs/marketing.md`. `docs/hub.md` is retired, kept for its migration checklist.
- **Areas**: docs, CLAUDE.md, .gitignore. **Migrations**: none. **Commit**: 87022f7.
## 2026-12-30: The top of a game page gets out of the way (Build 71)

- **Phones only; a computer looks the same.** On a Page with several Blocks the pinned row is the Blocks' names as headings, with a line under
  the one in view, and that Block's "…" and "+" at its end. The first Block's own header row is gone; a later Block keeps just its name.
- **Items**: the kind in view is named by its chip alone; its header is one slim line of controls, or none where there are no
  columns (Sort & filter is then at the end of the chips' row). **Classes**: view, order and kinds are one row.
- **The first entry** starts at 210 px on Items (320 before), 233 on Units and World (275), 276 on Classes (361). Table: the spec.
- **Moved on a phone**: the route is beside the search on every Page (no longer pinned), so both Blocks' names fit. While one is picked and
  that has scrolled away, "Theodora ×" stands in the pinned row, and clears it in one tap; every remembered filter does the same. The builders' faces are
  gone from the top there; "Built by" is at the Block's foot.
- **Fixed on the way**: opening a sheet, or a Page too short to scroll, no longer marks the last Block as the one in view; a jump to a kind of item stays put while the Block
  above is still settling (it could land 41 px short on a computer); an item found by search lands clear of the pinned rows.
- **No SQL.** **Spec**: `docs/app-design.md` ("Nothing said twice"), `docs/blocks/items.md`. **Tests**: `e2e/page-search.spec.ts`, `ways-in.spec.ts`, `kept-filters.spec.ts`.
  **Shared files**: `globals.css`, `Kept.tsx`, `kept.ts`, `useOffsets.ts`, `usePhone.ts` (new), `BlockHead.tsx`, `Classes.tsx`, `e2e/helpers.ts`, `CLAUDE.md`.
- **Left open**: a Checklist shown as a board still starts its first area at about 585 px. **To check on a real phone**: holding a Block's name in the row.

## 2026-12-30: Review fixes: words, labels, layout repairs, split outline rule (Build 63b)

- **Front page**, signed out: "Companion guides for your games, written and checked by players", above the search.
- **Words**: "Founding Builder #1" spelled out on Builders pages, at a Block's foot and on Drafts (computers); "suggest fixes" at sign-in; a
  Planner with nothing to pick from says so. Market Day's chip and lines are hidden in the Workshop (`SHOW_MARKET_DAY`).
- **Labels**: "Flame Lord: All" on phones too, and "Spoilers" beside the eye. The first entry didn't move (275, 275 and 270 px).
- **Last chances**: the ones that depend on the route are one line with the picker in it.
- **Sign-in**: "New here? Join with Discord" first, "Already a villager? Email me a link" under it, on a card clear of the edges from 320 px.
- **Workshop**: Add Block is in the Page's Builder tools. On phones one "Waiting on you · 3" chip, with the hammer's number, by kind.
- **Layout**: a Foe's place is under its name on phones; an opened item keeps its description's lines.
- **Brand rule**: the split outline means one thing, "not there yet, tap to fill". Words only.
- **No SQL.** **Spec**: `docs/workshop.md`, `docs/app-design.md` ("Labels on the route and the spoilers"), `docs/blocks/checklist.md`. **Tests**:
  `e2e/review-fixes.spec.ts`. **Shared files**: `Chat.tsx` (one filter), `BuilderName.tsx`, `HowItWorks.tsx`, `PageLinks.tsx`, `useVillager.ts`, `e2e/helpers.ts`, `CLAUDE.md`.

## 2026-12-30: Posts: media anywhere, # cards open in place (Build 65)

- **A "#" card opens the full card right there**, as a sheet over the chat: the app's own card, pencil included. Back, the X, Escape or a swipe
  down closes it, and the chat is where it was. The arrow at the small card's right end goes to the entry's page. "#Name" in the words does
  the same, so it works in a forum's live windows and the Workshop's chat too.
- **Pictures and videos go anywhere in a post.** A picture lands under the line the cursor is on, as a small row in the box; drag it (press and
  hold first on a phone), or use the arrow keys on its handle; × takes it out. A YouTube link pasted on a line of its own becomes a video that
  plays in the post, one player at a time.
- **In the post** a picture is whole, as wide as the words at most, and opens over the screen with pinch zoom. Concerns blur it and the
  spoiler switch covers it, as before.
- **Old posts look exactly as they did** (the same pixels, Clean and Pixel, 390 px and a computer), and a quick picture under some words is
  still sent the old way.
- **How**: where a picture or video sits is a small code in the message's words (`<pic:1>`, `<yt:…>`), so the database didn't change.
- **Speed** (Pixel 7, 4x slower): ten placed pictures open 1 to 2% slower than ten attached ones (1.16 s against 1.14 s from a link), and six of
  the ten load at first instead of all ten.
- **Not done**: adding or taking off a picture on a sent post (needs a database change), and a typed, not pasted, YouTube link.
- **No SQL.** **Spec**: `docs/forums.md`, "# cards open in place" and "Media anywhere in a post". **Tests**: `e2e/posts.spec.ts` (also on WebKit
  as iPhone Chrome), `post-media.test.ts`, `pull-down.test.ts`; speed: `e2e/posts-speed.spec.ts`. **Shared files touched**: `EntryPanel.tsx` and
  `Peek.tsx` (the card, a `pull` option), `Pictures.tsx` and `Videos.tsx` (two parts exported), `refs.ts`, `globals.css`, `e2e/helpers.ts`.
  **To check on a real phone**: the swipe down, press-and-hold to move, and pinching a placed picture.

## 2026-12-30: Page search, Block chips that stay in reach, a lighter top of every Page (Build 63)

- **One search per Page**, with where it looks beside it: This page (the start), one Block, or Whole game (the start on the game's home, which uses
  the same box). Finds are grouped by Block with a count; each shows its picture, name and the field that matched. A tap scrolls to the entry and
  rings it; in Whole game it opens where it lives. Nothing on the Page: "Search the whole game". It looks past the route and every filter, and says
  which route a find is on. The Blocks' own search boxes, and the code behind them, are gone.
- **Block chips** stick under the header on a Page with several Blocks; the Block being read is filled, and a tap jumps there. One Block: no chips.
- **Block header**: on a phone Download, Share and Chat are behind "…" (with the chat's number); builders are up to three faces that open the full
  credits, and the "Built by" line is at the Block's foot. The name is never cut. A Page's only Block doesn't repeat the Page's name.
- **On a phone** the first entry starts at 275 px on Units (452 before), 275 on World (470) and 270 on Last chances (408), of 844. To get there the
  title row gave way on phones, a Block's view switch and order start its chips' row, and the questions bar is under the Blocks until Build 67.
- **Speed** (phone, 4x slower, from the pause): this Page 0.06 s, the whole game 0.07 to 0.11 s.
- **No SQL.** **Spec**: `docs/app-design.md`, "Slice 2". **Tests**: `e2e/page-search.spec.ts`, `page-search.test.ts`; `cast`, `tags`, `kept-filters`,
  `items` and `my-map` now search from the Page. **Shared files**: `globals.css`, `search.ts`, `app-search.ts`, `credits-data.ts`, `e2e/helpers.ts`, `CLAUDE.md`.

## 2026-12-30: Forum home, follow-ups

- **The game's name always shows** in a chat's path on a phone, whole, and goes to its forum. The title is what's cut.
- **No Agree or Disagree on a question**: a post whose title ends in a question mark, every starter thread among them.
- **On the forum home** titles take two lines, and with nothing busy "Busy now" is "Start a chat".
- **"village"** had a gray line under its slice wherever a page pixel isn't a whole number of screen pixels (Windows at 125% or 150%, a zoomed page, many
  Android phones). Gone; the slice is as it was (`--word-*` in globals.css).
- **No SQL.** **Spec**: `docs/forums.md`. **Tests**: `e2e/header.spec.ts`, `forums-home`, `answers`.

## 2026-12-30: A slim bar, and the path under it

- **Two slim rows, always on screen**: the ink bar (48 px, 52 on computers) with the logo, its word on phones too, the bubble, hammer, bell and you; under it
  the path on a light strip (32 px, 30). 80 to 82 px in all. An open chat's Search and Follow moved onto the strip, so a chat lost its own line.
- **The Home button's menu** has the Look, Switch game and Left / Right now. The route, "Talk about" and "Share" left it. The game's name is a plain link home.
- **No SQL.** **Spec**: `docs/forums.md`, "On every page"; `docs/home-button.md`, "Quick actions". **Tests**: `e2e/header.spec.ts`, `e2e/home-button.spec.ts`.

## 2026-12-30: Sheets you can see the point of

- **Shown, not described**: with no sheet yet, Your sheets shows an example made of the game's own entries, and its button says what it's for
  ("Compare Units", "Pokémon that go together"). It was "Plan it like a spreadsheet, without the typing" and "A sheet of what?" with every Block.
- **Compare** on Your party opens the party as a sheet in one tap, filled in.
- **A game of figures opens on its figures**: Units shows its faction and nine stats (it showed Group and an empty "Likes and gifts"). A column
  none of the rows has anything in isn't shown; the highest in each stat is tinted; on a phone the stats are one aligned strip per card.
- **Group by** lists only columns of words. Story and How to aren't offered for a sheet.
- **Compare these** in a Block's Download menu opens what's listed (after filters and search) as a sheet. Each list has its own example to tap through.
- **A number column of your own**, tapped up and down, with totals under the sheet. **See what none of these has** lists what the rows leave out.
- **Shared by players** in the Block, and **Make a copy** on a shared sheet's page.
- **SQL**: `20270116000000_sheet_numbers.sql` (save_sheet keeps a number column; shared_sheets lists a game's shared sheets). Run by Matt 2026-12-30.
  **Spec**: `docs/blocks/planner.md`, "Sheets". **Tests**: `player-sheets.test.ts`, `sheets-check.mjs`, `e2e/sheets.spec.ts`.

## 2026-12-29: The forum home, the front door to Village chat (Build 62)

- **One page for every chat**: `/forums`, or `/g/<game>/forums` from a game, with that game's forum first. Yours (a tag first, then what's new), Busy now in
  every forum, then every forum with when it was last spoken in. Nothing busy: pinned threads to start with. It replaces the bubble's sheet (Build 36).
- **Ways in**: the chat bubble and a game's Forum button.
- **Up and across**: every forum's and chat's path starts at "Forums", and a forum's name opens the others (your games', Village talk, the site's).
  The Look is under the game's name in the app only.
- **Back** from a chat is the same spot, chip and order.
- **Speed** (phone, 4x slower): 0.35 s from a tap, 0.27 s from a link; Busy now 0.55 s and 1.02 s.
- **No SQL.** **Spec**: `docs/forums.md`, "The forum home" and "On every page". **Tests**: `e2e/forums-home.spec.ts`.

## 2026-12-29: One header row (Build 61)

- **One sticky row** on every page: logo, ‹ ›, Village › game › page, the Workshop's hammer, bell, you. 64 px (Pixel 68); it was 100 to 112 in two rows.
  A long path folds into "…". The "‹ Back to …" pill is gone: the arrow lands on the same exact spot.
- **The game's name** opens your games, a search for games, and the Look (its own chevron is gone).
- **The hammer** counts what waits for you in that game: updates to vote on, news on yours, and for staff the game's queue. Nothing at zero.
- **The Forum button** is always its filled gem. On a phone it has your unread chats' number, in place of the header's bubble, and a dot while the forum
  was active in the last 10 minutes.
- **No SQL.** **Spec**: `docs/forums.md`, "On every page"; `docs/workshop.md`, "The hammer". **Tests**: `e2e/header.spec.ts`.

## 2026-12-29: Videos: a Like, and videos added in passing go last on Guides (Build 60)

- **Like** in place of "This helped" and "Didn't help", with its count, on every video. It shows at once; signed out, it asks to sign in and then lands. Earlier "This helped"
  votes are likes now. Each one raises a video at the next daily refresh.
- **On a Guide**, a video from someone who didn't build it comes after the guide's own and the related ones, until a builder takes it in with "Use it".
- **SQL**: `20270115000000_video_likes.sql` (run by Matt 2026-12-29). **Spec**: `docs/blocks/videos.md`, "Likes" and "On a guide".

## 2026-12-29: Deleting a Block, and Sheets apart from the Planner

- **Delete** in a Block's Builder tools: anyone signed in suggests it with a reason, a moderator approves it, and can bring it back. Nothing in it is lost.
- **Sheets are only ever their own Block** now, no longer attached under a party. Fortune's Weave has one below Your party; sheets already made stay.
- **SQL**: `20270114000000_delete_blocks.sql`. **Specs**: `docs/workshop.md`, "Deleting a Block"; `docs/blocks/planner.md`, "Sheets".

## 2026-12-29: Sheets, a Block any builder can add

- **"Sheets" in Add Block**, for any game with something to pick from; no Characters Block needed. The preview is a filled-in example. Where a
  Planner has sheets already, the list says where they are.
- **SQL**: `20270113000000_sheets_block.sql` (publishing one a builder suggested). **Spec**: `docs/blocks/planner.md`, "Sheets".

## 2026-12-29: A link to a whole guide opens the guide

- A `#` card in chat, a search result, an answered question's link, an inbox line, a sheet's row and a thing on My map only opened a guide's Page, with the guide still
  shut. They now open the guide. An entry's address is written in one place, `entryHref` (`src/lib/chat-target.ts`), used by all of them and by Just built.

## 2026-12-29: Planner: sheets, first version

- **A sheet in every Planner**: pick entries from a Block and the columns fill themselves. Add columns of your own (Purpose, Which farm) as chips you
  tap. Group and sort by any column. When an entry is fixed, the sheet shows the fix.
- **What goes together shows**: values that rows share have the same tint, and a tap lists who shares it.
- **Cards on a phone, a table on a computer.** Private in your account; Share gives a read-only link and a "#" card for chats.
- **SQL**: `20270112000000_sheets.sql` (run by Matt 2026-12-29), then `20270112100000_pokopia_planner.sql` once the site is live (Pokopia's Planner Page).
  **Spec**: `docs/blocks/planner.md`, "Sheets".

## 2026-12-29: A guide opened from a link stops just under the header

- On phones it stopped 9 pixels too high after Build 59, with "All guides" partly under the header. It's now kept in place until the page has settled, and lets
  go as soon as you scroll or tap. **Spec**: `docs/blocks/guides.md`, "Opening from a link".

## 2026-12-29: Walkthroughs, with jump points you can link to (Build 59)

- **A fourth way to write a guide**: sections with numbered steps, each step with its own picture and YouTube video. It sits with the other guides, in the
  same lists, search, drafts and votes. Steps can be moved, also between sections.
- **Every section and step has a link** that holds when steps are added, moved or renamed. "#Water Temple 3" finds a step in chat and in guides, as a live card.
- **"You are here"** stays in view with the section and step; a tap opens the jump list. It keeps your place on this device: "Back to step 7".
- **Guides open sooner from a link**: the server sends the guide itself, not the list first (1.5 s to 0.9 s for 60 steps on a mid-range phone).
- **SQL**: `20270111000000_walkthroughs.sql` (run by Matt 2026-12-29: more room for a walkthrough's text). **Spec**: `docs/blocks/guides.md`, "Walkthroughs".

## 2026-12-29: An entry's sheet holds still

- **An entry's sheet no longer rises when its videos load.** On phones it opens at full height; on computers its top stays where it opened and only the lower
  edge moves, so a short card sits higher than before. Entries without videos don't move at all. A copied picture still ends where the card's words do.
- **Spec**: `docs/blocks/videos.md`, "How fast".

## 2026-12-29: Videos: one player, a row to swipe, related videos on Guides (Build 58)

- **Several videos in one spot**: the best in one big player, the rest in a row of thumbnails right under it. A tap plays one up there, in 0.95 s on a
  mid-range phone (was 1.13), because the same YouTube player goes on to the next video. "+N more" and its sheet are gone. One video looks as before.
- **Which comes first**: a score from YouTube (views, likes, age) and from players here (plays, votes), Village counting 30% at first and 70% once a video
  is busy. Worked out once a day; the weights are in the Staff room's Settings. Moderators can pin one first on an entry.
- **Guides**: "Videos related to this guide". Builders add the guide's own in its editor, in their order; then come videos from the entries it links to, each once.
- **Fixed**: in an entry's sheet the playing video was behind the sheet (sound, no picture).
- **SQL**: `20270110000000_video_ranking.sql` (run by Matt 2026-12-29). **Spec**: `docs/blocks/videos.md`, "Several videos on one spot".

## 2026-12-29: A clear Subscribe on every video card

- **"Subscribe"**, in yellow, sits beside the creator's name and subscriber count at the top of every video, the "+N more" sheet too. It opens their
  channel on YouTube in a new tab, asking to subscribe. It replaces YouTube's own badge, which said "YouTube", so nothing of Google's loads for it.
- **"Featured on Village"** is gone from the cards. **Spec**: `docs/blocks/videos.md`, "The Subscribe button".

## 2026-12-29: Video cards fill themselves from a YouTube link (Build 56)

- **Paste a link and the card fills in**: title, thumbnail, length, upload date, views, likes, and the channel's name, picture and subscribers. A wrong
  link, a private or deleted video, or one that only plays on YouTube is said plainly and not saved. Hidden numbers are left off.
- **For the creator**: their picture and name, YouTube's own Subscribe button, and "Featured on Village".
- **Once a day** the numbers are refreshed on Vercel: 2 requests for 27 videos, 12 at most for 270, of 10,000 free. Only changed rows are
  written. Videos that went private or were deleted are hidden, and come back if they're made public.
- **Showing a video no longer asks YouTube**: `/api/video-info` is gone; the front page and credits read what's saved too.
- **SQL**: `20270109000000_youtube_details.sql` (run by Matt 2026-12-29). **Spec**: `docs/blocks/videos.md`, "What YouTube says".

## 2026-12-29: Your own pins over any community map (Build 57)

- **Your pins**, in every game whose map has a picture: "Add my own pin" under the map, tap a spot, write a note ("Locked door") or pick anything in the app.
  Drag to move, hold to remove. Only you see them; the community's pins are as they were. Pokopia keeps My map.
- **Sharing** shows your entries on the full map, never your notes or labels.
- **A pin low on a map** is no longer under its own bar (My map too).
- **SQL**: `20270108000000_map_overlay.sql` (run by Matt 2026-12-29). **Spec**: `docs/blocks/world.md`, "Your pins".

## 2026-12-29: The header's own logo, hanging over the bar

- **The mark** is `public/brand/header-mark.svg`, Matt's file untouched: three gems over the house. It hangs 13px below the bar on computers, about 7px
  on phones (4px on the narrowest), with a soft shadow. The full Gem hive stays for large spots.
- **"village"** sits under the Farm gem, level with the house, 28px on computers (was 26), with the slice and a soft dark shadow (`Wordmark lifted`).
- **Beside a game's name on a phone** the mark is a little smaller, so the name keeps its room. The line under the bar starts right of the mark again
  on computers (7.75rem), on every page and forum. The chat bubble
  comes down with the word, its tail still on the "e"; its look, the bar's height and the Home button are as they were. **Spec**: CLAUDE.md, "Brand rules".

## 2026-12-29: The slice is back on "village", everywhere

- **One look**: the band through the letters that slid right until the logo work is on every "village" again, now the front page, its footer, builder
  cards and the footer of a copied picture too. `Wordmark` has no whole version any more; `src/lib/wordmark.ts` holds the cut, and a test keeps it the only one.
- **Crisp**: live text, cut by boxes instead of `clip-path`, which left a gray line along the cut on many screens. It's still, as it always was.
- The logo, the Home button and the chat bubble are as they were. **Spec**: CLAUDE.md, "Brand rules".

## 2026-12-29: My map, a player's own world (Build 55)

- **My map**, for games where everyone's world is different: on the World Page, "Community map / My map". Tap a spot, pick a habitat, a Pokémon, an item or a whole
  Block; drag to move, hold to remove, tap for the full card. A plain grid, or the community's picture faintly behind. Off unless Game settings turns it on.
- **Private**, until "Share" makes a link others can look at, signed in or not, without your labels. "#my map" puts it in a chat as a card.
- **The community's map** is as it was. `MapCanvas` gained a grid, a faint picture, names under pins, dragging and holding, all optional.
- **SQL**: `20270107000000_my_map.sql` and, once this was live, `20270107100000_pokopia_world.sql` (Pokopia's World Page, with My map on). Both run by Matt 2026-12-29.
  **Spec**: `docs/blocks/world.md`, "My map".

## 2026-12-29: The header's logo has its genre icons

- `gem-hive.svg`, untouched, in every header, 56px tall in the 64px bar (was `gem-hive-small.svg` at 44px), whole and level with the word. The bar,
  the chat bubble and the Home button are as they were. **Spec**: CLAUDE.md, "Brand rules".

## 2026-12-29: The game gems' edges are smooth

- **Drawn as SVG throughout**, with no `clip-path`: the pictures sit behind the facets. The outline no longer breaks into dots on ordinary screens, and
  the row of games no longer cuts the gems' points off flat, at rest or lifted. "Your game next?" too. Same look, places, hover and tap. **Spec**: docs/home.md, "The games".

## 2026-12-29: The header shows the approved logo files, as they are

- **The files** are the drawings on Matt's "Village logo directions" page, shapes and colors alike (brighter than the page colors Build 54 used;
  `gem-hive-small` is that hive without symbols). The gaps, margin and bolder `gem-hive-mid.svg` of the entry below are gone. Nothing draws or restyles the mark in code now; `scripts/build-logo.ts` only makes icons from the files.
- **Header**: `gem-hive-small.svg` at 44px on every screen, whole inside the bar, level with the word and its bubble. The line under it starts under the logo.
- **"village"** is whole on every page, with no glow behind it: the slice blurred it on ordinary screens.
- **App icons and the tab** are the small Fused badge; share cards have the Gem hive in the new colors. **Specs**: CLAUDE.md, "Brand rules".

## 2026-12-29: The header's logo reads at its real size

- **By size**: under 64px (every phone's header, the footer, a builder's profile) the small Fused badge; from 64px (the header on a computer) the Gem hive,
  with bolder symbols up to 100px (`gem-hive-mid.svg`). `LogoMark` picks; a phone loads only its own.
- **Even gaps**: the hive's middle hexagon was bigger than the gems, its gaps a third of theirs. All seven are one size now, in the drawing itself.
- **Home's line** under the header has only the arrows: its "Village" read as a stray title. **Specs**: CLAUDE.md, "Brand rules"; `docs/forums.md`,
  "On every page". The app icons, the tab icon and the share cards are unchanged.

## 2026-12-28: New logo, one shared hexagon, Home's house (Build 54)

- **The logo** is Matt's hand-built Gem hive (header, front page, share cards), the Fused badge for the app icon and tab. Both, their small
  versions and every icon come from `scripts/build-logo.ts`, redrawn from his "Village logo directions" page. The old picture stays in the repo.
- **One hexagon**, `hexagon()` in `src/lib/piece.ts`, is every entry, nav gem, picture frame, map pin, share picture and game gem. The box kept its
  size, so nothing moved.
- **Gem colors** are Build 46's: berry, plum, teal, sky, leaf. Crafting keeps its amber; none was close.
- **Home button**: only its house changed. Its motion is the same at every moment measured, in all three skins.
- **Left**: Village's posts in Discord still wear the old logo (its address is in the database's functions). **Specs**: CLAUDE.md, "Brand rules".
  **To check on a real iPhone**: the icon on the home screen (remove and add it again).

## 2026-12-28: Setup defaults: game skin, Block view, full-size images (Build 53)

- **Game settings, Default skin**: what a visitor sees until they pick their own, chosen from small pictures of each skin. Their pick still wins, Clean too.
- **Set up, Default view**: Characters, Classes and Items Blocks open in the view a builder picks. Auto is what they did before.
- **Picture fields**, new, for any Block with Set up, and **Thumbnail or Full width** for each, Guides' step and write-up pictures included. Full width
  is as wide as the card and never cut. A tap opens any of them over the screen, with pinch, double tap and drag.
- **Nothing changes until a builder changes a setting.** A guide with five full width pictures opens faster than the small ones did: shrunk
  copies (376 KB, was 1,335 KB) with their places held.
- **SQL**: `20270106000000_setup_defaults.sql` (run by Matt 2026-12-28). **Specs**: `docs/blocks/pictures.md`, `docs/skins.md` ("The game's default"),
  `docs/workshop.md` ("Default view"). **Tests**: `e2e/setup-defaults.spec.ts` (also run on WebKit as iPhone Chrome), `setup-defaults-check.mjs`,
  `block-views.test.ts`, `picture-zoom.test.ts`, `changes.test.ts`. **To check on a real iPhone**: pinching a picture.

## 2026-12-28: Report a concern: blur, review, log

- **Report a concern** (rights and legal issues), apart from reports: in the menu of pictures and entries, and a form at `/concern` that needs no account.
- **Blur, not delete**: at once for whoever raised it, with Undo; for everyone after a full form, a mod's tap, or 3 accounts (in Settings).
- **Staff room**: Restore, Remove or Swap for a placeholder, one tap each, changeable later. The uploader is told calmly, never by whom. All in the mod log.
- **Still to write**: the legal statement (`RIGHTS_STATEMENT` in `src/lib/concerns.ts`).
- **SQL**: `20270105000000_concerns.sql`, before the site is pushed. **Spec**: `docs/staff.md`, "Concerns". **Tests**: `concerns-check.mjs`,
  `concerns.test.ts`, `e2e/concerns.spec.ts`.

## 2026-12-28: Staff set the limits, by role

- **Settings** (`/staff/settings`, from the Staff room and a game's Game settings): ArchMods and the Admin change how much each role can post,
  upload and vote, for the whole village or for one game. A number, Off, or No limit (mods, ArchMods and the Admin only).
- **ArchMods and the Admin have no limit on videos** (it was 10 an hour). Every other amount starts at what it was.
- **SQL**: `20270104000000_limit_settings.sql`, before the site is pushed. **Spec**: `docs/staff.md`, "Settings". **Tests**:
  `limit-settings-check.mjs`, `e2e/limits.spec.ts`, `limits.test.ts`.

## 2026-12-28: Jumps that land, tags on opened cards, and symbols for a kind of item

- **Every Page**: a Block's tab, and a link straight to a Block, land on its title. The first tap could miss it, and the link opened at the top.
- **Cards opened on top** (from a guide): tapping a tag shows the others with it, there on the card. It did nothing.
- **Set up, Items**: builders pick a symbol for each choice of a tag (Head: a crown), in place of the one guessed from the name. Three new symbols
  to pick anywhere: glasses, a shirt and a bow. On a phone its list no longer runs off the side.
- **Share pictures** can draw 39 symbols they couldn't: `scripts/build-og-icons.ts` had stopped working, and runs again.
- **No SQL.** **Spec**: `docs/blocks/items.md`. **Tests**: `e2e/jumps.spec.ts`, `tag-symbols.test.ts`.

## 2026-12-28: Tap a tag on an item to see every item with it

- **Items**, every game: a tag in an open row or on the full card lists everything with that value, with a chip that says so and clears it. Only
  people's tags did this.
- **No SQL.** **Spec**: `docs/blocks/items.md`. **Tests**: `e2e/tag-shows.spec.ts`.

## 2026-12-28: The old front page's card no longer cuts off its line

- **`/?home=old` on a computer**: a card whose Page and Block names are too long for its two lines shows the Block alone ("Fortune's Weave ·
  Dungeons and places"). Today's front page has room for both and is unchanged.
- **No SQL**. **Spec**: `docs/home.md`. **Files**: `banner.ts` (`shortWhere`), `BannerStage.tsx`. **Tests**: `banner.test.ts`, `e2e/home.spec.ts`.

## 2026-12-27: The database on this PC

- **Building costs the live project nothing**: `npm run dev`, builds, tests and speed checks use a Supabase on Matt's PC, built from the
  migrations and filled with made-up content. A full run (8 min 15 s) sent live no requests. Live only through commands ending in ":live".
- **On the phone**: `npm run dev` prints an address that opens on the same Wi-Fi.
- **After a deploy**: tests on the live site only when Matt asks (`npm run test:live`).
- **No SQL for live**. **Spec**: `docs/local-database.md`. **Shared files**: `next.config.ts`, `package.json`, `playwright.config.ts`, `layout.tsx`
  (development only), `e2e/helpers.ts`, `scripts/test-site.mjs`, `scripts/test-db.mjs`, `scripts/seed.ts`.

## 2026-12-27: A builder's own kinds keep their sections

- **Items**: a type on the list a builder made keeps its own section and chip, however few entries it has. Types nobody listed still fold into
  "Other" under five. Every game; today it changes Pokopia's Building kits ("Power and machines", "For a legendary").
- **No SQL**. **Spec**: `docs/blocks/items.md`. **Shared files**: `items.ts` (`foldSmall`), `Items.tsx`, `scripts/test-games.mjs`. **Tests**:
  `items.test.ts`, `e2e/small-sections.spec.ts`.

## 2026-12-27: Names in a list's notes link, and "5:00" stays whole

- **Links**: a list line's note ("Comes with: Log cabin kit") opens the entries it names, on the card and in an item's opened row. Every game.
- **Times**: a "Name: note" line no longer splits inside a time, so "Opens at 5:00" isn't shown as "5: 00".
- **No SQL**. **Spec**: `docs/blocks/entry-links.md`. **Shared files**: `fields.ts` (`colonAt`), `entry-links.ts`, `GameSymbol.tsx`, `CharacterCard.tsx`,
  `Items.tsx`. **Tests**: `entry-links.test.ts`, `e2e/list-notes.spec.ts`.

## 2026-12-27: Asking the database less

- **Why**: over Supabase's free plan with one person on the site. Our server read whole games again about 940 times a day; now all of its copies
  share one, packed small. Who's signed in is asked once per page, a chat opens with one read instead of two, a signed-out read is one
  request instead of two, and a game's questions are live in the Workshop only.
- **The same two minutes**: 64 requests to 39 signed out, 170 to 126 signed in. The live quick tests ask each question once a run.
- **Live once, then put back**: the first version (23398e0) broke the live site's search, because a packed game couldn't be read back from Vercel's
  cache. Now it's packed as plain letters, and a server that can't use the shared copy reads the game itself.
- **No SQL**. **Spec, rules and numbers**: `docs/database-use.md`. **Shared files**: `app-data.ts`, `games-data.ts`, `credits-data.ts`,
  `useVillager.ts`, `useWorkshop.ts`, `shared-fetch.ts`. **Tests**: `pack.test.ts`, `plain-read.test.ts`, `rules.test.ts`,
  `e2e/database-use.spec.ts`.

## 2026-12-27: Checklists that start over, and "Last chance" only for deadlines

- **Checklist**: a Set up option, "Starts over every day / every week", at an hour, by the player's clock or UTC. Boxes empty by themselves, and the
  game's home says how far you are. Off by default, every game, no SQL.
- **Home**: "Last chance" named the first unticked thing of any Checklist, even with no deadline (Pokopia's Sandy digging spot). Now only what has one.
- **Spec**: `docs/blocks/checklist.md`. **Tests**: `starts-over.test.ts`, `deadline.test.ts`, `setup-check.mjs`, `e2e/starts-over.spec.ts`.

## 2026-12-27: Guides that are lists, with nothing to tick

- **Guides**: a third way to write one, beside Quick steps and Write-up: a List, for choices and things to look up. No numbers, no tick boxes.
  Every game; picked per guide. No SQL. **Spec**: `docs/blocks/guides.md`. **Tests**: `guides.test.ts`, `e2e/guide-steps.spec.ts`.

## 2026-12-27: Item rows that tell items apart, and tags that say their name

- **Items**: a sentence every item in a section says is said once, over the rows; each row shows its own tags and words. Every game's plain item
  lists (so far it changes Pokopia's dishes, and Fortune's Weave's gifts, which no longer each start "A gift.").
- **Tags** can say their name on the card ("Needs help from: Burn"): a Set up option, off by default. No SQL.
- **Specs**: `docs/blocks/items.md`, `docs/blocks/entry-links.md`. **Tests**: `items.test.ts`, `setup-draft.test.ts`, `e2e/meals.spec.ts`.

## 2026-12-27: How many, on links from another Block

- An item's other sides from another Block say "× 2", as its own do; they said "2". **Tests**: `e2e/meals.spec.ts` (new: dishes made from items).

## 2026-12-27: Put them together, and see what suits them all

- **Goes well with**: tick a few and see what they share and what suits them all (Pokopia: up to 4 housemates, and the items for all of them). A
  Set up option for every game, off until a builder sets the size. No SQL. **Spec**: `docs/blocks/entry-links.md`. **Tests**: as below.

## 2026-12-27: Cards can list who goes well together

- **Goes well with**: a tag that holds several can list, on each card, who shares the most of them. A Set up option for every game, off until a
  builder turns it on. No SQL. **Spec**: `docs/blocks/entry-links.md`. **Tests**: `pairs.test.ts`, `e2e/goes-with.spec.ts`.

## 2026-12-27: Pasted sheets keep their order, and shared names link to the right card

- **Batches**: new entries publish in the sheet's order; they came out shuffled. The same SQL puts Pokopia's 13 guides in story order.
- **Links in text**: when a habitat and an item share a name, "Red tall grass habitat" opens the habitat. For every game.
- **SQL**: `20270103000000_batch_order.sql`. **Specs**: `docs/blocks/spreadsheets.md`, `docs/blocks/guides.md`. **Tests**: `batches-check.mjs`,
  `text-names.test.ts`, `e2e/guide-steps.spec.ts`.

## 2026-12-27: Steps you can tick, in every game's guides

- **Guides**: a step's number is a tick box; "2 of 4 done" shows over the steps and in the list, with Start over and Undo. Ticks follow a step's
  words, so edits to other steps never move them.
- **No SQL.** **Spec**: `docs/blocks/guides.md`. **Tests**: `guides.test.ts`, `e2e/guide-steps.spec.ts` (the made-up game has a Guides Page now).

## 2026-12-27: The finger over whatever can be pressed, and items that open to something

- **Cursor**: buttons, tick boxes and dropdowns show the finger with a mouse, site-wide (`globals.css`); only links did.
- **Items**: an item without numbers opened to just "Full card". It now shows where to get it, what it's made from, what it's used in and its
  other tags (`QuickFields`). Weapons and spells are as they were.
- **No SQL.** **Spec**: `docs/blocks/items.md`. **Tests**: `e2e/tag-shows.spec.ts`.

## 2026-12-27: Checklist rows open anywhere, and their parts always link

- **Rows**: the whole row opens the card, with an arrow at the right; only the name did. The tick box and links keep their own taps.
- **Parts**: "Tall grass" linked in some rows and not in others. Rows guessed at names in the text and skipped the row's own name. They now use the
  field's link, as the opened card does, and "Tall grass (any)" opens Tall grass (`rowNamed`, `src/lib/entry-links.ts`).
- **No SQL.** **Spec**: `docs/blocks/checklist.md`, `entry-links.md`. **Tests**: `entry-links.test.ts`, `e2e/links-here.spec.ts`.

## 2026-12-27: One big paste no longer fills the front page

- **What was wrong**: the front page read the newest 80 changes of all games. After Pokopia's 377 items, all 80 were those, so an Ocarina player saw
  nothing from their game, and no row said what changed.
- **Now**: it reads each game's own newest changes, with at most 3 entries from any one batch (`readBuilds`, `src/lib/home-read.ts`).
- **Games on a phone** are one row that swipes, so a new game never pushes the conversations down.
- **No SQL.** **Spec**: `docs/home.md`. **Tests**: `home-read.test.ts`, `home-new.spec.ts`; two tests that named today's content (`cast`, `mods`) no longer do.

## 2026-12-27: Games with over 1,000 entries show all of them

- **What was wrong**: the app read a game's entries in one request, and the database sends 1,000 at most. Pokopia reached 1,046, so 46
  published items didn't show. The other games are under 600.
- **Now**: entries, and the Workshop's vote counts, are read page by page (`allPages`, `src/lib/review-load.ts`). **No SQL.**
- **Tests**: `rules.test.ts`. Details: `docs/drafts/pokopia-items.md`, "Past 1,000 entries".

## 2026-12-26: Parts that say how many, and tags that connect

- **How many**: "Lantern ×2" in a links field links to Lantern, and the item says where it goes and how many.
- **Tags that connect**: a tag can open another Block's entries with the same value, right under it. Off until a Block's Set up picks one.
- **Why now**: Pokopia's Items (`docs/drafts/pokopia-items.md`). Details: `docs/blocks/entry-links.md`.

## 2026-12-26: Checklists show what links to them, and who's left

- **What links here**: an opened Checklist entry lists the entries elsewhere that name it, and marks the ones you have.
- **Who's left**: "1 of 2 to meet" on each row, from ticks players already make, and a filter for what still brings something new.
- **Its own word for a tick**: the board can say "built" in place of "found".
- **Groups go by number**: with a number on its rows, each group is listed by it. A pasted sheet is published in shuffled order.
- **Why now**: Pokopia's Habitats (`docs/drafts/pokopia-habitats.md`). All three are off until a Block's Set up turns them on, except what
  links here, which shows wherever a links field already names its other side.
- **No SQL.** **Spec**: `docs/blocks/checklist.md`, "Count who's left". **Tests**: `collect.test.ts`, `e2e/links-here.spec.ts`.

## 2026-12-26: The Admin and ArchMods can send any number of sheets a day

- **The limit**: 3 pasted batches a day, counted across all games. It stopped Matt sending a 33-row correction. Single Drafts and pictures already
  let village-wide moderators past their daily counts; batches had been missed.
- **Everyone else keeps it**, a game's own mods included. 200 rows a batch still holds for all.
- **SQL to run**: `20270102000000_batches_for_moderators.sql`. **Spec**: `docs/blocks/spreadsheets.md`. **Tests**: `batches-check.mjs`.

## 2026-12-26: Big casts open as a list, Child or Adult, and searches that keep spoilers

- **More than 12 characters open as the List** (Ocarina's People and Foes, Fortune's Weave's Units). Smaller casts still open on a profile.
- **All / Child / Adult** on Ocarina's People. Someone met as both is under each. It appears by itself wherever a cast has such a field.
- **Search no longer gives spoilers away**: with spoilers off, "sage of fire" doesn't lead to who it is. For every Block and the app's search.
- **No SQL.** **Spec**: `docs/blocks/characters.md`. **Code**: `src/lib/cast.ts`, `app-search.ts`. **Tests**: `cast.test.ts`, `e2e/cast.spec.ts`.

## 2026-12-26: Tags that hold several, and filters that combine

- **A tag can hold more than one**: "Can have more than one" in Set up. A pill each on the card, "tap every one it has" in the form,
  one per line when pasting. For Characters, Guides, Classes and Items.
- **Filters combine on Characters**: Burn, then a Dark habitat, shows who is both. Each pick shows as a chip that clears in one tap,
  and a search says what the picks leave out.
- **Why now**: Pokopia, where most Pokémon have several specialties or favorites. Its 394 are ready to paste (`docs/drafts/`).
- **No SQL**: the values sit one per line where the one value was.
- **Spec**: `docs/blocks/characters.md`, "Tags that hold several". **Tests**: `tags.test.ts`, `e2e/tags.spec.ts`.

## 2026-12-26: Two chats can run tests at once without breaking each other's

- **The clash**: every run kept its results in one folder, and starting a run empties it. A small run in one chat took the files from under
  another's full run, and 4 good tests failed.
- **The fix**: each run has its own folder, `test-results/playwright/run-<date>-<time>-<id>`, kept for two days. Two runs started together:
  each lost tests before, none after.
- **Still one full run at a time**: they share this computer. Screenshots in `test-results/smoke/` are still shared, and the last run's stay.
- **No SQL**, and nothing on the site changes. **Code**: `playwright.config.ts`.

## 2026-12-26: Moderation: the mod team, @mods, 1-hour bans, the log, and word to the reporter (Build 51)

- **The team**: Admin (Matt), ArchMods and game mods, chosen by hand in the Staff room. Game mods now come into it.
- **"@" offers the mods first**, and a tag tells the whole group. "@mods" is the game's own.
- **1-hour bans**, from a message, a report or a profile. Each waits for an ArchMod to extend, keep or retract it.
- **The mod log**: who did what, to whom, when and why. It starts today.
- **The reporter gets a message**, with Yes or No to an update; the answer is on the report.
- **SQL**: `20270101000000_mod_team.sql` (run). **Spec**: `docs/staff.md`. **Tests**: `mod-team-check.mjs`, `e2e/mods.spec.ts`.

## 2026-12-26: The Home button is a thumbstick: smooth, and swipe up searches

- **A new look**: a round cap in a well with a small arrow up, so it looks like something to push. Its own materials in each skin.
- **Smooth**: a swipe dropped 18 pictures on a slowed phone, a hold 22; now none, and none or one. The cause slowed everything that moves on the site: nine
  style rules made the browser recheck the whole page each time a script moved something. A test keeps such rules out.
- **Swipe up searches** over the page you're on, with the keyboard up; what you pick opens as a card there. Before, search was only on a
  game's home.
- **Hold for quick actions**: add, updates waiting, your route, talk, share. Slide onto one and let go. Builder tools and Back are gone
  from the swipes; a mouse or keyboard has everything in one menu.
- **Later**: a sideways swipe back to the last card. **To check on a real iPhone**: the keyboard coming up with the swipe.
- **No SQL.** **Spec**: `docs/home-button.md`. **Tests**: `home-button.spec.ts`, `nav.spec.ts`, `rules.test.ts`, `springs.test.ts`,
  `app-search.test.ts`, `home-gesture.test.ts`.

## 2026-12-26: Build 50, a failing browser test says why in seconds

- **The hang**: any failing browser test sat for the full 90 seconds saving its trace, then said "Test timeout" as well as its real error
  and left a trace that wouldn't open. Playwright 1.57 stalls reading its own zip files on Node 24.16 (any file in one over about 60 KB).
- **The fix**: Playwright 1.66.1. Traces of failed tests stay on. Six failing tests: 3m12s before, 54 seconds after, a site build included.
- **The full suite** takes about the same when all pass: 8m15s before, 7m59s after (691 passed, 71 skipped, both times).
- **Debug specs**: none were in git, now or in its history.
- **WebKit runs** (as iPhone Chrome) need the new version's WebKit once: `npx playwright install webkit`.
- **No SQL**, and nothing on the site changes. **Code**: `package.json`, `package-lock.json`.

## 2026-12-26: Build 49, rename a Page in Game settings

- **Pages** is a new part of Game settings: each Page's name, and its shorter word in the phone's bottom bar, which follows the name as you
  type. Moderators save it; anyone else's goes in the same Draft as the other settings, and its card says "Renames the Page Units to Heroes".
- **Links never break**: a Page's address was set when it was made and stays, so shared links, chats, # cards and bookmarks need no redirect.
- **The starter file** (`seed-app.sql`) no longer puts old names back when it's rerun.
- **Fixed on the way**: on the tests' copy of the site, saving any game settings made games' pages answer with an error (Next couldn't
  draw them again while running). And on a computer, a game not launched yet had no search box on its home.
- **SQL**: `20261231950000_page_names.sql` (run). **Spec**: `docs/workshop.md` ("Renaming a Page"). **Tests**: `page-names.spec.ts`, also run
  on WebKit as iPhone Chrome, `page-names-check.mjs`, `game-settings.test.ts`.

## 2026-12-26: A wider place for Home in the bottom bar

- **Home's slot is 112 px** (64 before): the button sits in from the edge, as wide as a tab, with free room around it for a thumb
  and for smarter gestures later. Three and a half tabs show on most phones, four and a half on the widest.
- **Clean gets a shadow** where the tabs pass under Home's end, as Pixel has: soft here, hard there.
- **No SQL.** **Spec**: `docs/home-button.md` ("The bar"). **Tests**: `nav.spec.ts`, `nav-tabs.test.ts`.

## 2026-12-26: The browser tests ask the live database once a day, not thousands of times

- **Saved answers**: the tests' copy of the site reads from a small stand-in on this computer. A full run sent the live database 5,738
  requests; now it's about 330 on the first run of a day, and about 10 after that.
- **A test that tries to change live data** is refused, and the run fails with its name.
- **After running SQL, or publishing something a test looks at**: `npm run test:refresh`.
- **Also**: the chat test that could get stuck when a chat opened slowly now looks before it taps again.
- **No SQL**, and nothing on the live site changes. **Spec**: `docs/test-database.md`. **Code**: `scripts/test-db.mjs`,
  `scripts/test-site.mjs`. **Tests**: `test-db.test.ts`.

## 2026-12-26: Long names fit the card's editor on a phone

- **The editor stays inside its card**: a long name (Corroios Fort Ruins) pushed every box past the right edge. It now shortens with "…".
- **On a 320 px phone** the labeled text boxes ("What's there") no longer push it wide either.
- **No SQL.** **Spec**: `docs/blocks/ghosts.md` ("Editing on the card"). **Tests**: `edit.spec.ts`, also run on WebKit as iPhone Chrome.

## 2026-12-25: Build 48, a map pin opens the full card

- **One card**: tapping a pin opens the same card the List opens, pencil included. The smaller card, with its "Open the full card to
  fix it", is gone; nothing else used it.
- **The map stays put**, in the page or full screen: closing the card returns to the same spot and zoom. A link to a place still zooms in.
- **No SQL.** **Spec**: `docs/blocks/world.md` (Decisions, 2026-12-25). **Tests**: `map-pins.spec.ts`, also run on WebKit as iPhone Chrome.

## 2026-12-25: Build 47, remembered filters never hide things

- **A chip while one is on**: "Flame Lord: Cai ×" at the top of each Page the route affects, the home and a class's card. One tap on the ×
  clears it; its words still change the route. A Checklist's "Who and when: Child" and "With what I have" get the same chip.
- **A line pointing past it**: "Also on 1 other route: Tobias · Show all", above a search and under a list. Spoilers are counted, not named.
- **Child/Adult and With what I have hold while searching**: opening the search used to drop them without a word.
- **The home's search** says when another route's matches fall off its end.
- **No SQL.** **Rule**: `CLAUDE.md` ("Remembered filters"). **Spec**: `docs/app-design.md`, `docs/blocks/checklist.md`. **Code**:
  `src/lib/kept.ts`, `src/components/Kept.tsx`. **Tests**: `kept-filters.spec.ts`, also run on WebKit as iPhone Chrome, and `kept.test.ts`.

## 2026-12-25: The chat check's Run C: alive on day one

- **Each game asks its own questions**: the six pinned starters, where both games had the same three. An answered one is never reworded.
- **The test post is taken down** ("This is a test", 225, and what's under it), and the seed script no longer needs it.
- **Answers to post**, checked against the app's entries, and a message for friends: `docs/day-one.md`.
- **SQL**: `20261231900000_starter_questions.sql` (run). **Spec**: `docs/home.md` ("Starters"). **Tests**: `starter-questions-check.mjs`,
  `seed-lines.test.ts`.

## 2026-12-25: Build 46, the game app's bottom bar: Home in its own slot, a color for each page

- **Two parts, one divider**: the tabs, then Home, at the same height. Home no longer stands over the bar or covers a tab, on the
  right or the left. The old line between two tabs is gone.
- **Half a tab shows at the end** when there are more, cut hard, no fade. Every label shows whole ("Dungeons", "Last chances").
- **A color for each tab**, one set for every game and skin, a bit muted; the one you're on is its Page's full gem.
- **The swipe hints** sit just above the bar, so they no longer cover a tab.
- **No SQL.** **Spec**: `docs/home-button.md` ("The bar"). **Tests**: `nav.spec.ts` (also run on WebKit as iPhone Chrome),
  `home-button.spec.ts`, `nav-tabs.test.ts`. **Still to check on a real iPhone**: swiping the row, and the space above the home swipe.

## 2026-12-25: Build 45, the home's cards read as live chats

- **Bubbles**: each card shows its latest 2 or 3 messages as the chats do, the newest at the bottom, under a smaller title.
- **Reply…** on every card ("Say something first…" when nobody has): one tap opens the chat at its newest message, keyboard up.
- **Signs of life**: faces and "4 talking" when two or more spoke in the last day; quiet ones keep their time.
- **The busiest leads**, whichever game it's in, with up to 5 messages. Four cards in place of eight, so the page stays about as long. The
  "Top reply" is gone from the home.
- **No SQL.** **Spec**: `docs/home.md` ("Cards read as chats"). **Tests**: `home-chats.spec.ts`, `home-new.spec.ts`, `home-feed.test.ts`.
  **Still to check on a real iPhone**: the keyboard staying up on the way into the chat.

## 2026-12-25: Build 44, chat follow-ups from Matt's Dec 24 notes

- **Back and forward on every page**: the forums' line (the path, then ‹ ›) is under the header everywhere, for the home-screen app,
  which has no browser buttons. The arrows now stop at pages too, not only chats.
- **Tagged goes to the tag**: the chip lists the messages that tag you, and each opens its chat right there.
- **The avatar card comes out on a tap only**, of a name or an avatar, yours too. A name used to go straight to the profile.
- **A live box in a game's forum opens its chat**, wherever it's tapped; a small "See in app" goes to the entry.
- **No SQL.** **Spec**: `docs/forums.md` ("On every page", "Always in reach", "Avatar card", "One home per chat"). **Tests**:
  `chat-follow-ups.spec.ts`, also run on WebKit as iPhone Chrome.

## 2026-12-25: The chat check's Run B: calmer chats

- **A "#" or a chat's link in a message is a small card**, all alike. The full window, with its own box and Send, stays in lists.
- **One time per message**: under a time line, none beside the name.
- **A first visit isn't tinted.** Only what's new since your last visit is.
- **No star count** beside names in the feed, the forums and chats.
- **Small ones**: Escape closes only the sign-in sheet; the bubble's number clears the game's name on a phone; Busy now skips what's
  in Your chats; one way back on the site forum.
- **No SQL.** **Spec**: `docs/forums.md` ("Calmer"). **Tests**: `chat-calm.spec.ts` and the chat specs.

## 2026-12-25: The chat check's Run A: into every chat, and back from a search

- **Every entry and Block has its chat's bubble**: a gray outline until somebody speaks. One tap, where it took a hidden hold and a tap.
- **Back from a search result** returns to the results as they were: words, chips, how far down.
- **Search shows the closest** when no message has every word, and says so.
- **A game's forum fits a phone** with a "getting attention" line in it; every card used to run off the right edge.
- **SQL**: `20261231800000_closest_matches.sql` (run; the site works before and after it). **Spec**: `docs/forums.md` ("Ways in",
  "Search"). **Tests**: `search.spec.ts`, `ways-in.spec.ts`, `forum-lines.spec.ts`, `search-check.mjs`.

## 2026-12-25: The browser tests stop leaning on the live database

- **Why it froze**: about 98% of a day's database requests came from our own network, mostly test runs. The tests ran on
  `npm run dev`, which skips the site's cache for them: the front page read the database 20 times a view, not 0.
- **Now**: they run on a built copy (`scripts/test-site.mjs`, port 3200), built only when something changed or after 6 hours.
- **Still there**: the test browsers' own reads and live updates. A separate test database would end those.
- **No SQL**, and nothing on the live site changes.

## 2026-12-25: Build 42, wins that feel like wins, and a polish pass

- **Confetti**: under a second, from the thing itself, when your update goes live, your reply is the best answer, or you mark one. Once
  per win per person; a still sparkle under reduced motion.
- **Times**: a small centered time after 15 quiet minutes in a chat.
- **Polish**: link cards are one size, loading or loaded; chats open without moving; one set of motion timings; 44 px taps on phones.
- **No SQL.** **Spec**: `docs/forums.md` ("Wins", "Times after gaps", "Cards, motion and taps"). **Tests**: `chat-wins.spec.ts`,
  `chat-polish.spec.ts`.

## 2026-12-25: Faster builder credit

- **Same answers, less work**: credit took every version of every entry apart each time it was asked for, and was often what
  timed out (the stalls themselves came from test runs, above). Now it reads only what a fix is judged by, and one builder's credit reads only their work. Live, from about 350 ms to 130-150 ms a
  request, of which about 90 is the trip.
- **SQL**: `20261231700000_faster_credit.sql` (run). **Spec**: `docs/rewards.md`. **Tests**: `faster-credit-check.mjs`.

## 2026-12-25: Less background work for the database

- **Discord timer**: every 2 minutes instead of every minute, and it stops at once when nothing waits. "Send a test" posts right away.
- **Timers' log**: a daily job (`village-cron-log-cleanup`) keeps the last 3 days. **Live tables**: `chat_answers` taken out; nothing listened.
- **SQL**: `20261231600000_background_load.sql` (run). **Spec**: `docs/blocks/discord.md`. **Tests**: `background-load-check.mjs`.

## 2026-12-25: Home search finds games only

- **Find your game** on the home lists games by name, short name or alias, never what's inside them. No match: Start it or Ask for it,
  as before. Search inside a game is unchanged, and so is the old home's (`/?home=old`).
- **No SQL.** **Spec**: `docs/home.md` ("The new home"). **Tests**: `game-search.test.ts`, `e2e/home-new.spec.ts`.

## 2026-12-25: Build 41, one search across chats, entries and Blocks

- **Where**: a box on top of the chat home (starts on everything, the game you're in first) and a magnifying glass on every forum's
  line (starts on that forum).
- **What**: every message's words, replies too, then entries and Blocks. Chips: a game, Answered, Has a card, From someone. Nothing
  found offers "Ask in the forum", with the words already in the title.
- **Never found**: removed messages, made-up ones for visitors, Saved, the Staff room, a spoiler post's words.
- **SQL**: `20261231500000_search.sql` (run). **Spec**: `docs/forums.md` ("Search"). **Tests**: `search-check.mjs`,
  `e2e/search.spec.ts`, `chat-search.test.ts`.

## 2026-12-25: Build 40, pins, Save and Busy elsewhere

- **Pins**: moderators, and a game's top 5 builders with 10 things live, pin up to 3 posts a forum; a fourth asks which to replace.
- **Save**: in every message's menu; what you saved is under a Saved chip in Your chats, and only you can read it.
- **Quiet forums**: a game's forum with fewer than 5 posts active in 3 days shows up to 3 busy threads from elsewhere.
- **SQL**: `20261231400000_pins_and_saves.sql` (run). **Spec**: `docs/forums.md` ("Pins", "Save", "Quiet forums"). **Tests**:
  `pins-check.mjs`, `e2e/pins.spec.ts`, `forum.test.ts`.

## 2026-12-24: Pictures, live signals and new accounts

- **Pictures**: a message can only list its author's own, checked by the database and again before any file is deleted.
- **Live signals**: typing, "read again" and "a vote moved" go on private lines that only signed-in players can send on, and are
  acted on every few seconds at most (`src/lib/live-signals.ts`).
- **New accounts** (first 2 days, Discord under 30 days old): lower chat and Draft limits, no vote to launch a game.
- **SQL**: `20261231300000_safety_gaps.sql` (run). **Specs**: `docs/staff.md`, `docs/forums.md`. **Tests**: `safety-gaps-check.mjs`,
  `live-signals.test.ts`, `forum.test.ts`.

## 2026-12-24: Build 39, This helped, best answers and Agree/Disagree

- **Help posts**: "This helped" under each reply, and one best answer, pinned under the question. Lists say "Answered".
- **Opinion posts**: Agree and Disagree under the post, with a thin bar once you've voted or 5 people have.
- **Credit**: helpful answers count with the credit from others. **Seed**: some votes and best answers.
- **SQL**: `20261231200000_answers_and_votes.sql` (run). **Specs**: `docs/forums.md` ("Votes"), `docs/rewards.md`. **Tests**:
  `answers-check.mjs`, `e2e/answers.spec.ts`, `forum-votes.test.ts`.

## 2026-12-24: The Staff room is for Village-wide moderators only

- **Now** a game's moderator, so anyone who starts a game, no longer gets the staff chat, the site feed or other games' reports.
- **Their own reports**: the red "needs you" line opens their game's Notice Board (`?tab=notices`); `/staff` points there too.
- **SQL**: `20261231100000_staff_village_wide.sql` (run). **Spec**: `docs/staff.md`. **Tests**: `staff-check.mjs`,
  `reports-check.mjs`, `e2e/reports.spec.ts`.

## 2026-12-24: The new home is the standard one

- **Now** `/` is the new home (Builds 37 and 37b). The old one stays at `/?home=old`, skipped by search engines. To swap back:
  `HOME_DEFAULT` in `src/lib/home-switch.ts`. **Spec**: `docs/home.md`.

## 2026-12-24: Header: no white gap on iPhone bounce

- **Seen** (Matt, on an iPhone, in Safari and in Chrome): scrolled back up past the top, the page bounced and white showed above the header.
- **Now** the area above the header is the header's color: ink, the Pixel skin's wood, the Fantasy skin's night. The phone's
  status bar takes the same one (`src/components/HeaderColor.tsx`). The page under the header keeps its own background.
- **The bounce** is off on iPhones, but not while a chat is open. With it goes Safari's own pull to refresh on those
  pages. Android is as it was.
- **The home page**: the new one is covered (it has the header bar). The old one isn't: its top line isn't the bar.
- **Test**: `e2e/header-bounce.spec.ts`. The bounce itself can only be seen on a real iPhone.

## 2026-12-24: Build 37b, the new home's feed leads with chat

- **Now** (`/?home=new`; `/` is unchanged): conversations first, each opening its chat; what was just built is a small strip under them.
- **Never empty**: quiet days fill with older talk, then pinned starters, then (staff only) the seed, and offer "Ask something about X".
- **Header back** as on every page: the chat bubble by the logo, the bell and your account.
- **SQL to run**: `20261231000000_starter_threads.sql`, for the starters. The feed works without it.
- **Spec**: `docs/home.md`. **Tests**: `e2e/home-new.spec.ts`, `src/lib/home-feed.test.ts`, `supabase/tests/starters-check.mjs`.
