# The forums

**Status:** Built 2026-12-22 (Build 26), on Build 25's chat data (docs/chat.md, "Step 6") · **Code:**
`src/lib/forum.ts` (every rule in one place: the Workshop setting, titles, addresses, the path, Rising, empty lines;
tested in `forum.test.ts`), `src/components/forum/` (`GameForum`, `VillageForum`, `PostChat`, `ChatPath`, `parts`,
`usePosts`), the pages `/g/<game>/forum`, `/forum` and `/talk`, `e2e/forum.spec.ts` · **Data:**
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

## Not yet

- Follow buttons, unread marks and the header's count (the data is there: Build 25).
- Editing a post, moving it to another topic, pinning.
- The list reads the newest 200 posts and 1000 messages of a forum; past that it needs a count from the database.
- Topics a moderator adds need a screen (`addTopic` is ready). A Page can't be addressed `forum`: that's the forum's.
