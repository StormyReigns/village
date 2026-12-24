# The forums

**Status:** Built 2026-12-22 (Build 26; live windows, link cards and Block feedback: Build 27; the way back between chats: Build 28; the header's bubble, following and your chats: Build 29), on Build 25's chat data (docs/chat.md, "Step 6") · **Code:**
`src/lib/forum.ts` (every rule in one place: the Workshop setting, titles, addresses, the path, Rising, empty lines;
tested in `forum.test.ts`), `src/components/forum/` (`GameForum`, `VillageForum`, `PostChat`, `ChatPath`, `parts`,
`usePosts`, and from Build 27 `ChatWindow`, `LinkCards`, `linked.ts`), the pages `/g/<game>/forum`, `/forum` and `/talk`, `e2e/forum.spec.ts`, `e2e/chat-links.spec.ts` (both over `e2e/forum-world.ts`) · **Data:**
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
`/town-hall` goes to `/forum`. Ways in: "Forum" in a game's navigation (sidebar, and the last tab on phones), the front
page's footer, and the path on top of every chat.

## Rules

- **One chat look.** Every chat (a post, an entry's, an update's, a Block's setup) is `ThreadPanel`; the Workshop's main
  chat is `Stream`. Same rows, box, quotes and spoilers. The Staff room is the one exception (its own table).
- **The path** (`ChatPath`): Village › Ocarina of Time › Help › the post, or Village › Ocarina of Time › Kokiri Sword for
  an entry's chat. Each part opens that level. On narrow screens it wraps; a very long middle part is cut, the last never.
- **Titles.** A post is one message: its first line is the title, a blank line, then the words (`joinPost`, `splitPost`).
  A title is required, words aren't. A spoiler post hides its words; its title stays in view.
- **Workshop chats in All**: `WORKSHOP_IN_ALL` in `src/lib/forum.ts`, `'immediate'` (now) or `'after_first_reply'`. For
  a waiting update its first message counts as the reply; elsewhere the second message does. The Workshop topic always
  shows them all. `?workshop_in_all=after_first_reply` on a forum's address previews the other setting for you only.
- **A waiting update** shows as a ghost (`ghost-part`) with the Workshop card's own vote buttons (`DraftVotes`).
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
  waiting for votes in the ghost look with its vote buttons. The thing links to itself in the app.
- **On the entry's card**, "Discuss" / "Discussion (4)" opens the same chat as a sheet, with or without an update
  waiting. Timeline rows don't have it yet.
- **Anywhere else it's a window** (`ChatWindow`): path, what it's about, the latest three messages, a reply box and
  "Open". In a game's All and Workshop lists, and under any message that links the chat ("#Eshmel", or its address)
  in any forum (`LinkedWindow`, which loads as it comes into view, on a live line of its own). A reply writes to the one
  chat. After your own reply a window keeps its place in the list until you come back. The Workshop keeps its one-line
  cards for its own game's chats, since those open beside the chat.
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
  In a window's short messages links are words. If the database can't be reached, a plain link.
- What a link points at is read when it shows and kept for 30 seconds (`linked.ts`).
- **Copy link** is in a message's "More" menu.

## Moving between chats (Build 28)

**Code:** `src/lib/chat-trail.ts` (which chats came before and after, and each one's spot), `useChatStop.ts` (saves and
restores the spot), `ChatHeader.tsx` (the labels and the swipe), `src/lib/chat-swipe.ts` (every threshold),
`src/lib/hints.ts` with `src/components/useHint.ts` (the shared hint), `src/lib/unsent-chat.ts` (words not sent yet),
`.ch-*` in `globals.css` · **Tests:** `e2e/chat-moves.spec.ts` and the unit tests beside each file.

- **Every jump is a step in the browser's history**: between chats and forum lists, a live window's Open, a thread opened
  in the Workshop, the chat's sheet over an entry, a picture in a chat. So the phone's back swipe, the browser's buttons
  and Alt+Left / Alt+Right all work, one step at a time. A profile or an entry's card opened from a chat is a page, so
  Back returns from it to the chat first.
- **Back returns to the exact message**: the first message in view goes back to the same place in its list, held there
  for 2.5 seconds while older messages and pictures load. A refresh, and the "‹ Back to …" pill, do the same. It wins over the
  message in the address (`?msg=`), which only counts the first time.
- **Words in the box are kept** per chat for the tab, a window's box and the chat's own being the same words. Pictures
  and polls being written last until the page is refreshed.
- **The header's first line**: "‹ the previous chat" on the left, faint, and the next one on the right once there is one.
  They're buttons, and go from chat to chat, past any profile or card in between. Steps within one chat count as one. With
  the name there, the "← Forum" arrow steps aside (the path has the same way up).
- **On a page load** the line has its room before the header is drawn (`WAY_JS`), so nothing in the header moves as it
  fills in. Before 2026-12-23 it pushed the path down, and a press begun just then was lost.
- **The swipe**, on the header only: right goes back, left goes forward. 56 px at any speed, or 28 px if it's quick (0.5 px a
  ms); mostly sideways (upright travel at most half); settled as a swipe or not after 8 px; never from the outer 30 px of the
  screen, which are the phone's own.
- **The hint**: after a jump into a chat, 2 seconds without a touch or key, the header nudges 8 px and the name shows clearly,
  on the Home button's timing (`HOME_MOTION.idleHintMs`). At most 3 times, never again after a swipe or a tap on a name,
  remembered on the device and, signed in, on the account (user metadata `hints`). Reduced motion: only the name brightens.
- **Older browsers** (iPhones before iOS 26.2) don't name their history steps: there the header's back is one plain step
  back, which may be a profile or a card opened in between.

## Always in reach (Build 29)

**Code:** `src/lib/chat-bubble.ts` (the bubble's settings and timings), `src/lib/my-chats.ts` (the list's rules),
`src/components/chat/` (`ChatBubble`, `YourChats`, `badge`, `useReading`, `FollowButton`, `people`), `.chat-bubble*` in
`globals.css` and `fantasy.css` · **Tests:** `e2e/chat-reach.spec.ts`, `src/lib/chat-bubble.test.ts` · **SQL:** none (Build 25's).

- **The bubble**: small, green, out of the "e" of the logo in every header and skin. Its own 44 px button beside the
  logo's link, so a tap on it never goes home. On a phone in a game app, where the header shows only the picture, it sits
  by the picture (and the Workshop button drops its hammer to make room).
- **Idle**: a gentle grow or shrink of 3 to 7%, every 20 to 40 seconds. One setting, `BUBBLE_IDLE`: `'always'` (Matt's idea,
  the default for now) or `'when_new'` (only while the number shows). None under reduced motion. The first visit's hint is
  one clear pop, after 2 seconds without a touch, with the shared hint helper; it shows once.
- **The number** counts only what's aimed at you: tags, direct replies, and new posts in chats you follow, since you last
  read them. Never general forum talk. 99+ at most. Live, with a look every minute in case the live line drops.
- **Reading** a message is having it on screen. That moves your read mark and clears its part of the number; a chat opens
  at the last message you read.
- **Follow / Following** is in each chat's header, one tap. A chat you start is followed by itself; nothing else is.
- **@** offers the people in the chat first, then others.
- **Your chats** (a sheet on phones, a panel on computers; Back closes it): everything you've posted in or follow,
  newest first, each with its path, its unread count and the latest words. All, Unread, Tagged. **Taps**: 2 to any chat of yours.
- **Known gap**: posting moves your read mark in the database, which then skips clearing an older tag above it. The site
  reads the chat before it posts to avoid this; a tag that still slips through clears on a later read.

## Press and hold (Build 30)

A message's menu (react, Reply, Copy link, Copy text, Report, and Edit and Remove on your own) is the same in every forum and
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
- A line whose comment or entry has been removed doesn't show. A spoiler entry isn't named.

## Idle avatar card (Build 33)

Stop on a message and a small card slides out of its author's avatar: what they've built. A tap on any avatar opens the same
card at once. In every forum and Workshop chat. **Code:** `src/lib/avatar-card.ts` (the settings and the words),
`src/components/chat/idle-card.ts` (when), `AvatarCard.tsx` beside it, `/api/highlights`, `.avatar-card` in `globals.css` ·
**SQL:** none (Build 7's `builder_credit`) · **Tests:** `e2e/avatar-card.spec.ts`, `src/lib/avatar-card.test.ts`.

- **By itself** after 4 seconds without a scroll, key or touch, for the message nearest the middle of the screen. A message
  that carries on a turn uses the avatar at the top of that turn, if it's in view. One card at a time on the whole page; once
  per person per visit to the chat (a tap counts); never for your own messages or someone with nothing to show; never while
  a menu or sheet is open, or a hint is showing.
- **It slides back** after 4 seconds, or on a scroll, a key or a tap elsewhere. It waits while the mouse or keyboard is on it.
- **What it says**, three at most: what's live ("12 entries live in Ocarina of Time"), the Founding Builder number or
  Founder, the building title; with room left, fixes live, then credit from others. Never posts or votes.
- **Whose work**: `CARD_CREDIT`, `'here'` (a game's chats count that game, elsewhere everything) or `'overall'`.
- **Left out on purpose**: a title's Keeper stars (one per 25 changes: a tally) and its first half ("Seasoned", which counts
  weeks with a chat message).
- **A tap on the card** opens their profile as a page, so Back returns to the message. Your own avatar isn't a button.
- **Reduced motion**: never by itself; a tap opens it in place. **Screen readers**: the avatar's name has the highlights.
- Timings: `AVATAR_CARD` (4 s still, 4 s out, 240 ms each way). **Taps**: 1 to the card, 2 to the profile.

## Feedback on this Block (Build 27)

In every Block's Share menu. It opens `/talk?topic=blocks&about=<game>/<page>/<block>`: the post is started with the
Block's card in it and its title written ("Feedback on Units (Fortune's Weave)"), so only the message is typed.
**Taps**: 3 (Share, Feedback on this Block, Post).

## Not yet

- Moving a post to another topic, pinning.
- The list reads the newest 200 posts and 1000 messages of a forum; past that it needs a count from the database.
- Topics a moderator adds need a screen (`addTopic` is ready). A Page can't be addressed `forum`: that's the forum's.
