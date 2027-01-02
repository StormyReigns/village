# Build 93: an entry's own chat on the front page (the plan)

Matt's pick 3A (pictures 19): an entry's chat that holds a poll or a picture is a card among the front page's posts. What it does now: `docs/home.md`, "An entry's chat". This page is why.

## What the database returns
`entry_chats(days, each)`, a new function beside `forum_list` (`20270203000000_entry_chats.sql`). Apart from it on purpose: every forum asks `forum_list`, and none of them wants these.
One line a chat: the entry's id, name and Page, its newest poll or picture, how many answered since, who spoke last and when, and the names its messages are kept under (an entry's chat holds its updates' too). The words
themselves are read as a post's are (`readFeed`), so the same rules decide who sees them. It only reads, as whoever asks. Two small indexes: what's said in entries' chats, and the messages with a poll or a picture.
It starts from what was said lately in each launched game's entry chats, so nothing said elsewhere, or in a busier game, takes their room. Up to 12 a game, 60 in all; the site picks 12.

## How the front page takes it
- **Signed out**: in the first shared answer (`front-answer.ts`), as `chats`. Later parts have none. Entries the app's own copy doesn't have, or hides, are dropped there too.
- **Signed in**: one more question beside the posts' (`useEntryChats`). Kept on the device like the posts, so the order is settled before anything is drawn.
- **Until the SQL has run** the database doesn't know the function: there are no such cards, and the posts are as before. So the two can go live in either order, SQL first as always.

## The choices made
| Question | Taken |
|---|---|
| Where among the cards | The second of every four (`withChats`). A post always leads, and no four in a row hold two. A lot is still eight cards, so each takes a post's place; that post comes in the next lot |
| How many | 12 in all (`FEED.chats`), one from each game before a second from any. Your games' first, then the newest talk. After about 48 cards it's posts only |
| How old | Spoken in within 14 days, as "lately" means everywhere on the page. An older picture comes back when somebody answers it |
| Two polls in one chat | The newest poll or picture is shown. Only what was said after it is under it and counted |
| A picture marked as a spoiler | Doesn't count; an older one may |
| A walkthrough's steps, a Block's chat, an update of nothing yet | Left out: not an entry's own chat |
| Made-up villagers | Never, not even for staff |
| A picture staff took down or swapped | Doesn't count; an older one may. One only blurred while they look does, blurred as everywhere |
| A declined update's talk | Counts: it's in the entry's chat when that's open too. A removed update's doesn't |
| A held message | Never given, to staff either |
| A poll that has ended | Stays, with its winner, while it's talked about |

## What it costs
- **Signed out**: nothing more from a reader's browser. The site asks one more question a minute at most, and the first answer grows by up to 12 chats (a name, a few messages and a slim entry each; not measured).
- **Signed in**: one more question a visit and on coming back to the tab, once a minute at most, and one or two a game for the entries' pictures. No live line: a new answer shows on coming back, or when a post is talked in.
- **The database**: it looks at the newest 2,000 things said in each game's entry chats within the 14 days, by their index.
