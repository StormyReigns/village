# The Workshop chat

**Status:** Building: threads, `#` references, reactions, system notes, links, pictures, replies and @mentions built 2026-11-01; the forums built on it 2026-12-22 (`docs/forums.md`) ·
**Chat:** `Village · Chat` (owns the chat's design and this file) · **Code:**
`src/app/g/[game]/workshop/chat/Chat.tsx` (`Stream`, `ThreadCard`, `ThreadPanel`, `Message`,
`Composer`, `useThreads`), `chat/bits.tsx` (report form and small shared pieces),
`src/lib/threads.ts` (thread keys and the stream's order, tested in `threads.test.ts`),
`Workshop.tsx` (where the stream and thread sit, Draft cards' Chat button, `ReportQueue`),
`EditorShell.tsx` (`EditorChat`, `EditSwap`), `useWorkshop.ts` (loading, sending, live
updates, reports, moderator actions) · **Database:** `chat_messages` and `flags` in
`supabase/migrations/` (`20261020000000_init.sql`, `20261021000000_workshop_live.sql`,
`20261021120000_moderation.sql`, `20261101000000_chat_threads.sql`) · **Live on:** every
game's Workshop

The chat's code sits in Workshop files that other chats also edit. Before changing any file in
`src/app/g/[game]/workshop/` or the `chat_messages` schema, tell `Village · Main` what will be
touched, so two chats never edit the same file at once.

## What it's for

The Workshop is where villagers build a game's app; the chat is how they talk while they do
it. People reach for it to ask the village something they can't settle alone ("does anyone
know where you recruit Rosado?"), to share a find before it's a Draft, to argue for or against
a change, and to say hi. It is the only place on the site where villagers talk to each other.
It is not the game app: players reading the app never see it.

## Who uses it and when

A first draft of the moments, from what the site does today. **To confirm with Matt**
(intuitive-design step 4); nothing here has been checked against real villagers yet.

**Primary: stuck in the middle of building.** A Builder is fixing or adding an entry, or
setting up a Block, and hits something they don't know or aren't sure of.
- *Trigger:* a blank field they can't fill, or two sources that disagree.
- *State:* focused, slightly stuck; the editor is open and they don't want to lose it.
- *Knows:* the entry and the field ("Rosado's recruit chapter"), rarely the Page's name.
- *Surroundings:* often the game running beside them; on a phone, one hand.
- *Done:* the question is posted where the right people will see it, and they go back to the
  edit. Later, they get the answer without hunting for it.
- *Time:* 15 seconds to ask; the answer can come minutes or hours later.

**Secondary moments**
- **Reviewing a Draft.** "Is this right?" or "why this change?". They want to talk to the
  author and other voters about that one Draft. Done: a reply on the Draft, seen by whoever
  cares about it.
- **Sharing a find.** Something in the game surprised them ("you can recruit X if you
  spare Y"). Not sure enough for a Draft yet. Done: others confirm or say "make it a Draft".
- **Coming back.** They asked something yesterday. "Did anyone answer? What's new?" Done:
  seeing what's new for them in a few seconds.
- **Moderating.** A message is reported, or a spoiler slipped through. Done: handled in a tap,
  with the reporter thanked.

## How it worked before threads (until 2026-11-01)

Kept for the record; "Step 1: threads" below says what changed.

### One chat per game, sliced by Page

- Every game has one stream of messages. Each message is tagged with **what it's about**: a
  Page (stored in `block_key`, which holds a Page id since 2026-10-22, despite its name), or
  nothing, meaning "the whole game".
- The chat **follows the Page chip** chosen across the top of the Workshop. The chips are
  shared with the work column, so choosing a Page changes both the Drafts you see and the
  chat you see.
  - **Everything** shows every message in the game, with nothing to say which Page each is
    about. A message sent here is about the whole game.
  - **A Page** (say Units and classes) shows only messages about that Page. The heading reads
    "Chat · about Units and classes · show all", and a message sent here is about that Page.
    "show all" switches the chip back to Everything, which also changes the work column.
  - **Notice Board** shows every message (like Everything) while the heading says "about the
    Notice Board", and a message sent there is about the whole game.
- The newest 300 messages per game are loaded; there is no "load earlier". The Page filter
  works on those 300.
- The list jumps to the newest message whenever one arrives. With fewer than 4 messages a
  "It's quiet in here" note invites a first message.

### Draft threads ("Discuss")

- Every Draft card has **Discuss · n**. It opens a thread inside the card, with its own box
  ("Reply about this Draft"). A thread message is linked to its Draft (`linked_draft_id`) and
  tagged with the Draft's Page.
- Thread messages **also show in the main chat** (in Everything and in their Page) with a tag:
  "on “Draft title”". The tag can't be tapped, and replying in the main chat doesn't join the
  thread.
- A Draft opened from a link (`?draft=…`) or from "See my Draft" opens in a sheet with the
  same Discuss button.

### A message

- Avatar, name, how long ago, the text. Spoilers show as "Spoiler · tap to show".
- The box is one line: a text field, an eye button for "spoiler" (hidden behind a tap until
  someone chooses to read it), and a yellow Send. Up to 4000 characters.
- Visitors who aren't signed in can read everything, and see "Sign in to chat" in place of
  the box.
- No replies or quotes, no editing or deleting your own message, no reactions, no mentions,
  no links to entries or Drafts, no pictures.

### Moderation

- **Report** (any signed-in villager, on anyone else's message or Draft): in a message's menu
  ("Report", Step 7), or the flag on a Draft. Pick a reason (Spam, Rude or hurtful, Unmarked spoiler,
  Wrong or made up, Something else), add a note if you like. Once sent, "Sent. The moderators will look at it." stands in
  the form's place for 6 seconds, and the menu says "You reported this" from then on.
  One report per person per thing; 20 reports an hour at most. The four serious reasons, and "Their name or picture": docs/staff.md.
- **Moderators** see a "…" on every message: Mark as spoiler (or unmark), and Remove (or
  Restore). Removed messages vanish for everyone else, live; moderators still see them
  faded, with "Removed · only moderators see it".
- **Staff are told of every report**, and a reported message has a red outline for the game's moderators: docs/staff.md, "Reports".
- **The Notice Board** chip: for moderators, open reports, one card per reported thing, with
  the reasons, notes, and buttons (Remove message, Mark as spoiler, Remove Draft, "It's fine,
  dismiss"). Acting on a report closes it. Someone who only started the game sees what was reported and can take it down, without
  the reasons, the notes or dismiss (docs/staff.md, "Reports"). The chip's count is the number of open reports,
  for moderators only. Villagers see "No reports waiting" with a line about players' "not
  quite" taps in the app, which aren't shown here at all (they're a separate `reports` table).
- **Rate limit:** 10 messages a minute per person, from the database.
- Not built yet, though planned for launch mode: an AI spam check. The AI tagger the schema
  mentions ("set by the author or the AI tagger") doesn't exist; the chip decides the tag.

### Wide screens and phones

- **Wide screens** (from `lg`): two columns that each scroll on their own. The chat is on the
  left (20 to 24rem wide), the work on the right. The chat folds to a thin strip with a count,
  remembered per device, to give an editor more room. Editors open in the work column, so the
  chat stays beside them.
- **Phones and tablets:** a "Build | Chat · n" switch under the chips shows one at a time.
  Inside an editor (which fills the screen), a pencil and bubble switch in the editor's bar
  opens the chat over the edit, with the same switch in the same place to flip back. The edit
  stays open meanwhile. The chat shown is the Page chip's, not the entry being edited.
- The counts on the strip, the phone switch and the bubble are how many messages are loaded
  in the current topic, not how many are new.

### Elsewhere on the site

- A game's front page counts villagers active this month from chat and Drafts
  (`GameActivity.tsx`), and the profile page counts a week as active when you chat, vote or
  post a Draft in it (`/me`).
- The first-steps card in the Workshop has "Say hi, or ask the village", ticked once you've
  sent a message.
- The forums (Build 26, `docs/forums.md`) are this chat's panels in three more places: a game's forum (with the
  Workshop's chats among its posts), the site forum (Town Hall's place) and Village talk. Every chat has its path on top.

## Rough spots

What reads as unclear or inconsistent today, from walking the moments above.

1. **Where does my message go?** The topic is set by the Page chip, which you chose to look
   at Drafts, not to pick a chat room. Nothing at the box says which Page your message will
   be tagged with until you read the small heading.
2. **Who will see it?** A message about a Page shows only to people on that Page or on
   Everything; a whole-game message shows only on Everything. Someone asking in Everything
   is invisible to people working on a Page.
3. **The Notice Board pretends to be a topic.** Its heading says "about the Notice Board" but
   it shows and sends whole-game messages.
4. **Draft threads are half separate.** They show in the main chat, tagged, but you can't
   tap through to the Draft or reply in the thread from there.
5. **Stuck while editing, the chat doesn't know what you're editing.** Asking about Rosado from
   his edit posts to the Page in general, with no link back to Rosado.
6. **No way to know what's new.** Counts are totals, not unread; nothing says someone replied
   to you. The "coming back" moment has nothing to land on.
7. **Old messages fall off.** Only the newest 300 per game load, so a quiet Page's history
   disappears once a busy Page fills up, and there's no way to scroll back further.
8. **Reading gets interrupted.** Any new message scrolls you to the bottom, even mid-read.
9. **Small mismatches.** `block_key` holds Page ids; for moderators the counts include
   removed messages while the Discuss count doesn't; the villager Notice Board text describes
   something it doesn't show.

## Step 1: threads (built 2026-11-01)

- **Thread keys** (`src/lib/threads.ts`): `card:<uuid>` for an entry in the app, `draft:<uuid>`
  for a new entry's Draft (it moves to the card once published, because publishing sets the
  Draft's card), `block:<id>` for a Block's setup and its setup Drafts (Build 27), `entry:<block>.<id>` for an entry not yet in
  the database. Stored in `chat_messages.thread_key`. A message named for an entry or an update is sent from its own game
  (`chat_place_check`, `20270204000000_chat_in_its_game.sql`, not run yet). Old Discuss messages have no key and
  join their Draft's thread, so nothing needed copying.
- **The stream** reads top to bottom as before, but each thread is one card at its newest
  message: the entry's piece (or the Block's symbol for a setup), its name, where it lives,
  how many messages and Drafts, the last two messages, and a reply box. A reply typed there
  lands in the thread. Tapping the card opens the thread.
- **The thread panel**: the piece, name and where, how many people are talking, the yellow pencil (its
  tip says "Fix" or "Set up") to open its editor and "See it in the app". Messages and the thread's Drafts in
  one timeline; each Draft says who posted it and its status, with "See it" to
  open it; one that's waiting shows what it changes and the vote buttons right there (Build 86, docs/blocks/ghosts.md). Opening a thread loads its whole history, past the newest 300 messages.
- **Where it sits**: on the widest screens (2xl) the thread opens beside the stream; on other
  wide screens, and whenever an editor is open, it takes the stream's place, with a back
  arrow. (An editor shows its preview beside the form only when it has 768px; a third column
  would squeeze it into the phone-style sheet.) On phones it's in the Chat tab,
  or over the editor with the pencil/bubble switch.
- **Editors open their thread**: fixing Eshmel opens Eshmel's thread beside the edit, setting
  up Characters opens its setup thread; closing the editor puts that thread away.
- **Draft cards** have "Chat · n" (their thread's count) in place of "Discuss", and open the
  thread.
- **Smaller fixes**: the stream no longer jumps to the bottom while you're reading further up;
  the Notice Board chip no longer claims to be a chat topic; a Page chip shows "Units and
  classes only · show all"; the main box says "Message everyone".
- **Safe before the SQL**: until `20261101000000_chat_threads.sql` is run, the chat reads
  without threads, and posting in a thread says the database needs an update.

Not yet: presence ("Ben is editing"), unread marks, a thread count on entries
in the app.

## Step 2: `#` references (built 2026-11-01)

- Typing `#` in any chat box (the main chat, a thread, a card's reply box) opens a list
  above it; `#esh` finds Eshmel with the app's forgiving search. Arrow keys or a tap choose,
  Enter or Tab picks, Escape closes. The list covers every entry, each Characters Block's
  setup, and new entries still waiting as Drafts.
- Picking writes `#Eshmel` in the box; sending stores a code for his thread instead of his
  name (`<#fortunes-weave:card:…>`, `src/lib/refs.ts`), so renames don't break it.
- The message shows `#Eshmel` as a tag in his Page's color that opens his thread, and the
  first one gets his card underneath, with a reply box that posts into his thread. The
  Notice Board shows tags as names too.
- No database change. Other games, plain Blocks and chips came with Step 8. Not yet: browsing with a `#` button,
  "linked from the chat" in the thread.

## Step 3: times, bubbles, reactions and system notes (built 2026-11-01)

- **Times** are the real time in your own time zone: "3:42 PM" today, "Yesterday 3:42 PM",
  then "Oct 31, 3:42 PM". The full date shows on hover. (Draft cards still say "5m", "3h".)
- **Soft bubbles**: everyone else's messages in white bubbles on the left with their picture;
  yours in a light yellow bubble on the right, as "You". Thread previews inside cards stay plain.
- **Reactions**, Slack-style: one pill per emoji under a message, with how many; yours is
  highlighted, and tapping a pill adds yours or takes it back. Hovering a pill says who reacted.
  The smiley beside a message (on hover with a mouse; on a phone, the held message's menu) opens the
  quick picks and, behind "+", about a hundred more with a search ("heart", "yes"; Step 7). The lists live in `src/lib/reactions.ts`; any emoji up to 16 characters
  can be saved, so Village-made reactions (a code like "v:hammer" drawn as a picture) can come
  later without a database change. Stored in `chat_reactions`, live for everyone. System notes
  take reactions too, in the thread and on the one-line notice in the main chat.
- **System notes**, written by the database (never a person) when a moderator publishes or
  declines a Draft (`20261101120000_chat_reactions_system.sql`):
  - in the entry's thread, a card with an ink band ("Updated in the app", "New in the app" or
    "Declined"), who wrote the Draft and who approved it, and what changed, field by field. Always whole, never folded or cut (2027-01-02: in a chat
    longer than its box they were squeezed to a sliver or to nothing; the list's rows are `auto-rows-max`). The short grey line above one is `TurnLine`, between any two turns;
  - in the game's main chat, published ones only, as one ink line: "Eshmel was updated in the
    app · 3:42 PM". Tapping it opens what it's about (2026-12-19, `src/lib/chat-target.ts`): the entry in the app
    (or a Block, for a batch, setup or new Block), else its Draft (`?draft=`). A line whose Draft is older than the
    200 the Workshop loads is looked up by id, never disabled; an entry since removed opens its Draft, whose card
    says so. The thread is one tap away from there: the Draft card's Chat, or Back from the app.
    **Rolled up by week** (the 2026-12-10 review: about a hundred of these buried the talk): a week's
    lines (Monday to Market Day Sunday, in the reader's time zone) are one line, "Market Day, Nov 15:
    102 updated, 5 removed, 2 batches added in the app · Stoppered Shrine, Aditi's Cave, Nemea Cavern
    and 101 more", placed at the week's newest; the current week says "This week ... so far". Tapping
    it opens the week's lines as before. A week with one notice keeps it as it is. (`buildStream`
    with `marketDayOf` in `src/lib/threads.ts`, `WeekLine` in `chat/Chat.tsx`.)
  Both carry the Village mark (yellow sparkle on ink) instead of a picture. Villagers can't post
  system notes; they don't count toward rate limits or thread message counts.
- **Before the SQL is run** the chat reads as before: no reactions (trying one says the database
  needs an update) and no system notes.

Later: Village-made reactions, unread marks, presence ("Ben is editing"), notes when
a new Draft is posted.

## Step 4: links, pictures, replies and @mentions (built 2026-11-01)

From the "where do builders leave the chat" map (agreed with Matt; general website previews,
GIFs, polls and files left out for now):
- **Links** are real links (new tab, marked nofollow). A **YouTube** link gets a picture card
  with a play mark and its start time (the picture comes from YouTube's own address, so no
  server work). A pasted **Village entry link** reads as its #tag and gets its card. (`src/lib/links.ts`)
- **Several lines**: the box grows to about six lines. Enter sends, Shift+Enter starts a new
  line; on phones Enter starts a new line and Send sends.
- **Pictures** (screenshots as proof): the picture button, or paste one in; up to four per
  message, 5 MB each, made smaller before sending (1600 px, WebP; GIFs kept moving). A message
  can be pictures alone. One picture shows large, several in a grid; tap for full size. The
  spoiler switch hides them too. Stored in the public `chat-images` bucket under
  game/person/ (`_site/` or `_talk/` outside a game), named by a random id; only you can upload into your folder; you and the game's
  moderators can delete. Photos are always redrawn in the browser before upload, which drops
  hidden location data; one that can't be redrawn isn't sent. Removing a message deletes its
  pictures (the bucket is public; before 2026-12-22 a missing storage rule meant they stayed); a quote of a removed message says "A removed message".
- **Anywhere in the words** (Build 65, 2026-12-30): a picture goes under the line the cursor is on, a YouTube link pasted on its own line
  plays in the post, and both can be moved in the box. Where each sits is a small code in the words (`<pic:1>`, `<yt:…>`), so nothing
  changed in the database: docs/forums.md, "Media anywhere in a post".
- **Reply**: the arrow beside a message quotes it above the box; the reply shows the quote at
  its top, and tapping the quote scrolls to the original. (`chat_messages.reply_to`)
- **@mentions** (lite): typing @ lists people who have talked or posted Drafts here; the message
  shows @Name, and a message that mentions you has a yellow ring. A yellow "@2" badge on the
  way into the chat counts mentions of you since you last had it open, on this device.
  Real notifications (on any device, by email) come with unread marks later.
- **Message links** (2026-11-02): "Copy link" in a message's "…" menu gives
  /g/<game>/workshop?msg=<id>. Opening it shows the chat (and the message's thread), scrolls to
  the message and flashes it, fetching it first if it's older than the newest 300; a removed or
  missing one says so. Pasted into the chat, a message link reads as a short quote that jumps. From Build 27 the link is
  /g/<game>/forum?msg=<id> and pasted ones are live cards (docs/forums.md); the older ones still work.
- Needs `20261101180000_chat_images_replies.sql` for pictures and replies; links, YouTube
  cards, several lines and mentions work without it.

## Step 5: polls (built 2026-11-21)

"Design A or Design B?" Matt's choices: words or pictures, counts always shown, the asker picks
when it ends, votes named.
- **Posting**: the poll button (a bar chart) beside the picture button opens the poll part of
  the box. The words typed in the box are the question; 2 to 4 choices, each a short name (80
  letters at most) and, if wanted, a picture; Enter in a choice moves to the next or adds one.
  It ends in 1 hour, 1 day (the default) or 3 days. Send becomes "Post poll". Pictures on the
  message itself step aside while a poll is open. Works in the main chat and in threads.
- **The card** (redesigned 2026-12-23; Matt: "premium and beautiful, rather than just a box for every option"): one ink
  card, its choices the bands of one chart; a band's length is its share, the percent big at its right, up to three faces of
  who picked it. Beside each choice you can still pick is a piece in the split outline. One tap votes: the piece snaps solid
  with a tick, the band sweeps to its new length in yellow (a skin's accent) and the number counts with it; another tap moves
  your vote, tapping yours takes it back. Words change color exactly at the band's edge (drawn twice, the second cut to the
  band). The one ahead is a lighter band. Its ink is fixed, so it's the same card in every look.
- **With pictures**: edge to edge, each over its own band, the whole tile takes the tap; the corner opens it full size. Two
  or four are two across; three are three across, or rows on a phone, so none is bigger than the others.
- **Under it**: a ring that empties, "Ends in 21h", and "4 votes", which opens who picked what by name. "End poll" for the
  asker and moderators takes two taps, since it can't be undone.
- **A forum post's poll**: the post's title is the question, its words are plain words, and the card starts at its choices.
- **Ended**: no more taps; the winner's band turns white with a trophy (yellow if it was yours), your own pick keeps its
  yellow, the rest step back. It ends on time by itself, without a reload.
- **Writing one**: the same ink card in the message box; a choice's piece is an outline until it has a name, then snaps solid.
- Quotes, "Replying to" lines and thread rows show "Poll: <question>".
- **Data**: `chat_messages.poll` (choices and `ends_at`, tidied and limited to 3 days by the
  database), `chat_poll_votes` (one per person per poll, live for everyone), `close_poll()`.
  Votes can't change after a poll ends. Removing a message deletes its choices' pictures too.
  Needs `20261202000000_chat_polls.sql`; before it, the chat works as before and posting a poll
  says the database needs an update. (`src/lib/polls.ts`, `chat/Poll.tsx`, `.poll` in globals.css, `e2e/polls.spec.ts`)
- Not yet: a note in the chat when a poll ends, or a ping to the asker.

## Step 6: the data under the forums (built 2026-12-22, Build 25)

Nothing on screen changed; this is what Builds 26 to 33 read and write (from `audit/2026-12-22-chat-report.md`).
`supabase/migrations/20261222000000_chat_data.sql`, helpers in `src/lib/chat-data.ts`.
- **Places**: every message has a `scope`: `game` (a game's Workshop chat and, later, its forum), `site` (the site
  forum) or `talk` (Village talk). Only `game` messages have a game. Every message before this one is `game`.
- **Posts and topics**: a forum post is a message with a topic (`topic_id`); the database names its thread
  `post:<its id>` and replies carry that key. Topics are rows in `chat_topics`: Help, Story, Builds for every game
  (a game can add its own); General and Ideas for the site forum; Blocks, Ideas, Bugs for Village talk. "Workshop" is
  the Workshop chats that already exist, not a stored topic. Moderators add topics for now.
- **Follows and read marks** (`chat_thread_marks`, one row per person per chat): follow by choice, automatically (only
  threads you start: the first message of a thread makes its author follow it), or unfollowed (never followed again by
  itself); whether you posted; the last message you read, to count unread and bring you back to it. Posting moves your
  own read mark. Publishing a new entry moves its Draft thread's follows to its card.
- **Mentions** (`chat_mentions`): one per person tagged with `<@id>`, and one when someone replies to your message,
  each with its own "read". Reading a chat up to a message reads the mentions in it.
- **Counts**: `my_chat_counts()` (unread in chats you follow, unread mentions, both counted once, for the header's
  badge) and `my_chats()` (chats you follow, posted in or are tagged in, newest first, with unread counts and, from 20270130000000,
  everything a line of "Yours" says: what it's about, its latest words and the names in them).
- Not here yet: any screen, the bell (the inbox's own mention news isn't built: `supabase/not-run/README.md`).

## Step 7: press and hold (built 2026-12-22, Build 30)

Everything to do with a message is in one menu, opened the way phone chat apps do.
**Code:** `src/components/chat/` (`useHold` the gesture, `MessageMenu` the menu and the hint, `reactions` the pictures,
quick picks and full list), `Message` in `Chat.tsx`, `src/lib/reactions.ts`, `src/lib/haptic.ts`, `.msg*` in
`globals.css` · **Tests:** `e2e/message-menu.spec.ts`, `src/lib/reactions.test.ts`, `supabase/tests/own-messages-check.mjs`
· **SQL:** `20261224000000_own_messages.sql`.

- **Opening it.** Phone: hold about 450 ms (the Home button's reader and thresholds, `GESTURE`), with a light tick. A
  finger that moves, a list that scrolls or a second finger cancels it; a touch that lands while the list still glides only
  stops it. Computer: right-click opens it at the pointer, and "…" shows on hover and keyboard focus. The browser's own menu
  stays on links, pictures, text boxes and selected words, and with Shift.
- **On a phone** the message lifts off a dimmed page with the menu under it. A tap outside, Escape or Back closes it (it's a
  step in the history). It's one motion (Matt, 2026-12-24: it popped in): the message sinks a little and darkens as it's held,
  lifts off its place as the page dims, and its menu unfolds under it; closing takes it back the same way. The menu itself is gone
  at once, what fades is a picture of it, so the next tap never waits. Timings: `HOLD_MOTION` in `src/lib/home-motion.ts`.
  Reduced motion: it just appears. The toolbar is gone from touch screens but still reachable by a screen reader.
- **What's in it**: the reactions row, Reply, "Best answer" (a reply in a Help post, for its asker or a moderator), Copy link, Copy text (names, not codes; not an unopened spoiler), Report
  (on your own: Edit and Remove instead), then a moderator's tools. Signed out: the two copies and Report, which opens the form with the message in it (docs/staff.md, "Without an account").
- **Quick picks**: the forum's 6 most used reactions (its newest 1000, read once and kept 10 minutes), filled up from 👍 👎 ❤️
  😂 🎉 👀. "+" opens every one, with the search. A pill under a message keeps its own hold: who reacted.
- **Reactions are pictures** (Twemoji, `public/reactions`, CC BY 4.0, credited in the front page's footer), because the
  system's own emoji differ between an iPhone and a computer. What's stored is still the emoji. After adding one to
  `reactions.ts`, run `scripts/build-reactions.mjs`; a test fails if a picture is missing.
- **Edit**: words only (a post's title is its own line), then "edited" with the time in its tip. Not a poll's question once
  someone has voted. **Remove**: two taps, hidden from everyone but moderators, its pictures deleted; a forum post others
  replied to stays. 60 of each an hour. Moderators can read the "Earlier wording" of an edited message.
- **The hint** (`message-hold`): touch screens, signed in or not (Build 86, Matt's pick 3B; until then it slid aside and showed three reactions). After 2.5 seconds in a
  chat the lowest whole message gives a little, as under a finger, and says "Hold a message for more" for 3 seconds. At most twice, never after
  the menu was first opened by a hold; it waits while another hint shows. Reduced motion: the words, and nothing moves. No "…" on messages on a phone.
- **On iPhones** the word-select and picture callouts are off on messages; Copy text replaces them. They're off for the whole page
  while a finger rests on a message, and in its menu: the menu opens under that finger, and the iPhone picked its words
  (Matt, 2026-12-24).
- Later: custom reaction packs.

## Step 8: `#` in every game, and `/` shortcuts (built 2026-12-23, Build 31)

For people who type. Nothing here is the only way to do something. Taught by a guide (`docs/guides/chat-shortcuts.md`, not
published yet), never by a hint; the box's faint words say "Message · # to add a list".
**Code:** `src/lib/thing-search.ts` (what can be picked, the rows' order), `rankNames` in `src/lib/search.ts`,
`/api/things` (the other games), `src/lib/chat-commands.ts` (**the shortcuts, all in one file**), `src/components/chat/`
(`things`, `Picker`), `Composer` in `Chat.tsx` · **Tests:** `e2e/chat-picker.spec.ts` and the unit tests beside each file ·
**SQL:** none.

- **`#` lists** Blocks and entries whose *name* fits, eight rows at most: the game you're in first, then the others, who keep up
  to three rows. Each has its picture or symbol, its type in the game's own word ("Units" gives "Unit") and its game. A
  lone `#` lists the game's Blocks. `#my map` lists your own shared maps (docs/blocks/world.md, "My map").
- **A walkthrough's sections and steps** (Build 59): "#Water Temple" finds the section, "#Water Temple 3" its step 3. The token is
  `<#game:card:<id>~<step>>`; the card says the section, the step and its words, and opens there (docs/blocks/guides.md, "Walkthroughs").
- **Speed**: this game's rows are there at once. The others are asked for 200 ms after the typing stops, one question a pause,
  read from the apps' cached Pages, never the database. Rows on screen don't move when the answer comes.
- **Names can have spaces.** The list closes at the first word that isn't in any name, on Escape (and stays closed for that
  `#`), or at `? ! , ;`. A `#` nobody picked from is sent as plain text.
- **Picked**: `#Iron Boots` in the words, and a chip above the box with its game and an ×. Two things by one name: the second
  reads `#Beth (Ocarina of Time)`.
- **Sent**: each thing gets a small live card, six at most (Run B, 2026-12-25; the first used to get a whole window). In the
  Workshop the first of its own game gets its one-line card. An entry's tag and small card open its full card over the chat, and the
  card's arrow goes to it in the app (Build 65, docs/forums.md, "# cards open in place"; until then both went to the app); "Chat" on the
  one-line card opens its chat (Matt, 2026-12-23).
- **Spoilers**: left out of the list unless the player has them showing in that game. In a message a spoiler's name reads "a
  spoiler" and its card is covered, for everyone. The Workshop shows its own game's, as it does everywhere.
- **`/` shortcuts** show only when `/` starts an otherwise empty box, and not in a new post or an edit. Each *presses* the real
  button (found by its `data-command`) or opens the address the button leads to, so the two can't differ:

| Shortcut | Its button | Where |
|---|---|---|
| `/reply` | Reply, on the latest message | any chat with a message |
| `/entry` | See it in the app, in the header | an entry's chat |
| `/follow` | Follow / Following, in the header | any chat |
| `/chats` | The bubble by the logo | anywhere but a sheet over the app, which covers it |
| `/help` `/story` `/builds` | New post, on that topic | a game's chats |
| `/post` `/idea` | New post in General, Ideas | the site forum's chats |
| `/idea` `/bug` | New post in Ideas, Bugs | Village talk's chats |
| `/feedback` | Feedback on this section, in its Share menu | a chat about a Block or its entry |

- **To add one**: a line in `COMMANDS`. For a button that's on the page, put a `data-command` on it too. A forum's `?new=1` opens it
  with a post started. Topics a moderator adds have no shortcut until someone writes the line.

## Proposal: one stream, threads that surface (2026-11-01, step 1 built)

The answer to "each thing gets its own chat" vs "split chats go quiet":
- **One living stream per game**, the Workshop chat, that everyone sees. General talk and
  planning ("who's taking chapters 1 to 5?") happen here.
- **A thread per thing being built**: an entry (Eshmel), a Block's setup (Characters set up),
  later a Page. Eshmel's thread is his own chat, but it is not a separate room: it lives in
  the stream as a live card (latest message, a reply box, "Open beside"), and new replies
  bump it, so the stream always shows what's moving.
- **A thread belongs to the thing, not to one Draft.** Eshmel's edits, his Drafts and
  everything said about him collect in one place. A posted Draft shows up in the thread as
  a card you can vote on, so feedback and votes sit with the talk that led to them.
- **Open from anywhere, keep both.** The same thread opens from his edit (beside it), his
  Draft, a card in any chat, his card in the game app, or a shared link. "Open beside" docks
  it next to the chat you're in, so you can talk in both. On phones it opens over, with the
  same flip-back switch as the editor.
- **Coordination in the thread's header:** who's here and who's editing right now, so two
  people don't fix the same entry at once.
- **Page chips filter, they don't divide.** Choosing a Page narrows the stream to its
  threads and messages; nothing is hidden from people who stay on All.

What it replaces: today's Page topics, the separate Discuss thread per Draft, and the
Notice Board as a chat topic (it stays a moderators' queue).

### Pointing at a thread from anywhere: `#` (proposed 2026-11-01, not agreed yet)

Asked for by Matt: a site-wide way to reference a specific thread, so that in the
community chat outside the apps (Town Hall) people can ask for help and point each other
to the right place. Short to type, and easy to find by browsing.
- **Type `#` in any chat box** and a picker opens. Typing searches every game's entries
  and Blocks by name, forgivingly, like the app's search: `#esh` finds Eshmel. Each result
  says where it lives ("Fortune's Weave · Characters · 4 in chat"), so look-alikes are told
  apart. Inside a game's Workshop that game comes first; in Town Hall, all games.
- **Or browse**, for when you don't know the name: the picker also walks Game › Page ›
  Block › entry with the app's own symbols and colors, the same path as the app's
  navigation. A `#` button beside the box opens it for people who don't know the shortcut.
  Threads you're in and recent ones sit at the top.
- **What's sent is a tag, `#Eshmel`**, colored like his Page. It points at the thing itself,
  not at its name, so a rename doesn't break it. Below the message, a card shows the entry
  (piece, name, a line of what it is) and the thread's latest message, with "Reply in
  Eshmel's chat", "Open in app" and "Open beside". A reply typed in the card lands in
  Eshmel's thread (agreed 2026-11-01). One reference serves both the answer
  (the app entry) and the conversation (the builders' thread).
- **Links work too.** Every entry already has an address (`/g/fortunes-weave/units-and-classes/eshmel`).
  Pasting one in any chat makes the same card, and every thread header gets "Copy link",
  so references also work from Discord or a text.
- **The thread hears about it**: "Mo linked this from Town Hall", so builders can come
  help, and the asker can follow along from the card.
- **In the app**, an entry's panel shows "Chat · 4", which opens his thread. That's the
  navigating-within-the-app way to find it.
- Why `#`: in Discord and Slack, `#` already means "a place to talk", `@` means a person,
  and `/` means a command. Gamers know these.

## Decisions

Dated, newest last, each with why.
- 2026-10-20: one chat per game, with block chips across the top. Why: one place per game
  keeps a small community together; the chips let talk be about one part of the app.
- 2026-10-21: the chat goes live with Supabase Realtime: messages stream in, signed-in
  villagers post, anyone can read. Spoiler tags and a 10-a-minute limit from day one. Why:
  launch mode starts open; spoilers and spam are the first risks.
- 2026-10-21: reports, removal and mark-as-spoiler, with a Notice Board queue for
  moderators. Removed messages are hidden, never deleted. Why: a report button from day one;
  moderators can undo their own mistakes.
- 2026-10-22: messages are tagged with a Page rather than a Block. Why: the app became Pages
  made of Blocks, and the chips became Pages.
- 2026-10-31: the chat sits beside the editor on wide screens and folds to a strip; on phones
  a pencil and bubble switch flips between the edit and the chat. Why: people need to ask
  while building without losing their edit.
- 2026-11-01: this file and `Village · Chat` own the chat's design. Why: one place to design
  and refine it, like a Block.
- 2026-11-01 (Matt): the whole structure is open to change. The chat serves two purposes:
  coordinating the build at hand, and being comfortable to use. A thing being built (e.g.
  Eshmel) gets its own chat for coordinating, which can be pulled up elsewhere and used
  alongside another chat. Why: builders need to talk about the exact thing in front of
  them. But chats must not be split so far that they go quiet. Why: a small community
  spread over many rooms leaves every room dead.
- 2026-11-01 (Matt): there will be a community chat outside the apps where people ask for
  help, and a site-wide way to reference a specific thread from it. The reference should
  be short to type (simpler than `/Fortunes weave_eshmel`) and easy to find by navigating.
  Why: help requests should lead straight to the right thread and entry.
- 2026-11-01 (Matt): a reply typed into a thread's card in another chat (say `#Eshmel` in
  Town Hall) lands in that thread. Why: you can talk in both places without leaving the
  one you're in.
- 2026-11-01 (Matt: "Lets start building"): step 1 is threads in the Workshop. One card per
  thread in the stream that moves down to its newest message (rather than every reply
  showing). Why: it keeps the stream readable while showing what's moving. Thread beside
  the stream only on the widest screens, in its place elsewhere. Why: the editor needs the
  room. A thread belongs to the thing, so all of Eshmel's Drafts share his thread.
- 2026-11-01 (Matt): on phones the Chat tab fills the screen: messages scroll inside it and
  the message box stays at the bottom. Why: before, the page grew longer with every message and
  the box drifted out of sight. The Build tab still scrolls as a page.
- 2026-11-01 (Matt): the chat gets a look of its own: a faint village wallpaper (house and
  genre-shape outlines) behind the messages, which run edge to edge in the chat box with a thin
  scrollbar at the very edge. No bubbles; your own messages sit on the right ("You"), everyone
  else's on the left. Why: plain white was easy to overlook; this makes the chat a place.
- 2026-11-01 (Matt): times show when a message was sent, in your own time; messages go back in
  soft bubbles (yours yellow, on the right) to make room for Slack-style reactions; a published
  update posts a detailed system note in the entry's thread and one line in the main chat; system
  notes look clearly different from people's messages. Why: easier to read, react and follow what
  changed without anyone having to announce it.
- 2026-11-01 (Matt): a thread reads as a part of the main chat: its heading is a breadcrumb,
  "← Chat › Eshmel" (on phones, "← Chat ›" and the switch on top, the name below), a strip in
  the entry's Page color runs down the left of its messages, and its messages are a little
  smaller. Why: so it's clear you're in a corner of the main chat, not a separate room.
  Then (Matt): its frame is a shade darker and its wallpaper darker, with the shapes smaller
  and closer together (not the editor's dot grid, so a thread never looks like an editor).
- 2026-11-02 (Matt): threads look like the builders' notebook: warm cream with faint ruled
  lines (the thread's own cream, not a Page tint), the Page-color edge and the "← Chat ›"
  heading kept. Replaces the darker grey. Why: beside the grey dotted editor the grey thread
  blended in; the notebook has personality and still reads as a part of the main chat.
- 2026-11-02 (Matt): calmer: both chats get an ink top and bottom bar like the site's top bar
  (the phone switch's selected side turns yellow to show on it); the main chat keeps the
  village wallpaper between, and a thread is white paper with faint ruled lines (replaces the
  cream). Why: the page felt busy; ink bars frame the chat and white paper calms the thread.
- 2026-11-02 (Matt): the reaction picker and a message's "…" menu float beside their button,
  over the chat (chat/Popover.tsx), and close on a click anywhere else, Escape or scrolling.
  On wide screens a handle between the chat and the work column drags the chat wider or
  narrower (260–640px, remembered per device, double-click resets); an open editor always
  keeps 768px. Why: the inline pop-ups felt clunky, and people want room for the chat.
- 2026-11-02 (Matt): a chat picture opens in a viewer over the page (chat/Lightbox.tsx), not
  a new tab: large on a dark backdrop with who shared it and when, Download, Copy picture,
  Copy link (to the message) and Open full size; arrows for several pictures; Escape, X or a
  click on the backdrop closes it.
- 2026-11-12 (Matt): the chat looks like a work tool, not a phone. Same structure, restyled:
  compact rows instead of bubbles (picture, name and time on one line; the same person's
  messages a moment apart grouped under one name), day dividers (rows then show just the time),
  a plain white main list (the village wallpaper is gone), threads and system notes as one-line
  rows, the reply/react/options toolbar at a row's top right, a roomy message box with a toolbar,
  and a wider chat (26rem, 30rem on the widest screens). Your own messages line up with
  everyone's, marked by a yellow edge and "You" (replaces right-aligned bubbles); a message
  that mentions you gets a light yellow wash. A thread's one-line row opens the thread; the
  inline reply box on thread cards is gone. Why: it felt like WhatsApp, not coordinating work.
- 2026-11-12 (Matt), round two: the panel no longer looks like a phone. No black frame round
  the edge or big rounded corners: a slim ink bar on top ("Chat", or "← Chat › Eshmel · Units ·
  2 people" with Fix and "See it in the app" at its right end) and a thin ink band round the
  message box. In the main chat a short faint line in the middle separates one person's turn
  from the next (not inside a run of grouped messages, and not in threads, which have their
  ruled lines).
- 2026-12-23 (Matt, Build 26b): one look for every chat, in every skin. The ink bars, the ruled lines and the smaller words in
  threads are gone: one light line on top, the same white rows with the faint line between turns, the same box
  (docs/forums.md, "One shell"). Why: each place felt like a different one.

- 2026-12-22 (Matt): a message's options are behind a press and hold, like phone chat apps, and authors can edit and remove
  their own messages, with the earlier wording kept for moderators. Why: the toolbar took room on every message on a phone, and
  the kept wording stops someone rewriting a rude message after it's reported.

## Open questions

For Matt to decide.
- Are the moments above right? Which one matters most: asking while building, talking
  about Drafts, or general hanging out?
- Does the proposal above fit: one stream, a thread per thing, threads surfacing as cards?
- Which things get threads: entries and Block setups only, or Pages too?
- A thread with many published Drafts (Eshmel has six) gets a long list of "posted a fix ·
  published" rows. Fold published ones into one line?
- Where outside the Workshop should a thread open: the game app, anywhere on the site, a
  link from Discord?
- Can visitors in the app read an entry's thread, or only villagers in the Workshop?
- Town Hall itself: one room for the whole community, or a room per game plus a general one?
- How should "something's new for you" work: unread marks, replies, notifications?
- Should the Notice Board be part of the chat at all, or only the moderators' queue?

## Later

Ideas raised before, not agreed yet.
- A "Request a game" board (the site-wide chat is the site forum now, `docs/forums.md`).
- The AI spam check (launch mode) and an AI tagger that suggests a message's Page.
- AI drafting from chat: turning a find in the chat into a Draft, always with the author's
  "yes" first.
- A Discord bot that bridges a game's chat.
