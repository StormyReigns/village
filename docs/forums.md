# The forums

**Status:** A game's forum comes without its entries, and a chat about one waits for them (Build 84, docs/database-use.md, "Pages Vercel saves"). Built 2026-12-22 (Build 26; live windows, link cards and Block feedback: Build 27; the forum home: Build 62; the way back between chats: Build 28; the header's bubble, following and your chats: Build 29; one shell, a compact top and a reply box on the keyboard: Build 26b, 2026-12-23; here now, live dots, typing and name colors: Build 35, 2026-12-24; the chat home, chat icons and the wordless pencil: Build 36, 2026-12-24; the new part tinted, the button to the newest and the Draft tag: Build 38, 2026-12-24; This helped, best answers and Agree/Disagree: Build 39, 2026-12-24; pins, Save and Busy elsewhere: Build 40, 2026-12-25; search: Build 41, 2026-12-25; confetti for wins, times after gaps, one card size: Build 42, 2026-12-25; a bubble on every entry and Block, Back to the search, closest matches: Run A, 2026-12-25; small cards only in messages, one time each, less tint: Run B, 2026-12-25; the arrows on every page, Tagged goes to the tag, the avatar card on a tap only, live boxes open their chat: Build 44, 2026-12-25; pictures and videos anywhere in a post, and "#" cards that open the full card over the chat: Build 65, 2026-12-30), on Build 25's chat data (docs/chat.md, "Step 6") · **Code:**
`src/lib/forum.ts` (every rule in one place: the Workshop setting, titles, addresses, the path, Rising, empty lines;
tested in `forum.test.ts`), `src/components/forum/` (`GameForum`, `VillageForum`, `PostChat`, `ChatPath`, `parts`,
`usePosts`, `ForumShell`, `useKeyboard`, `WayLine`, and from Build 27 `ChatWindow`, `LinkCards`, `linked.ts`), the pages `/g/<game>/forum`, `/forum` and `/talk`, `e2e/forum.spec.ts`, `e2e/forum-shell.spec.ts`, `e2e/chat-links.spec.ts` (all over `e2e/forum-world.ts`) · **Data:**
`src/lib/chat-data.ts` · SQL: `20261223000000_forum_pictures.sql`, checked by
`supabase/tests/forum-pictures-check.mjs`.

## What it is

One post model, three views. A post is a chat message with a topic; its replies are the Workshop's own thread panel. Two
levels at most: a forum, then a chat.

| Forum | Address | Topics |
|---|---|---|
| A game's | `/g/<game>/forum` | All, Help, Story, Builds, Workshop (and any a moderator adds) |
| The site's | `/forum` | Your games and Rising on top, then All, General, Ideas |
| Village talk | `/talk` | All, Blocks, Ideas, Bugs |

The address says what's open (`?topic=help`, `?chat=post:12`, `&msg=15`), so Back works and anything can be shared.
`/town-hall` goes to `/forum`. Above them all is the forum home, `/forums`.

## The forum home (Build 62, 2026-12-29)

"Village chat should be the first point, but I only see it by going into something and clicking back up" (Matt). The one front door to every
chat, in place of the bubble's sheet (Build 36). **Code:** `src/components/forum/ForumsHome.tsx`, `starters.ts`, `src/lib/forum-times.ts`, the rules in
`src/lib/forum.ts` (`busyNow`, `forumOrder`) and `my-chats.ts` (`yoursFirst`) · **SQL:** none · **Tests:** `e2e/forums-home.spec.ts`, `chat-reach`, `pins`, `search`.

- **A page, at `/forums`**. From a game it's `/g/<game>/forums`: the same page with that game's bar and look around it, and its forum first. Search
  engines are told the first one. One scroll on a phone; on a computer Yours is at the left, Busy now and Forums at the right.
- **Ways in**: the bubble in every header, the Forum button in a game (the tab along the bottom, the first tile above its Pages in a computer's sidebar), the first part of every
  chat's and forum's path, "All forums" in the switcher, "Forums" on the front page. A game's forum is one tap further.
- **On top**, the search of everything (Search, below), and for those who handle them, the reports waiting.
- **Yours**: every chat you've posted in or follow. A chat with a tag you haven't read is first, then those with something new, then the rest, each the
  newest first. Path, unread count, latest words. Five show, then "Show all". Chips: All, Unread, Tagged, Saved.
  - **Tagged** (Build 44) lists the messages that tag you, not chats: where, who, the first line and when, newest first, "New" until you've read it. A tap
    opens the chat at that message, in the middle and flashed, as Saved does.
  - **Signed out**, it's one line that invites you to sign in.
- **Busy now**: the five most rising threads of every forum: the listed games', the site's and Village talk's, answered in the last 3 days (`BUSY`), or with none that lately, the last 14, with
  live dots, and "4 here now" on a forum's first one. Never one that's in Yours. Posts only, as Rising: an entry's or a Block's chat isn't in it.
- **Nothing busy**: its name is "Start a chat" (Matt, 2026-12-30), with pinned threads instead (Pins, below), each game's starters among them, one of each forum before a second of any, nearest first.
- **Titles** take a second line before they're cut.
- **Forums**: the game you came from, your games, Village talk, the site forum, then "More games", last spoken in first. Each says when that was,
  and how many are there now (signed in only: signed out the page holds no live line).
- **Back** from a chat is the same spot, chip and order. The chip and "Show all" are in the address (`?show=unread&all=1`), and a chat you just read
  keeps its place until you come anew.
- **What it reads**: your chats, the last 14 days' posts in one read, and your games. When each forum was last spoken in is one
  answer for everyone, kept 5 minutes (docs/database-use.md). Pins only when nothing is busy. It listens to at most 8 forums for who's there.
- **Yours is one question** (Build 77, slice 2; three steps before): `my_chats` says which chats, what's new and aimed at you, what each is about, its latest words and the names in
  them. Only a chat about a shared map or a sheet, or a tag of something other than an entry, is asked about after. Your saved chats are read when you open Saved.
  Chats you're only tagged in: as many as the list asks for (60), unread first and then the newest tag.
  Of everything, the 60 last spoken in, except that a chat with an unread tag or reply always gets in before one without. They're shown newest first either way.
- **When Yours is read again** (Build 77): when the bubble's number moves, a live line says something was said in a chat you follow or about you, you read something here, or
  you come back to the tab; and every 5 minutes besides. Not when the number is merely counted: that read the list twice on opening and again each minute. So a chat you
  posted in but don't follow, which no line carries, can show new words up to 5 minutes late while you watch the list (1 before).
- **Fast**: everything that isn't about you or the time is in the page's own HTML. Nothing in `ForumsHome` outside its two `<Suspense>` may read the address or
  the clock while it's first drawn, or the whole page waits for the code. Measured with `node scripts/perf-forums.mjs` (Pixel 7, 4x slower, seed in view):
  from a tap on the forum's tab (a bubble by Home from Build 89) the page is up in 0.35 s and Busy now in 0.55 s; from a cold link 0.27 s and 1.02 s, which is the code starting.
  Asking for the posts from the HTML, as a forum does, saved nothing here (tried 2026-12-29).
- **Nothing moves as it fills in** (2027-01-01): docs/app-design.md, "Nothing moves once it's drawn".
- **Taps**: 2 to any chat of yours or any busy one, from anywhere; 2 to any forum.

## One shell (Build 26b)

Matt, 2026-12-22: Village, a game and the Workshop each felt like a different place, and too much sat above the chat.

- **`ForumShell`** holds every forum and chat page: one column as wide as the top bar's own content (1152 px; Matt, 2026-12-23: 720 left a
  computer's screen empty), the page's tint behind it, no side menu. Words stop at 896 px, so a line stays readable; a post in
  a list is one row with its numbers at the right.
  A game's forum has its own layout, `src/app/g/[game]/(forum)/layout.tsx`: the app's top bar and the phone's bar along the
  bottom (`AppFrame.tsx`), without the sidebar.
- **The path and the arrows** are in the header ("On every page", below; Build 61). A list has one row under it, `ForumList`: the topics, and
  at the right who's here now, the search (Build 41) and a round "+" for a new post (in the Workshop topic it opens the Workshop's chat). It
  sticks under the header as the list scrolls.
- **A chat has no line of its own** (2026-12-30): its search and Follow (Fix, See it in the app) are at the right end of the header's strip
  (`ChatHeader` hands them to `StripTools`). In a chat over the app, whose sheet covers the header, and in the Workshop's chat it does have one, with the path and the arrows.
- **One look.** The shell sits *outside* `data-skin`, so no skin's rule reaches a message, the box or a card. A skin gives
  it its colors by `data-look` (globals.css, "The forum shell"; three more under "Alive"): `--forum-tint` (the page), `--forum-accent` (the "+", the
  topic chosen, the edge of your own messages) and `--forum-link`. Send stays yellow everywhere ("act on this"). A chat over
  the app (`DiscussionSheet`) and pop-ups opened from a chat do the same (`SkinPortal`, `plain`). Never style a chat by skin.
- **An open chat** (`ChatRoom`, `data-open-chat`) is as tall as the screen; only its messages scroll. The phone's bar and Home
  button are hidden until you leave it (hidden, not removed, so the bar keeps its place).
- **The Workshop**: on a phone its chat is an open chat like any other (`data-open-chat="phone"`), without the Workshop's title
  and Page tabs. On a computer the same chat stands beside the work, the one place a chat shares the page. A thread's path
  has "Workshop chat" in it, which goes back without leaving the page.
- **Pixels above the first post or message**, 390 px wide, before and after: a game's forum 216 and 140 (260 and 140 coming
  from the Workshop, whose name had its own row), the Village forum 332 and 189, Village talk 244 and 140, the Workshop's
  chat 269 and 100, a post 140 and 100, an entry's chat 231 and 158. The top bar is 64 of each.
  From Build 42 a phone's forum starts at 152: the line and the topics are 44 each, so a thumb can hit them.

### The reply box

- **On the keyboard.** iPhone Safari lays the keyboard over the page; Android Chrome makes the page shorter
  (`interactiveWidget` in `layout.tsx`). `useKeyboard.ts` reads `window.visualViewport` and gives an open chat exactly the
  height in view and its place (`--vv-h`, `--vv-top`), hung from the top, never the bottom. The newest message stays above the
  box (`useStickToBottom`). While it's up, what the chat is about steps aside (`.chat-top`).
- **Putting it away**: tap a message, pull the chat down to read back, or the phone's own button.
- **Five lines**, then it scrolls inside itself (a new post, eight). Enter sends on a computer, Shift+Enter starts a line; on a
  phone Enter starts a line and Send, in the box, sends.
- **The "#", "@" and "/" lists** open above the box, inside what's in view; so does a message's menu (`Popover`).
- **Typing anywhere in a game's app** hides the phone's bar, or Android would lift it onto the keyboard.
- A desktop browser has no keyboard to test with: `e2e/forum-shell.spec.ts` shrinks the visual viewport the way Safari does.
  A real iPhone and Android check comes after any change here.

## Rules

- **One chat look.** Every chat (a post, an entry's, an update's, a Block's setup) is `ThreadPanel`; the Workshop's main
  chat is `Stream`. Same rows, box, quotes and spoilers. The Staff room is the one exception (its own table).
- **The path** (`ChatPath`): Forums › Ocarina of Time › Help › the post, or Forums › Ocarina of Time › Kokiri Sword for
  an entry's chat (Build 62; it began with "Village"). Each part opens that level, the first the forum home. It's one line: the middle parts are cut short first, the last never (a long
  title takes a second line).
- **Titles.** A post is one message: its first line is the title, a blank line, then the words (`joinPost`, `splitPost`).
  A title is required, words aren't. A spoiler post hides its words; its title stays in view.
- **Workshop chats in All**: `WORKSHOP_IN_ALL` in `src/lib/forum.ts`, `'immediate'` (now) or `'after_first_reply'`. For
  a waiting update its first message counts as the reply; elsewhere the second message does. The Workshop topic always
  shows them all. `?workshop_in_all=after_first_reply` on a forum's address previews the other setting for you only.
- **A waiting update** shows as a ghost (`ghost-part`) with the vote buttons and two lines of what it changes, the same height from the first draw: the lines' place is
  held till the game's entries are in, so no row moves (`WaitingBox`'s `list`). The builder's name goes without badges, which arrive later and took a second line. "See it", or a tap on the box for its chat, has the whole change. On a phone a moderator's count of votes is in the
  chat, not here.
- **Posts stay out of the Workshop's chat**; a Workshop link to a post's message (`/workshop?msg=`) goes on to the forum.
- **Rising** (`risingScore`): (1 + 2 per reply + 1 per reaction) ÷ (1 + quiet hours ÷ 12), over the last 14 days, listed
  games only, five shown.
- **Your games**: opened on this device lately, or built for; someone new sees every game.
- **Pictures** work the same everywhere (posts, replies, poll choices). A game's go in its own folder of `chat-images`;
  the site forum's in `_site/`, Village talk's in `_talk/` (`pictureFolder`, 20261223000000_forum_pictures.sql, run
  2026-12-22). There, you and the Village moderators can delete.
- **Empty topic**: one friendly line and "Start one".
- **Taps**: a new post is 2 (New post, Post) plus typing the title; the topic is already picked. A vote on a waiting
  update from the forum is 1.

## One home per chat (Build 27)

One conversation that shows up in many places, never copies of it.

- **Its home** is `/g/<game>/forum?chat=<key>`, with the thing on top (`Subject`): the entry or the Block, or the update
  waiting for votes in the ghost look. Its vote buttons are in the chat, under the line that posted it, with the words it changes: once on the screen (Build 86). The thing links to itself in the app.
- **On the entry's card and the Block's header**, a small green bubble with its number opens the same chat as a sheet, with
  or without an update waiting ("Ways in", below).
- **In a game's All and Workshop lists it's a window** (`ChatWindow`): path, what it's about, the latest three messages, a reply box and
  a small "See in app". **The whole box opens the chat's home** (Build 44, Matt, 2026-12-24; from 2026-12-23 its picture and name
  opened the thing in the app, which is now the small link's job). What has a tap of its own keeps it: the path, a card in a message,
  the reply box, the vote buttons. A waiting update's small link says "See it". A reply writes to the one
  chat. After your own reply a window keeps its place in the list until you come back.
- **Under a message that links it, it's a small card** (Run B, 2026-12-25; until then a whole window, with its own box and Send, so a
  message held a chat in a chat). Every "#" and every chat's address gets the same card, six at most. A "#" card of an entry opens its
  full card right there, over the chat, and its arrow goes to it in the app (Build 65, "# cards open in place", below; until then the
  whole card went to the app). A Block's, a map's or a sheet's goes to the thing. The card of a chat's own address says "Chat · Units" and opens the chat. An update waiting for votes
  is a small card too: its vote buttons are where it opens. The Workshop keeps its one-line card for the first thing of its own
  game, since that chat opens beside this one.
- **One thing, one chat**: a new entry's update has `draft:<id>` until it's published, then its card's. A Block's setup
  updates talk in the Block's chat (`block:<key>`); until Build 27 each had its own beside it. They're joined where chats
  are worked out (`draftThread`, `src/lib/threads.ts`), so older messages stay where they're stored and show there. The
  database's own `chat_thread_of` doesn't know the join.

## Links are live cards (Build 27)

- **A message's link** is `/g/<game>/forum?msg=<id>` (`messagePath`), or `/forum` / `/talk` with `?chat=post:N&msg=<id>`.
  It finds the chat the message is in now, opens it there and flashes the message; with reduced motion it's outlined for
  5 seconds instead (`showInList`). The older `/workshop?msg=` links still work. Removed: "That message is no longer
  available."
- **Pasted in any chat**, a link to Village shows as what it is now: a message (author, first line, path), an entry or a
  Block (picture, name, game). Removed or hidden: "No longer available". A spoiler's words, name and picture stay hidden.
  In a window's short messages links are words, and a "#" gets its card too ("One home per chat", above). If the database can't be reached, a plain link.
- What a link points at is read when it shows and kept for 30 seconds (`linked.ts`). Those that show in the same moment are asked for together (`gather.ts`), one question
  for all the entries of a game, one for updates, one for messages, one for people. A mangled link, whose id is no id, is "No longer available" without asking: the database would refuse the others with it.
- **In a game's forum the page answers first** (Build 77, `page-offer.ts`): it came with the game's Pages, Blocks and entries, and loads the newest updates and who made them, so
  for its first 30 seconds a card about one of those asks nothing. So a card there can be as old as the page is: an entry changed or taken out in that time shows
  as the page has it, up to a minute in all. A line about a change that just went live never does: only an update that was live already is taken from the page, and when the page's entry isn't newer than what the change began from,
  the database is asked. What the page hasn't got is asked for as ever. If the entries are slower than the updates, the page answers for its Blocks, updates and people meanwhile, and an entry is asked for.
- **Copy link** is in a message's "More" menu.
- **One size** (Build 42): every link card is 68 px tall, loading, loaded or gone: 12 px corners, 10 px padding, a 44 px picture
  (`LinkCards.tsx`).

## What a pasted link says (Build 74, 2026-12-31)

A chat's link pasted in Discord or anywhere else shows that chat: its title, its forum and game, the first line and a picture.

- **What it reads**: what a signed-out visitor may see (`src/lib/chat-preview.ts`). Covered words, codes and pictures are left out of the line. A spoiler post, a
  removed message or a chat that isn't in that forum shows the forum's own title, line and picture.
- **A twin page**: `/forum/chat` (and in a game, and Village talk) is the forum with the chat's own title. Whoever only reads the page is sent there by
  `src/lib/chat-links.ts`, with the address unchanged. A person's browser never is: a title that depends on the address made every chat opened in the forum wait for the server.
  They're told apart by a header every browser sends ("Sec-Fetch-Dest"), not by a list of robots.
- **In the page's head**: some apps read only that. Next puts a per-visit title there for the apps on its list; Telegram, Mastodon, Bluesky and a few more are added in
  `next.config.ts` (`htmlLimitedBots`).
- **The picture** is drawn at `/og/page-card/…`, for chats, forums, credits, profiles and the site's own pages.
- **Tests:** `e2e/link-previews.spec.ts`, `src/lib/page-meta.test.ts`.

## Moving between chats (Build 28)

**Code:** `src/lib/chat-trail.ts` (which chats and pages came before and after, and each chat's spot), `useChatStop.ts` (saves and
restores the spot), `WayLine.tsx` (the line: its arrows, swipe and hint), `ChatHeader.tsx` (a chat's), `src/components/PageLine.tsx` (every other page's), `src/lib/chat-swipe.ts` (every threshold),
`src/lib/hints.ts` with `src/components/useHint.ts` (the shared hint), `src/lib/unsent-chat.ts` (words not sent yet),
`.ch-*` in `globals.css` · **Tests:** `e2e/chat-moves.spec.ts` and the unit tests beside each file.

- **Every jump is a step in the browser's history**: between chats and forum lists, a live window's Open, a thread opened
  in the Workshop, the chat's sheet over an entry, a picture in a chat. So the phone's back swipe, the browser's buttons
  and Alt+Left / Alt+Right all work, one step at a time. A profile or an entry's card opened from a chat is a page, so
  Back returns from it to the chat first.
- **Back returns to the exact message**: the first message in view goes back to the same place in its list, held there
  for 2.5 seconds while older messages and pictures load. A refresh does the same. It wins over the
  message in the address (`?msg=`), which only counts the first time.
- **Words in the box are kept** per chat for the tab, a window's box and the chat's own being the same words. Pictures
  and polls being written last until the page is refreshed.
- **In the header**: two arrows just left of the path, ‹ › (Build 61; at the line's right end before that). Each one's tip names the place. Always there, always as a pair, the
  one with nowhere to go faint, so neither moves. They go one stop at a time: a chat, a list or a page (until Build 44 only from chat
  to chat, past a profile or an entry in between). Steps within one chat count as one.
- **On a page load** the arrows are in their places before the line is drawn (`WAY_JS`), so nothing in it moves as the page
  starts. Before 2026-12-23 it pushed the path down, and a press begun just then was lost. For the same reason the Follow
  bell's room is kept from the start, and the path holds still while it's pressed, even before the app has started
  (`src/lib/pressed.ts`): a post's title arriving squeezed its parts under the finger.
- **The swipe**, on the header only: right goes back, left goes forward. 56 px at any speed, or 28 px if it's quick (0.5 px a
  ms); mostly sideways (upright travel at most half); settled as a swipe or not after 8 px; never from the outer 30 px of the
  screen, which are the phone's own.
- **The hint**: after a jump into a chat, 2 seconds without a touch or key, the header nudges 8 px and the back arrow shows clearly,
  on the Home button's timing (`HOME_MOTION.idleHintMs`). At most 3 times, never again after a swipe or a tap on an arrow,
  remembered on the device and, signed in, on the account (user metadata `hints`). Reduced motion: only the arrow brightens.
- **Older browsers** (iPhones before iOS 26.2) don't name their history steps: there the arrows are one plain step
  back or forward.

### On every page (Build 44; two slim sticky rows from 2026-12-30)

"Calm and compact, and you always know where you are with no effort" (Matt). A phone app on the home screen has no browser buttons either.
**Code:** `TopBar` (`src/components/Logo.tsx`), `src/components/PageLine.tsx` (the path), `src/components/forum/StripTools.tsx` (an open chat's buttons on the strip),
`src/components/forum/header-path.ts` (a forum tells the header which chat is open), `.bar-*` and `.path-strip` in `globals.css` · **Tests:** `e2e/header.spec.ts`.

- **The ink bar**, 48 px on a phone and 52 on a computer: the logo with its word and bubble, then the Workshop's hammer (docs/workshop.md), the bell and you.
- **On computers the bar comes down behind the logo** (Matt, 2026-12-30; from 1024 px): the 92 by 74 px mark and the word, level with its house, are one piece
  on the dark, and the path's strip starts after a slanted end. The header is as tall as before. The strip's ground is `.path-strip::before`, cut to
  the slant, so what shows is the bar's own material: ink, Pixel's plank (cut in steps, with its dark edge), Fantasy's night (its gold rule goes down the slant).
  A skin sets `--ground` and `--ground-edge`. The front page has no strip: the same shape hangs from its bar, unseen on the stage and there once the page scrolls.
- **The path's strip** under it, 32 and 30 px, light (Matt, 2026-12-30: the path in the bar felt "too crowded"; "I had expected this to sit below the black
  strip"): ‹ ›, the path on one line, and in an open chat its Search and Follow. Both always on screen, 80 to 82 px in all (Pixel 4 more). The one row before was 64
  and an open chat's own line 36 to 44 more; the two rows before that, 100 to 112. Its buttons still take a 44 px tap: the room reaches over and under the strip.
- **The path**: Village › the game › the page. Without room it folds a step at a time into "…", which opens the whole of it: first the middle, then "Village"
  or "Forums", then the game's name. The page's own name goes last, and pressing
  it goes back to the page's top: past a screen and a half down, an arrow beside it says so (2026-12-31; not in a forum or a chat, whose list scrolls by itself). The front page has nowhere above it, so no strip: its arrows are in the bar.
- **The game's name** is a plain link to the game's home. Your other games, the Look and the Home button's side are in the Home button's menu (docs/home-button.md).
- **In a forum or a chat** (Build 62) the path is the forums' own: Forums › Ocarina of Time › Help › the post. "Forums" is the forum home.
- **A forum's name** opens the forum switcher (`src/components/ForumMenu.tsx`): this forum's own list, up to five of your games' forums, Village talk and the site
  forum, to jump across without going up. Under them, all forums, and the game's app. From a chat or a topic
  the name goes up to the forum, and the arrow beside it opens the list; a path folded to its end has no arrow.
- **In a forum the game's name always shows, whole** (Matt, 2026-12-30): "… › Fortune's Weave › Whose path d…". The chat's title is what's cut. A chat over the
  app leaves out "Forums ›" on a phone for the same reason. The one exception is the Workshop's own line on a phone: four buttons leave the path 136 px.
- **At 320 px** nothing overlaps: the logo is smaller and the path folds.
- **The Workshop's chat on a phone** has its own line with the path and arrows, so the strip steps aside: never three rows.

- **Every page is a stop**, by its address and named as in its path ("Back to Units"). A page still loading isn't one until it knows
  its name. A chat's sheet over a page is a stop of its own; closed, the page is where it was and the chat is ahead.
- **One pair of arrows on a screen**: the header's. Only a chat's sheet over the app, which covers the header, has its own.
- **`TopBar` draws it** (`at`: the page's name and game), so a new page has it by itself.
- **Not there**: `/embed` and `/lab`.
- The "‹ Back to …" pill is gone (Build 61): the arrow lands on the exact spot too.
- **Tests:** `e2e/chat-follow-ups.spec.ts`.

## Pictures in a chat (2026-12-23)

- **One picture** is exactly as wide as it is, never in a box across the chat: its own shape, no frame but a hairline inside
  the edge, at most 576 px wide and 448 px tall (352 on a phone), never blown up. Its room is kept while it loads. One more
  than 2.4 times as tall as it's wide is cut to fit and opens in full.
- **Two to four** are one tile with one outline.
- **Placed among the words** (Build 65), a picture is as wide as the words at most: "Media anywhere in a post", below.
- The chat asks for a copy shrunk to that size (`shrunk`, Next's optimizer), then the picture itself if that fails. Tapping
  opens the full one. GIFs are never shrunk: they'd stop moving. **Code:** `chat/Picture.tsx`, `.chat-picture*` in `globals.css`.

## # cards open in place (Build 65, 2026-12-30)

"Tapping one should open the full card right there, as a sheet over the chat, with an arrow on the right of the small card to jump
to its page" (Matt, Dec 29). **Code:** `src/components/forum/card-sheet.tsx` (the tap, and its step in history), `CardSheet.tsx` (the card, loaded
on the first tap), `ThingCard` and `ThingWord` in `LinkCards.tsx`, `ThingTag` in `Chat.tsx`, `src/components/usePullDown.ts` with
`src/lib/pull-down.ts` (the swipe down, every number in one place) · **SQL:** none · **Tests:** `e2e/posts.spec.ts`, `src/lib/pull-down.test.ts`.

- **A tap on an entry's small card** opens the entry's full card over the chat: the very card the app opens (Build 48's, `EntryPanel`), with its
  pencil, its chat bubble, Share and the arrows through its Block. Fix works there as it does in the app.
- **The arrow at the card's right end**, 44 px wide, goes to the entry in the app. It's a page, so Back returns to the chat at the same message.
- **Closing**: Back, the X, Escape, a tap beside it, or on a phone a swipe down from where the card's words are at their top (96 px, or a quick
  36). It follows the finger and goes back if let go early. Not while the card is being edited. The chat is exactly where it was.
- **"#Name" in the words** does the same as the card, so it works where there are no cards: a live window's short messages, the Workshop's chat.
  With Ctrl, Shift or a middle click it's still a link to the app, for a new tab.
- **Where**: every chat, the forum's lists (a win's card, a window's messages), a chat over the app. The front page's feed draws the card of what a
  post points at (Build 90, docs/home.md, "What a post holds"); a name in its words is plain text there.
- **Not entries**: a Block, an update waiting for votes, a player's map or sheet and a chat's own address have no card to open. They go
  where they went. **Nor a guide**, or a step of one: a guide is a page to read, with its own bar for its steps, so its card and name open the guide.
- **Its look** is the game's own on this device (Pixel in a game set to Pixel): it's the app's card. The chat under it keeps the one chat look.
- **Loaded on the first tap**, and fetched ahead as the pointer or a finger lands on the card, so a forum page still doesn't bring the entry
  card with it ("Fast to open", below).
- **Escape** inside the card closes the card only. The card is drawn elsewhere on the page, but React hands its keys to the chat that opened
  it, where Escape means "leave this chat": the sheet marks it as dealt with.
- **Taps**: 1 to the full card, 1 to the page; a fix from a chat is 3 (card, pencil, Post).

## Media anywhere in a post (Build 65, 2026-12-30)

"I want players to have that control so they make value-added posts, like an answer with a picture at each step" (Matt, Dec 29). **Code:**
`src/lib/post-media.ts` (the codes, the order, and every rule for placing and moving, tested in `post-media.test.ts`), in
`src/app/g/[game]/workshop/chat/`: `PostFlow.tsx` (a message drawn in order), `PostVideo.tsx` and `video-details.ts` (a video's card),
`BoxMedia.tsx` (the rows in the box, and dragging them), `Composer` and `Message` in `Chat.tsx`; `.post-*` and `.box-*` in `globals.css` ·
**SQL:** none · **Tests:** `e2e/posts.spec.ts`; speed: `e2e/posts-speed.spec.ts`.

- **How it's stored: nothing new in the database.** A message's words are still plain text, and its pictures are still its `attachments`.
  Where one sits is a small code on a line of its own in the words, as "#" and "@" are: `<pic:2>` is the message's second picture,
  `<yt:dQw4w9WgXcQ:90>` a YouTube video from 1:30. Anything that reads a message as plain words (a list's preview, a quote, search, Copy
  text) goes through `splitRefs`, which leaves pictures out and writes a video as its address.
- **Old posts are untouched.** A message without codes is drawn by the same code as before: pictures under the words, one at its own
  shape, several as a tile. Pixel for pixel the same before and after, in Clean and Pixel, at 390 px and on a computer.
- **A quick picture is still the old way.** Pictures that all come after the last word are sent attached, with no code. One picture with
  words under it, and every picture in the message is placed.
- **In the box**, a picture goes under the line the cursor is on, as a small row between the words. The words are then several runs, each a
  plain text field; "#", "@", Enter and the rest work in whichever has the cursor. After a line with words the cursor moves under the
  picture, for the next step; in an empty box it stays above, so words then a picture reads as it always has.
- **Moving**: drag a row with a mouse; on a phone press and hold it (450 ms, the messages' own hold), then drag. A line shows where it will
  land: between any two lines someone typed, never inside a line that only wraps. Its handle takes the up and down arrow keys. **×** takes it out.
- **A YouTube link pasted on a line of its own** becomes a video row, once the village knows it can be played (`/api/videos/lookup`, Build
  56: asked of YouTube once, saved, 30 new ones an hour each). A wrong, private or blocked one stays a link and says why. A link pasted
  into the middle of a line is just words. One the village has never saved, typed by hand or in an old post, is a link with its picture, as before.
- **In the post** a picture is whole, at its own shape, as wide as the words when it's that big (896 px), never blown up, and never taller
  than 70% of the screen. A tap opens it over the screen with pinch, double tap and drag (the entries' own viewer, Build 53), and Back
  closes it. A video has its creator's bar with Subscribe and plays right there in the site's one player (docs/blocks/videos.md), so
  starting another anywhere stops it.
- **Limits are as they were**: 4 pictures a message, 5 MB each, 50 a day; and 4 videos. A poll still has no pictures.
- **A concern** blurs a placed picture as any other (one stylesheet, by its address), says "Under review" over it, and it doesn't open.
  "Report a concern" is in the message's menu and in the viewer.
- **A spoiler** covers the whole post, placed pictures and videos too. In the box the rows are blurred while the switch is on.
- **Changing a sent post**: its pictures and videos come back as rows where they are. They can be moved; a video can be taken out; a picture
  can't be taken off or added, since a sent message's pictures can't change. One moved out of its order is placed by the number it has.
- **With the keyboard up** (Build 26b) the runs and rows scroll together inside the box, at most 38% of what's in view, and the line being
  typed stays in sight.
- **Fast**: placed pictures are asked for as they come into view, in a copy the size they're drawn (400 px wide on a phone, 896 on a
  computer). Measured with `posts-speed.spec.ts` (Pixel 7, 4x slower, a real build): a thread
  with ten pictures placed among its words opens in 1.16 s from its link and 0.29 s from a tap in the list; the same ten attached under the
  words, 1.14 s and 0.28 s (1 to 2% apart; medians of 9), and the build before this one 1.13 s and 0.27 s at its best. Six of the ten are
  asked for as it opens, the rest as they scroll into view; attached, all ten are.
- **Only its own code**: the picture viewer and the video card are loaded when a message needs them.
- **Taps**: a picture at a step is 2 (the button, the picture) and 1 more to go on typing under it only when the box was empty; moving one is a drag.

## Fast to open (2026-12-23)

- **Kept as last seen** (`src/lib/chat-kept.ts`): a chat or list seen before is on screen in the first frame, and the
  database's answer brings it up to date. For the page, and on the device for a week (24 at most). Never removed messages, never
  your own votes. A message removed since can show for the moment until the answer is in.
- **Read ahead** (`warmPosts`): the ten posts at the top of a list, in one read (their reactions and poll votes come with them, Build 77) once the list is in and the page is quiet, and any post the
  pointer is on. Not with the phone's data saver on.
- **Asked early** (`src/lib/early-chat.ts`): on a page load the HTML itself asks for the open post's messages, or the forum's
  list (`forum_list`), while the code is still on its way. It's an async module script, first in the shell: a plain one waits for the
  stylesheets (about 140 ms on the live site, 2026-12-24). The script and the app must ask the same question: `early-chat.test.ts`. Change
  what a chat reads there, not in `useWorkshop`.
- **Asked once** (`src/lib/supabase/shared-fetch.ts`): the same read twice within 100 ms is one.
- **Only its own code** (2026-12-24): a forum page doesn't bring the entry card, the entry editor or the maps. The small parts it
  shares with them have files of their own (`EntryIcon.tsx`, `ChangeList.tsx`): import those, never `EntryPanel` or `EntryForm`,
  from chat code. What a Draft changed (`DraftChanges`) and the inbox bell load when shown. A quarter less code to
  download: 475 to 356 KB; a fresh link on a slowed phone with 4G 1086 to 952 ms.
- **Words first**: a chat is ready once its messages are in; reactions, votes and reports fill in.
- **Measured** with `node scripts/perf-chat.mjs`, old and new builds on the same computer, in ms:
  reopening a chat 136 → 13; opening one from the list 203 → 29; opening its link again 180 → 55; its link in a fresh browser
  468 → 253; the list 552 → 275; its picture 694 → 260 (74 KB → 17). On a slowed computer (4x, like a phone): reopening
  170 → 62, from the list 324 → 150, a fresh link 863 → 690. What's left on a fresh link is the page's own code arriving.
- **Tests:** `e2e/chat-fast.spec.ts`.

## Fewer trips (Build 77, 2026-12-31)

Signed in, a forum asked the database many small things one after the other, and the last had to come before the page was still. Each is asked once now, together with whatever
else is wanted at that moment. **Code:** `src/lib/asked-user.ts`, `gather.ts`, `page-offer.ts`, `src/components/inbox/unread.ts` and what's named below · **SQL:** `20270130000000_forum_list.sql` (slice 2; `supabase/tests/forum-list-check.mjs`) · **Tests:**
`e2e/database-use.spec.ts` (under 20 questions for a game's forum and under 15 for the forum home, and what may add to that, "who am I" once, none twice), a unit test beside each · **Count them:**
`node scripts/perf-forum-trips.mjs` against a built copy.

- **Who you are** is asked once; wins, the header and the page share the answer ("Wins").
- **A line's card, its people and its names** come from the page itself when it has them, else in one question of each kind ("Links are live cards").
- **A forum's list is one question** (slice 2): `forum_list`, with each post's topic, replies, last speaker, reactions, pin and best answer, the forum's topics, and the names of
  entries it tags. The same for everyone who may read the forum, so it holds nothing about you. Reply counts are whole now: the old reads counted only the replies they had loaded.
- **Yours** is one question too ("The forum home").
- **A new device's first page** reads the Workshop's chats once (docs/database-use.md, rule 5). A moderator's reads them twice: only the database says they are one.
- **Votes on posts** are a second question: they're private, so only `chat_vote_counts` may count them. They're asked for as soon as the list is in, beside the reading ahead.
- **The Workshop's chats** bring their reactions and poll votes, and its Drafts bring your own vote (slice 2). A forum's list shows no reports and no Saved marks, so neither is asked for until a chat opens.
- **Whether you build the game** is remembered on the device for a day once it's yes (`src/components/work.ts`).
- **Busy elsewhere** is read when it's near ("Quiet forums").
- **Live lines** are as they were, but for one fewer under a quiet forum. Signed out, a game's list has none, and reads no chat ahead (Build 91, docs/database-use.md, "Signed out").

**Before and after** (2026-12-31, the local database, signed in as fennel, a phone 4x slower with 150 ms a trip; the middle of 3 runs):

| | Questions | Rounds | First list | Last answer | Live lines |
|---|---|---|---|---|---|
| A game's forum | 56 → 28 | 8 → 5 | 1.13 → 1.08 s | 1.99 → 1.40 s | 7 → 5 |
| The same, a new device | 56 → 28 | 10 → 7 | 1.50 → 1.49 s | 2.32 → 1.79 s | 7 → 5 |
| The forum home | 28 → 22 | 5 → 4 | 1.07 → 0.90 s | 1.23 → 1.06 s | 3 |
| The same, a new device | 28 → 22 | 6 → 4 | 1.45 → 1.26 s | 1.59 → 1.42 s | 3 |

**Slice 2** (2027-01-01, the same way, measured again before and after):

| | Questions | Rounds | First list | Last answer | Read |
|---|---|---|---|---|---|
| A game's forum | 28 → 20 | 5 → 4 | 1.35 → 0.93 s | 1.68 → 1.42 s | 62 → 41 KB |
| The same, a new device | 28 → 20 | 7 → 6 | 1.50 → 1.29 s | 1.82 → 1.80 s | 76 → 41 KB |
| The forum home | 21 → 14 | 4 → 4 | 0.84 → 0.70 s | 0.90 → 0.92 s | 40 → 22 KB |
| The same, a new device | 21 → 14 | 4 → 4 | 1.12 → 1.03 s | 1.15 → 1.26 s | 40 → 22 KB |

A game's forum asks 19 by itself. The 20th here is a line about an entry that was removed since, which the page can't know: each line about something the page doesn't have (that, or a
comment on a post) may ask one more. The last round on both pages is the reading ahead, which waits for a quiet moment on purpose and nobody waits for. A home with nothing busy asks one more,
for its starters, and a forum so short that "Busy elsewhere" is on screen at once 2 more.

## Always in reach (Build 29)

**Code:** `src/lib/chat-bubble.ts` (the bubble's settings and timings), `src/lib/my-chats.ts` (the list's rules),
`src/components/chat/` (`ChatBubble`, `your-chats`, `badge`, `useReading`, `FollowButton`, `people`), `.chat-bubble*` in
`globals.css` and `fantasy.css` · **Tests:** `e2e/chat-reach.spec.ts`, `src/lib/chat-bubble.test.ts` · **SQL:** none (Build 25's).

- **The bubble**: the way to the forum home (above; Build 62). Small, green, just right of the "e" of the logo in every header and skin (Matt, 2026-12-30). Its own 44 px link beside the
  logo's link, so a tap on it never goes home.
- **On a phone in a game** (Build 61; its place from Build 89) the bubble is down by the Home button instead, in a lobe of Home's outline, the same spot on every
  Page, with its number (docs/home-button.md, "The Forum bubble"), and opens the same page. The bubble is in the header on every phone page without that bar: the site's own pages, the Workshop, and an open chat.
- **Idle**: a gentle grow or shrink of 3 to 7%, every 20 to 40 seconds. One setting, `BUBBLE_IDLE`: `'always'` (Matt's idea,
  the default for now) or `'when_new'` (only while the number shows). None under reduced motion. The first visit's hint is
  one clear pop, after 2 seconds without a touch, with the shared hint helper; it shows once.
- **The number** counts only what's aimed at you: tags, direct replies, and new posts in chats you follow, since you last
  read them. Never general forum talk. 99+ at most. Live, with a count every minute in case the live line drops (docs/database-use.md).
- **Reading** a message is having it on screen. That moves your read mark and clears its part of the number. Where a chat
  opens: "Reading", below.
- **Follow / Following** is in each chat's header, one tap. A chat you start is followed by itself; nothing else is.
- **@** alone offers the mods first (docs/staff.md, "Calling the mods"), then the people in the chat, then others.
- **Known gap**: posting moves your read mark in the database, which then skips clearing an older tag above it. The site
  reads the chat before it posts to avoid this; a tag that still slips through clears on a later read.

## Reading (Build 38, 2026-12-24)

"Knowing where you are and how to get where you want with minimal mental load" (Matt). **Code:** `src/lib/new-part.ts` (every
number and rule, `NEW_PART`), `src/components/chat/useReading.ts` (does it), `new-rows.ts` (the tint), `JumpButton.tsx`,
`src/lib/read-marks.ts`, "The new part" in `globals.css` · **SQL:** none (Build 25's read marks) · **Tests:**
`e2e/reading.spec.ts`, `src/lib/new-part.test.ts`.

- **Where a chat opens**: at its first new message, with up to 3 before it and never lower than 40% down the list. Nothing new:
  the newest. New is what the unread count counts: other people's messages after your read mark.
- **Never opened**: a post starts at its question, and so does an entry's or a Block's chat. The Workshop's main chat, which has
  no question, starts at its newest with nothing tinted.
- **What wins over that**: going Back (where you left it), a message's own link, and a scroll or key of yours while it loads.
  From Yours, a chat you were only tagged in opens at the tag. "Reply…" on the home's cards opens at the newest (docs/home.md).
- **The tint**: each new message lies on a wash of the look's accent (20%), and loses it once it's been on screen for 1 second,
  fading over 0.6. A hidden tab doesn't count. One that arrives while you're there is tinted the same way. In a chat never
  opened nothing is tinted but what comes in while you're there (`newSince`; Run B, 2026-12-25: all of it used to be, and a page all
  in yellow points at nothing).
- **"New"** sits above the first new message until you leave the chat. Not on a first visit: there's nothing to divide. If
  something comes in while you're further up or in another tab, it goes above that.
- **The button** hangs over the messages' bottom edge, so it's above the box and the keyboard. "↓ 12 new" counts new messages still
  below the screen (99+ at most) in the accent; with none below, a plain ↓ once you're a whole screen up. Pressing it leaves the
  keyboard as it was. What it skips stays tinted, though the chat counts as read to the newest message seen, as it always has.
- **Lists** keep bold and the count. No tinted rows.
- **Unsent**: a chat with something unsent in its box shows an "Unsent" tag in Yours (the forum home) in place of its last line, until it's sent or
  cleared. Kept for the tab, as the words are. (Matt's word here: elsewhere "Draft" means a sent suggestion.) A chat you've never
  posted in or followed isn't in Yours, so its unsent words don't show there.
- **In its place at once**: this device keeps the last read message of 200 chats, so a chat is placed before the database answers.
  Signed out, that's the only mark: the question the first time, where you left off after that.
- **Reduced motion**: the tint goes in one step, and the button jumps.
- **Taps**: 0 to what's new, 1 to the newest.

## Ways in (Build 36, 2026-12-24)

"Getting to the chat and in and out of it feels a little sloppy" (Matt). **Code:** `src/components/app/Talk.tsx` (the icon, the
menu, the sheet and the hint), `talk-counts.ts` beside it (every count on the page in one question), `chat/BubbleArt.tsx` (the
one bubble shape), `.talk-icon` in `globals.css` · **SQL:** none · **Tests:** `e2e/ways-in.spec.ts`.

- **The icon**: the header's bubble, small, with its number of messages. Nobody has spoken yet: the same bubble as a gray outline with
  no number, "Start a chat" (2026-12-25; before, nothing showed, and 919 of 926 live entries had no way in but a hold). On an entry's card it's left
  of the pencil (a profile, an entry's sheet, a Timeline's step, a guide), and in a Block's header left of Share. The same icon
  serves an update open on the card; "Discussion (4)" and "Discuss" are gone. Lists and grids of entries have none.
- **It never looks like the pencil**: a green bubble with ink beside it and nothing around it, against a yellow disc, in every skin.
- **A Block's number** counts its setups' older messages too, as its chat shows them.
- **Press and hold** (`useHold`, the messages' own; a right-click on a computer) opens a small menu: "Start a chat" (or
  "Discussion (4)"), Fix or Add, Share. The last two press the card's own buttons. Hold an entry's card anywhere but on a
  button or link; for a Block, hold its name. So on a phone, words on a card can't be picked by holding them.

- **The hint**: 2.5 seconds without a touch after an entry's icon comes into view, it bounces once (`TALK_HINT`). Twice at
  most, never after a tap, one icon at a time, none under reduced motion. The outline never bounces.
- **Taps**: 1 to any entry's or Block's chat, or to start it.
- **From elsewhere on the card** (Build 82b, 2026-12-31): "Ask the staff" about a video a moderator took down opens the entry's chat with a note already in its box
  (`src/lib/open-talk.ts`; docs/blocks/videos.md, "Adding one back").

## Press and hold (Build 30)

A message's menu (react, Reply, Save, Copy link, Copy text, Report, and Edit and Remove on your own; Pin for those who may) is the same in every forum and
Workshop chat: `docs/chat.md`, "Step 7".

## # and / (Build 31)

`#` in any box picks a Block or entry from any game; `/` presses the chat's own buttons: `docs/chat.md`, "Step 8".
`?new=1` on a forum's address opens it with a new post started, on the `?topic=` given.

## System lines (Build 32)

The Village's own lines in a game's All: a comment getting attention, or something that went live and who built it.
**Code:** `src/lib/forum-lines.ts` (the words), `ForumLine.tsx`, `.forum-line` in `globals.css` · **SQL:**
`20261225000000_forum_lines.sql`, checked by `supabase/tests/forum-lines-check.mjs` · **Tests:** `e2e/forum-lines.spec.ts`.

- **Every threshold and limit** is in one database function, `forum_line_rules()`; change a number there and nowhere else.
- **Busy comment**: 5 reactions from 3 different people, its author's own not counted, in any of the game's chats. Once per
  message, ever. It shows with the message's live card.
- **Win**: an update goes live (an entry, a fix, a setup, a new Page or Block; not removals or game settings). It says what
  changed when it's one part ("Anna's growths went live"), names its builders from `draft_credits` with links, and shows
  the entry's live card. A batch makes one line, with its Block's card. Only authors are in `draft_credits` today, so a win
  names one builder until something credits the others.
- **Milestone**: 100, 250, 500, 1000, 2500, 5000, 10000 and 25000 live entries, once each. Ones already passed when this
  was added are never celebrated.
- **Limits**: 3 lines a game in any 24 hours, all kinds together. Those that don't fit wait, wins and milestones before busy
  comments, and a timer (`village-forum-lines`, every 10 minutes) posts them as room opens. After 2 days they're dropped.
- **Where**: only in All. Never in a topic, the Workshop, your chats or the number on the bubble: each line has a thread key
  of its own (`line:<id>`) that only the database can write. They can be reacted to, not replied to.
- A line whose comment or entry has been removed doesn't show, not even for a moment: the list waits to hear about its lines (1.2 s at most). A spoiler entry isn't named.

## Avatar card (Build 33; on a tap only from Build 44)

Tap a name or an avatar and a small card slides out of the avatar: what they've built. In every forum and Workshop chat. **Code:** `src/lib/avatar-card.ts` (the settings and the words),
`src/components/chat/card-out.ts` (which one is out), `AvatarCard.tsx` beside it, `/api/highlights`, `.avatar-card` in `globals.css` ·
**SQL:** none (Build 7's `builder_credit`) · **Tests:** `e2e/avatar-card.spec.ts`, `src/lib/avatar-card.test.ts`.

- **Only on a tap** or click of a name or an avatar, yours too ("You"). Until Build 44 it also came out by itself after 4 still seconds;
  it covered what Matt was reading (2026-12-24). One card at a time on the whole page.
- **It slides back** after 4 seconds, on a second tap, or when its message moves, a key is pressed or something else is tapped. It waits while the mouse or keyboard is on it.
- **What it says**, three at most: what's live ("12 entries live in Ocarina of Time"), the Founding Builder number or
  Founder, the building title; with room left, fixes live, then credit from others. Never posts or votes.
- **Whose work**: `CARD_CREDIT`, `'here'` (a game's chats count that game, elsewhere everything) or `'overall'`.
- **Left out on purpose**: a title's Keeper stars (one per 25 changes: a tally) and its first half ("Seasoned", which counts
  weeks with a chat message).
- **A tap on the card** opens their profile as a page, so Back returns to the message. With nothing built yet it says "See their profile" (yours: "See
  your profile").
- **Reduced motion**: it opens in place. **Screen readers**: the avatar's name has the highlights.
- Timings: `AVATAR_CARD` (4 s out, 240 ms each way). **Taps**: 1 to the card, 2 to the profile.

## Alive (Build 35, 2026-12-24)

"Feeling alive is a major goal and most important takeaway" (Matt). **Code:** `src/lib/forum-live.ts` (every number, `LIVE`,
and the rules), `src/components/forum/here.ts` and `LiveDot.tsx`, `src/components/chat/typing.ts`, `TypingLine.tsx` and
`live-table.ts`, "Alive" in `globals.css` · **SQL:** none · **Tests:** `e2e/forum-live.spec.ts` (over `e2e/live-line.ts`, a
stand-in live line several browsers share), `src/lib/forum-live.test.ts`, `avatar-card.test.ts`.

- **Here now**: "12 here now" on a forum list's top line, from 3 people; below that, nothing. Signed out, a game's list neither shows it nor counts you in (Build 91): only a chat does. Otherwise it counts browsers with the forum
  or any chat of it on screen (the Workshop's chat and an entry's Discussion included), signed in or not. Someone who leaves or
  hides the tab counts for 2 minutes more. One presence line per forum (`here:<game>`, `here:_site`, `here:_talk`), joined by
  `ChatHeader`, which every chat and list has. All that's sent is a random name for the browser: two tabs are one person, a
  phone and a computer are two. You see who has left only since you arrived, so two people's numbers can differ for 2 minutes.
- **Live dots**: beside the last-active time of a post, or of a chat's window in a list, whose newest message is under 5 minutes
  old. The game's Forum button has one for 10 minutes after the forum's last message (Build 61; `LIVE.tabMs`, read on entry and every 2 minutes; on the forum itself, from its own chats). It pulses for the first minute.
- **Typing**: "DekuNutDealer is typing…" or "2 people are typing…", just above an open chat's box. A broadcast on the chat's
  signal line (below), at most every 2 seconds; cleared 4 seconds after the last key, when the box is emptied, or on send (6
  seconds after the last word from someone whose connection dropped). It carries an id and the chat, never a name or words:
  the name is looked up. Only signed-in people send it. Never in lists or windows.
- **Signal lines** (`src/lib/live-signals.ts`, `20261231300000_safety_gaps.sql`): "typing", "read again" (`refresh`, after a
  moderator hides something) and "a vote moved" (`votes`) go on a private line beside the chat's own, `signals:<its line>`.
  Everyone may listen; only someone signed in and not muted everywhere may send. Each browser reads everything again at most
  every 5 seconds and Drafts every 3, however many signals come. A signed-in player could still pretend that someone else is
  typing. "Here now" stays a public line, because visitors count too; it carries only random names, so its number can be faked.
- **After a sleep** (2027-01-01, `src/lib/catch-up.ts`): a line brings nothing of what was said while it was down. So chats, forum lists, votes, the Workshop, its
  questions, the Staff Room's chat and your notices read again, once, when the line comes back, when the network does, or when the page is seen again after 30 seconds or more. Never
  while the line is up and the page in sight; a hidden tab waits until it's seen. Anything new that follows a line gives `catchUp(read).heard` to its `subscribe`.
- **Name colors** in messages and on the avatar card: moderators one, builders (an entry live in this game; outside a game,
  in any) another. Three colors in the skin's set: `--forum-live`, `--forum-moderator`, `--forum-builder`. Who's who comes from
  `builder_credit`, by `/api/highlights`; the Founder counts as a moderator.
  **Known gap**: a moderator with no credit in that game isn't in it, and `moderators` can only be read for yourself, so their
  name stays plain. Fixing it needs a small database function.
- **Honest numbers**: seed accounts can't sign in, and a typing note in a seed account's name is ignored. A browser driven by a
  program (our own tests on the live site, crawlers: `navigator.webdriver`) never joins or types.
- **Reduced motion**: dots stay still, and the typing line opens at once.

## Votes (Build 39, 2026-12-24)

What a topic is for decides what its posts get: Help is for answers, Story, Builds and ideas are for opinions. **Code:**
`src/lib/forum-votes.ts` (words and sums), `usePostVotes.ts` and `PostVotes.tsx` in `src/components/forum/`, `PinnedAnswer` and
`Message` in `Chat.tsx` · **SQL:** `20261231200000_answers_and_votes.sql`, checked by `supabase/tests/answers-check.mjs` ·
**Tests:** `e2e/answers.spec.ts`, `src/lib/forum-votes.test.ts`.

- **Where the settings are**, all in the database: which topics are for what is `chat_topics.kind` (`help`: a game's Help;
  `opinion`: a game's Story and Builds, the site's Ideas, Village talk's Blocks and Ideas; empty: neither). How many votes show
  the bar is `forum_vote_rules()` (5).
- **This helped**, under every reply in a Help post but your own: one per person, a second tap takes it back. A small count, never
  a score, and nothing votes a reply down. Your own says "Helped 3 people".
- **Best answer**: the asker or a moderator, from the reply's press-and-hold menu, one a post. It shows right under the question
  with "See it in the chat"; the reply stays where it was said, with the label by its name. When it's the first reply it's
  already there, so it's only labeled. The post says "Answered" in lists. The same menu takes it off.
- **Agree and Disagree**, under the post itself, never on replies. One vote each: the other side moves it, the same side takes it
  back. The thin bar has no numbers; a tap (or the mouse over it) says "12 agree · 5 disagree". It's hidden until you've voted or 5
  have, and the database doesn't send the split before that. In Visitor view your own vote doesn't count for that (`asVisitorSees`). In lists it's a small bar. A poll has no Agree or Disagree: it
  asks its own question. **A post whose title ends in a question mark has none either** (`asksForWords`; Matt, 2026-12-30): "Who's the one unit you'd never
  bench?" wants words, not a verdict. That's every starter thread. Votes it already had are kept in the database, only not shown.
- **Votes are private**: you can read only your own; everyone else gets counts (`chat_vote_counts`).
- **Credit**: a reply in a game's Help that someone else said helped, or the asker or a moderator marked best, is one helpful answer
  for its author, however many taps it has (`helpful` in `builder_credit`; docs/rewards.md).
- **Live**: a browser that votes tells the others reading that post to read the counts again, at most every 3 seconds (its own
  line, `votes:<post>`; it carries nothing).
- **Later: a best answer into a Draft in one tap.** It would be one more item beside "Best answer" in `Message`'s menu (`Chat.tsx`)
  and a button on `PinnedAnswer`, for the reply's author and builders, opening the entry form with the reply's words and
  its link as the source. The answerer should be credited (`draft_credits`), and it still needs the author's yes.
- **Taps**: 1 for This helped, Agree or Disagree; a hold and 1 for the best answer.

## Pins (Build 40, 2026-12-25)

**Code:** `src/components/forum/usePins.ts`, `pinnedFirst` in `src/lib/forum.ts`, the menu in `Message` (`Chat.tsx`) · **SQL:**
`20261231400000_pins_and_saves.sql` (run 2026-12-25), checked by `supabase/tests/pins-check.mjs` · **Tests:** `e2e/pins.spec.ts`.

- **Who**: a game's moderators in their game; Village-wide moderators and the Founder everywhere; and a game's **top builders**: the
  top 5 on its Builders page (same credit, same order; level with the fifth counts) with at least 10 entries and fixes live.
  The numbers, and the 3 pins a forum, are one line in the database: `forum_pin_rules()`. The site repeats none of them.
- **How**: "Pin to the top" in the post's own press-and-hold menu; "Unpin" there takes it off. With 3 up, the menu asks which to
  replace. Anyone who may pin may unpin or replace any pin. Never on a reply.
- **Where**: on top of All and of the post's topic, the newest pin first, with a small pin by the topic's name and nothing else
  different. However old, a pinned post is in the list.
- **Starters**: each game's three starter threads (Build 37b) are its first pins. **One nobody has answered is a prompt, not a pin** (2026-12-31,
  `isPrompt`): under everything people have said, with no pin on it, at most two under All and each in its own topic. The first answer makes it a
  pinned post like any other, and a pin someone made always leads. The forum home offers pinned threads while nothing is busy. An unpinned one is never posted again. After
  rerunning `20261231000000_starter_threads.sql` for a new game, rerun `20261231400000_pins_and_saves.sql`.
- **A post hidden or taken down** loses its pin. Made-up (seed) posts can't be pinned: visitors would see a place taken by nothing.
- Others see a new pin the next time the list is read, not live.
- **Taps**: a hold and 1; 2 when one has to make room.

## Save (Build 40, 2026-12-25)

**Code:** `src/components/chat/saves.ts`, `loadSaved` in `your-chats.ts`, `Messages` in `ForumsHome.tsx` · **SQL** and **tests**: as Pins.

- **"Save"** is in every message's and post's menu, in every forum and Workshop chat (not the Staff room, nor the Village's own
  lines). It then says "Saved", and a tap takes it off.
- **The Saved chip** in Yours (the forum home): the newest saved first, each with its path and who said it, opening its chat at
  that message. The time is when you saved it. Someone with saves and no chats of their own has the chips too.
- **Private**: a table of its own, `chat_saves`, that only you can read. `chat_thread_marks` has one row a chat, so it can't say which message.
- 1000 at most, 120 changes an hour. A removed message leaves the list; a seed one goes with `seed:remove`.
- **Taps**: a hold and 1 to save; 3 back to it (the bubble, Saved, the message).

## Quiet forums (Build 40, 2026-12-25)

- A game's forum with fewer than 5 posts spoken in during the last 3 days shows **Busy elsewhere** at the end of All: up to 3 of the
  most rising threads from the site forum and other listed games, each with its path. Workshop chats don't count as posts here.
- Only threads somebody has answered, in the last 14 days. With none, there's no section. Once the forum has 5, it's gone.
- The numbers are `QUIET` in `src/lib/forum.ts`; the section is `BusyElsewhere.tsx`.
- **Read when it's near** (Build 77): once the end of the list is within 800 px of the screen, or at once when you come back to the forum. One list with one live line, only the
  threads that could show, and their chats aren't read ahead as a list's own are (a finger or pointer on one still does). It was two whole lists with their chats, for 3 rows.
  Signed out it asks nothing of its own and has no line: its posts are in the forum home's kept answer (Build 91).

## Search (Build 41, 2026-12-25)

"Discord's biggest weakness is that good answers scroll away and get asked again. Village should be the memory Discord lacks"
(Matt). **Code:** `src/lib/chat-search.ts` (every rule and the marked line), `src/components/chat/` (`SearchSheet`, `SearchButton`,
`SearchHost`, `search.ts`), `/api/things?full=1` · **SQL:** `20261231500000_search.sql` (run 2026-12-25), then
`20261231800000_closest_matches.sql` (run), both checked by `supabase/tests/search-check.mjs` · **Tests:** `e2e/search.spec.ts`, `src/lib/chat-search.test.ts`.

- **Where**: the box on top of the forum home, and the magnifying glass on the line of every forum list and chat. One sheet, a step in
  the browser's history: Back closes it (from the forum home, back to the forum home). A forum's starts on that forum; the forum
  home's on everything. Not on the Workshop's own chat or a chat over the app, which have no forum line.
- **What it finds**: every message's words (replies and entry, Block and Workshop chats too), entries and Blocks by name. Grouped as
  Chats, Entries, Blocks, five of each before "Show all" (30 messages, 20 entries and 20 Blocks at most). The place you're in first,
  then best answers, then the newest. Half a word, a plural and a missing accent still match; "how do I get goliath" looks for goliath.
  A message that names something with "#" is found by that name.
- **The closest** (2026-12-25): when no message has every word, the ones with the most of them show under "Closest chats", which says so
  and offers "ask in the forum". At least half the words have to be there, and small ones ("through", "about") don't count: "stuck in
  water temple" finds the Water Temple post, not every "water". A second question to the database (`search_chats_close`), asked
  only when the first finds nothing.
- **Back from a result** (2026-12-25) is the search as it was: words, chips, a list opened with "Show all", and how far down. No keyboard
  comes up. Back again is what the search was opened over (the forum, or the forum home), where it was. The search
  is one for the whole site (`SearchHost`, in the root layout), and keeps itself in its own step of the history.
- **Chips**: one forum or game; Answered (a best answer, or a post that has one); Has a card (a "#" in it); From someone (whoever is in
  the results). The last three ask about messages, so entries and Blocks step aside.
- **Never found**: removed messages and replies under a removed post (moderators included), made-up ones except by staff, Saved, the
  Staff room, a message's earlier words, and a game still being built unless you're in it.
- **Spoilers**: a spoiler post by its title only, never its words. Replies under it, and talk about a spoiler entry, only with that
  game's spoilers showing on this device.
- **A game's Page search asks it too** (Build 87): "Whole game", Conversations, for that game's chats (docs/app-design.md, "Page search").
- **One question a pause** (200 ms, the "#" list's own). The search function runs as its owner, because under the players' reading
  rules Postgres can't use a word index; so those rules are written out inside it, once, in `chat_search_find`. **Change who can read a chat message, and
  change `chat_search_find` too.** Rerunning `20261220100000_limits.sql` stops signed-out visitors searching: run both search SQL files again after it.
- **Two halves**: chats show as soon as they're in; entries and Blocks follow. If one half can't be reached the other still shows, and it says
  which is missing. "Nothing found" only once both have answered.
- **Nothing found**: "Ask in the forum" starts a Help post (`?new=1&title=`) with the words as its title; outside a game, a General one,
  since the site forum has no Help.
- **Taps**: 2 to a result from a forum (the glass, the result) plus typing; 3 from anywhere else.

## Seed content (Build 34)

Made-up villagers and conversations, so the forums can be judged while they're empty. **Only the Village's staff sees them**
(Matt, 2026-12-24): visitors never do. **Code:** `scripts/seed.ts`, the words in `scripts/seed/*.txt` (how to write them is on
top of `scripts/seed/build.ts`), the cast in `src/lib/seed-lines.ts` · **SQL:** `20261226000000_seed_content.sql`, checked by
`supabase/tests/seed-check.mjs` · **Tests:** `src/lib/seed-lines.test.ts`.

- **On this PC** it's in the local database already (`docs/local-database.md`): sign in as juniper to see it.
- **Commands, for the live site**: `npm run seed:live -- add` (nothing happens if it's there), `-- remove` (all of it and nothing else, with
  counts before and after), `-- counts`, `-- check` (a dry run), `-- show everyone` or `-- show me`. They need `SUPABASE_SECRET_KEY` in
  `.env.live` (never in the site's code or on Vercel). Without it: `select public.seed_remove();` in the SQL Editor.
- **What's seed**: accounts whose ids start `5eed0000-0000-4000-8000-`, all they wrote and reacted to, and what's listed in
  `seed_rows` (the follows made for Matt, the win line). They can't sign in and never make entries, drafts, votes or badges.
- **A real reply in a made-up post** is hidden when the seed is removed, never deleted.
- **System lines**: one busy comment a game, and one win, about a real update and its real builder.
- **Votes** (Build 39): some Help posts have a best answer and taps, some opinions have votes, written after a message's reactions
  (`helped4 best`, `agree9 disagree2`). They're marked seed, go with `seed:remove`, and never give anyone credit.
- **Tested with it in view**: `npm run test:seed` is the whole browser suite with the seed showing to the tests only
  (`e2e/seeded.ts`). Never use `seed:live -- show everyone` for that: visitors would see it.
- **Matt's own message**: one made-up chat (`matt-card`) answers a real one of his (234, on Tobias). Once he removes it, that chat is left out.
- **To change the words**: edit the text, then `npm run db:reset` here, or `seed:live -- remove` and `-- add` on the live site. Times are counted back from the moment it's added.

## Feedback on this section (Build 27)

In every Block's Share menu. It opens `/talk?topic=blocks&about=<game>/<page>/<block>`: the post is started with the
Block's card in it and its title written ("Feedback on Units (Fortune's Weave)"), so only the message is typed.
**Taps**: 3 (Share, Feedback on this section, Post).

## Wins (Build 42, 2026-12-25)

A small burst of confetti, 0.85 seconds, out of the thing itself. **Code:** `src/components/cheer/` (`Cheer` around the words,
`confetti.ts` loaded only when there's one to show, 1.3 KB), `src/lib/wins.ts` · **SQL:** none · **Tests:** `e2e/chat-wins.spec.ts`,
`src/lib/wins.test.ts`.

- **When**: your own update's win line, your reply marked best answer, and a best answer you just marked. It waits until the thing
  is on screen and still, one at a time.
- **Once per win per person**: this device remembers the last 300; the account, the latest 24 (it travels with every signed-in
  request, so it's short). On a new device, a win older than those 24 could cheer once more.
- **What it asks** (Build 77): the page asks the account once and every win reads that answer (`src/lib/asked-user.ts`, shared with `useVillager`), at most a
  minute old; the wins seen together are saved in one go, a second after the last. So a win cheered on another device within that
  minute can cheer here too, and a page closed within that second has told only this device.
- **Reduced motion**: no confetti, a still sparkle beside the words, also once.

## Times after gaps (Build 42, 2026-12-25)

A small centered line, "Tonight 8:42 PM", "Yesterday 11:20 AM", "Mon, Nov 10 3:05 PM", when 15 minutes or more pass between two
messages. The one setting is `CHAT_TIMES.gapMinutes` (`src/lib/chat-times.ts`); "Tonight" starts at 6 PM. A new day keeps its own
line. Grouped messages still show their time on hover.
**One time per message** (Run B, 2026-12-25): the message under a time line shows none beside its name; the line's tip has the full
date. Under a new day's line, which has no time in it, the message keeps its own.

## Calmer (Run B, 2026-12-25)

The chat check's small fixes. **Tests:** `e2e/chat-calm.spec.ts`, and the specs of the parts named above.

- **No star count** beside a name in the feed, the forum lists and chats (`stars={false}` on `BuilderName`): "Keeper", not "Keeper ★ 21".
  Profiles, credits and "Built by" lines keep it.
- **Escape on the sign-in sheet** closes only the sheet, wherever the keyboard is (`SignInSheet`).
- **The bubble's number** grows back over the bubble on a phone, never onto the game's name (`data-tight`).
- **One way back on the site forum and Village talk**: on every page from Build 61, the header's arrow.

## Cards, motion and taps (Build 42, 2026-12-25)

- **Motion**: one set, `MOVE` (`src/lib/motion.ts`) and `--move-*` in `globals.css`: one easing, 170 ms for something small, 240 to
  open, 190 to go back, 1.6 s for a hint. `motion.test.ts` keeps the two, the Home button, the hold menu and the avatar card alike.
- **Loading** is a `.shimmer` in the exact shape and size of what's coming, still under reduced motion.
- **Nothing moves as a chat opens**: a post's topic and best answer are read with its messages, so "This helped" has its place from
  the first draw. `e2e/chat-polish.spec.ts` measures every message, every frame, while cards load, and allows no move.
- **Taps**: 44 px on touch screens in the shell's line, the topics, the message menu, the reply box and the forum home. `.tap` gives
  a small button that room without looking bigger; `.tap-room` keeps two side by side apart.

## Not yet

- A picture can't be added to, or taken off, a sent message (it needs the database to let `attachments` change, with the storage clean-up
  that removing a message has). A typed YouTube link (not pasted) stays a link.
- Every sheet in the app could close on a swipe down (`pull` on `EntryPanel`); only the card over a chat does.
- Still under 44 px: names and avatars in a message, reaction pills, vote buttons on updates, and the site's top bar.
- A window of an update waiting for votes, or of a chat that's gone or hidden, still changes height as it loads.
- Moving a post to another topic. Remind me and group DMs (after launch).
- The list reads the newest 200 posts and 1000 messages of a forum; past that it needs a count from the database.
- Topics a moderator adds need a screen (`addTopic` is ready). A Page can't be addressed `forum` or `forums`: those are the forum's and the forum home's.
