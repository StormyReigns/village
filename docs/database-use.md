# What the site asks the database, and keeping it small

Started 2026-12-27, when the free plan ran over with one person on the site: 5.3 of 5 GB sent out and 1.44 of 1 GB of logs in a
month. Every request also writes about 2 KB of log, so fewer requests save both.

**From 2026-12-30 the database is on the Pro plan with Micro compute** (Matt). The limits that started this page are far away
now (250 GB sent out a month instead of 5; logs kept 7 days; daily backups kept 7 days; the project never pauses). The rules below
stay: they are also why pages are fast, and Vercel, on Pro from 2027-01-01 with a $10 monthly budget that pauses the site when reached, is where the saved-page and cache allowances are the
tight ones now.

## Where it went (one day, 2026-12-27: 31,129 requests)

- **Our server reading whole games again**: about 940 times a day, nearly three quarters of everything sent out. The copies were
  meant to last an hour, but each lived in one server's own memory, and Vercel starts and stops servers all day.
- **Tests, speed checks and Claude's browser on the live site**: about 40% of the requests.
- **People**: about 17%.
- **Not the live line**. The database's most frequent query (2.2 million times) is Supabase checking for changes, about once a second
  while anyone is connected. It's one check however many tables are live, stays inside Supabase, and isn't part of either limit.

## The rules

1. **A server read everyone shares is `'use cache: remote'`**: kept in one place for all of Vercel's servers. Plain `'use cache'` is
   one server's memory. A read that failed is kept a minute (`cacheLife('minutes')`), never an hour: everyone gets that answer.
2. **A whole game is kept packed, as plain letters** (`src/lib/pack.ts`): 108 KB instead of about 750 for Pokopia. Never raw bytes: the first
   version kept those, and they came back from Vercel's cache in a state nothing could open. The live site's search was down until the
   version before was put back (2026-12-27). If a shared copy can't be used, that server now reads the game itself, as before. Vercel's free plan counts that cache in
   pieces of 8 KB, a million read and 200,000 written a month. Past that it stops until the month is over, and the site reads
   the database as before. Watch it in Vercel, Usage, "Runtime Cache".
3. **A build keeps its own copy** (`src/lib/building.ts`): it drew over a thousand pages when this was written, and read the shared one 4,400 times. Entry pages are no longer among them.
4. **What's kept outlives a deploy** only while the file that reads it, and what that file imports, stay the same. So `app-read.ts`
   and `games-read.ts` import little, and nothing that reads `NEXT_PHASE`.
5. **Who's signed in is asked once per page** (`useAccount`, `src/components/useVillager.ts`), and this device remembers it. A read
   that depends on it waits for `useAccountLooked()`, or it's made twice, and asks by `useAskAs()` (Build 77): your id is known before the rest of you, so a new device's
   first page doesn't ask as a visitor and then again. (A moderator's does, once: only the database says they are one, and then they're shown more.) A moderator's powers are never taken from what's remembered:
   those wait for the database.
6. **A signed-out read is a plain request** (`src/lib/supabase/plain-read.ts`): nothing in its headers, so the browser doesn't ask
   permission first. That was 28 of a visitor's 64 requests.
7. **A live line goes where people wait for what it brings**: chats, the Workshop, your notices. Not on a page people only read.
8. **After a vote, only the totals are read**, not the Drafts.
9. **Look, test and measure on the database on this PC** (docs/local-database.md), not on the live site. Since 2026-12-27 nothing here can
   reach the live one by accident. `npm run test:live` asks each question live once a run (`e2e/live-once.ts`), only when Matt asks for it.
10. **A server read gives up after 8 seconds** (`src/lib/supabase/timed.ts`): every one goes through `reader()` or `serverClient()`, never a `createClient` of its own. Writes have no
   limit. A failed read of the games list never replaces the last good one (docs/games.md).

11. **Signed out, a page people read asks nothing every reader would ask alike** (2027-01-01, next).

## Signed out

Every signed-out reader gets the same answer to the same question, so the site asks it once a minute and hands it out: `/api/asked/<what>`, kept by Vercel's edge. What can be asked that way, and the questions
themselves, are in `src/lib/asked.ts`; a part of a page asks with `asked()` (`src/components/asked.ts`), which signed in, or when that answer can't be had, asks the database the very same thing. A new read on a page people only read goes there.

- **At the edge, not in the shared cache** (`'use cache: remote'`, rule 1), on Vercel's Pro plan too (looked at again 2027-01-01). One kept at the edge is handed out without running our code, and keeping it costs nothing. The shared cache
  would run our code for every ask, and charges for each thing it's given to keep ($4 to $6.40 a million, per 8 KB): an answer good for a minute is kept again every minute someone asks. Each region keeps its own in both. What the
  shared cache would give is clearing an answer the moment something is published or taken down. If a minute ever becomes too long, that's the reason to move.
- **A minute is the most anything is behind**, the time an answer waited at the edge counted in (its `Age`): a count, a question, an update taken down.
- **One way to write each address** (`askedOf`): anything extra, doubled or out of order, or Blocks of more than one Page, gets "ask yourself" before any read. Nor is anything half-read handed out: if the votes can't be had, neither can the rest. Someone signed in never sees the kept one. Nor does the Workshop, which is live.
- **The forum home** has no live line signed out (so no "3 here now"), and reads a chat ahead only when it's pointed at or touched. It's read again on coming back to the tab.
- **The front page** has an answer of its own (`/api/asked/front`, `src/lib/front-answer.ts`), since it puts several questions together: the posts any reader's feed could start with (`feedCandidates`; each browser then picks by its own games), their latest
  messages, a poll's votes, and what each thing they hold needs. An entry's card comes from the app's kept copy, without asking. What comes after them (Build 92)
  is asked for eight posts at a time as the reader nears the end, each part a shared answer with one address (`frontPath`: `?page=2`, `?game=<id>&page=1`), 50 parts at most. The first answer says when there's nothing after it, so nobody asks.
- **Entries' chats on the front page** (Build 93): signed out they're in that first answer, one more question a minute for the site. Signed in it's one more (`entry_chats`) a visit, and on coming back to the tab once a minute at most; no live line.
- **Still asked**: an opened entry's videos and its chat's number, and the 7 of a game's forum below.
- **A game's forum** (Build 91, slice 1) has no live line while its list is what's open: no "3 here now", no dots arriving by themselves. It's read again on coming back to the tab, or to the list
  from a chat, once what's there is over a minute old. No chat is read ahead until it's pointed at or touched. "Busy elsewhere" takes its posts from the forum home's kept answer, which has them all while fewer than 200 chats (or
  1,000 messages) are active in 14 days; past that it lacks only those quiet longest. A chat opened from the list is live as always: a post's by its own lines, a Workshop chat by the Workshop's, which reads what the list missed as it
  starts. Questions as it opens 8 → 7, Busy elsewhere's 2 → 0, lines 5 → 0 (Fortune's Weave and Ocarina, local). The 7 left are slice 2 (docs/builds.md). The site forum and Village talk still hold theirs.

| Questions as it opens, signed out | Before | After |
|---|---|---|
| A game's home | 7 | 0 |
| Items | 5 | 0 |
| Units | 8 | 0 |
| An item's own address | 7 | 2 |
| The forum home | 3 and a live line | 0, no live line |
| The front page (Build 90) | its list, its messages, names, counts, Most wanted and a live line | 0, no live line |

After counted on a built copy, before on a dev server without what React asks twice there: `node scripts/perf-signed-out.mjs`. Held by `e2e/database-use.spec.ts`.

A rehearsal on this computer isn't Vercel: after a change to what's kept, ask the live site `/api/find/<game>` and `/api/things?q=...`. The
quick tests do ("the server finds an entry too"); pages alone don't show it, they were drawn during the build.

**The forum home** (Build 62) reads, for you: your chats, the last 14 days' posts once, and which games you build. When each forum was last spoken in is
shared by everyone and kept 5 minutes (`src/lib/forum-times.ts`: one row a forum). Pins only while nothing is busy. At most 8 live lines for who's there.

Held by tests: `e2e/database-use.spec.ts` (rules 5, 6 and 7), `src/lib/rules.test.ts` (5), `plain-read.test.ts` (6), `pack.test.ts` (2).

## The same two minutes, before and after

Home, a game, a Page, a card, then the Workshop's chat, until two minutes are up. Counted in the browser, on the copy with saved answers.

| | Requests | of them asking permission | Sent out | Live lines |
|---|---|---|---|---|
| Signed out, before | 64 | 28 | 129 KB | 7 |
| Signed out, after | 39 | 3 | 103 KB | 4 |
| Signed in, before | 170 | 48 | 295 KB | 16 |
| Signed in, after | 126 | 48 | 194 KB | 11 |

A server that has just started, asked for the same twelve things: 25 reads and 311 KB before, none after.

One run of the quick tests on the live site: about 48 requests from its browsers.

**Build 61** adds, signed in: the hammer's reads on a game's screens (up to 4, and 3 more for staff, at most every 3 minutes). For everyone in a game:
the forum's newest message (one row, on entry and every 2 minutes while the tab shows). No live lines.

**Build 77**: the hammer's news and the bubble's reports are one question as a page opens (`src/components/inbox/unread.ts`; each still asks anew after something you do). Whether
you build the game, and what's there to vote on, are asked together on a device that knew you did (from slice 2 a yes holds for a day), one after the other for everyone else. On a game's own forum nobody asks when it was last
spoken in: the forum tells the tab from the chats it just read. The bell's list stays its own question: it wants the newest of every kind, read or not. Slice 2: a forum's list and "Yours" are one question each (`forum_list`, `my_chats`). If `profiles` ever gets
its `picture` column (`supabase/not-run`), `forum_list` must name it too.

## Checking it on the live site

Who asked, over the last day (Supabase, Logs; `node` is our own server, and the one to watch after a deploy: 8,272 on 2026-12-27):

```sql
select substring(log_attributes['request.headers.user_agent'], 1, 130) as who, count() as requests,
  countIf(log_attributes['request.method'] = 'OPTIONS') as asking_permission
from logs where source = 'edge_logs' group by who order by requests desc limit 20
```

## What's live, and whether it needs to be

| Table | Who listens | Needed? |
|---|---|---|
| `chat_messages`, `chat_reactions` | Every open chat, forum lists, the bubble | Yes |
| `chat_mentions`, `inbox` | The bubble and the bell, signed in | Yes |
| `drafts`, `flags`, `chat_poll_votes` | The Workshop, staff | Yes |
| `staff_messages` | The Staff Room | Yes |
| `questions`, `question_askers` | The Workshop only (every page of a game until 2026-12-27) | There, yes |
| `draft_votes` | Nobody since 2026-12-27 | No. Taking it off the list changes nothing you could measure |

## Pages Vercel saves (Build 74, 2026-12-31)

A saved page is written the first time it's opened after a deploy, and Vercel counts what's written in pieces of 8 KB: 200,000 a month (154,000 were gone by 2026-12-31).

- **Entry pages aren't saved** (Matt's manager, 2026-12-31): `[item]/page.tsx` has no `generateStaticParams`, and a test keeps it so. Saved, a crawl of Fortune's Weave's 519 entries
  would have written about 67,000 pieces (an item is 1.2 MB on disk, a unit or class 0.6), and again after each deploy. Now 20 entries write nothing.
- **What a visit costs**: the server draws it, 28 ms on this PC (3 saved, 86 the first time). It reads the shared, kept copy, so the database is asked nothing new. An item's page is 418 KB
  (382 saved): the list behind the card is left out (`ListsLater`), or it would be 1.7 MB. The card shows at the same moment on a phone.
- **`await connection()`** there keeps Next from sending the page's data twice.
- **Pages are saved**, as before: Fortune's Weave's Items is 284 pieces with its links (152 before), all its Pages together about 1,300. The sitemap lists them, not the entries.
- **Discord and the like** were never given the saved copy: for readers on its list Next draws the page each time.
- **The home, the forum and the Workshop are saved without the game's entries** (Build 84): only the Pages and Blocks, and a version made from the entries
  (`src/lib/whole-game.ts`). The browser gets the entries once, from `/api/entries/<game>?v=<version>`, and keeps them (`useWholeGame`). Posts and the home don't
  wait for them; the home's guides, "Coming up" and search do, as do the forum's Workshop chats and the whole Workshop. If they can't be had, the page says so and offers "Try again". A test keeps them out.
  The page asks for them before its scripts run (`preload`); asked for later, the forum's list filled in steps and jumped.
- **A page isn't drawn again on a clock the first day** (Build 84): the two reads a build keeps (`app-data.ts`, `games-data.ts`) last a day, where Next's own default was 15 minutes. The
  first redraw after a deploy saves a page whole, changed or not: 6,600 pieces if every page is opened, 3,470 now. A publish still refreshes at once; once it has, a page looks again each hour, which writes
  nothing while nothing changed. A game's home and Builders page look each hour (credit), the forum homes every 5 minutes.
- **Measured** on Pokopia's live content, in pieces of 8 KB, before and after Build 84: one field edit 2,386 → 737, a rename 3,480 → 1,039, a visit to the home after a deploy 2,944 → 1,623 on a
  computer and 2,259 → 1,179 on a phone.
- **A game or Page newer than the last deploy** is drawn for each visit by a twin address (`src/lib/fresh.ts`), with its share picture from `/og/page-card/g/<game>/app` or `/page/<page>`. Next, going
  by the games it has seen, asks ahead for such a game's forum the usual way and gets a 404 in the console; the tap opens it all the same. The next deploy ends both.
- **A Page is saved without the game's names** (Build 84): it links its own entries' names at once, and the rest come from `/api/names/<game>` (`entry-names.ts`). A
  renamed entry used to change every Page. A guide asks for its related videos once those names are in.
- **Unknown addresses save nothing** (Build 84, `src/lib/fresh.ts`), and neither do shared maps, plans, sheets and tier lists. A new screen under /g/<game>/ with
  `generateStaticParams` needs its twin there; a test says so. A game or Page added since the last deploy opens as ever, drawn for each visit till the next one.

## Left for later

- The Workshop reads its 200 newest decided Drafts whole: 31 KB, half of what a chat's opening brings, and again whenever a Draft in the
  game changes. Most of that is the Drafts' contents, which could come when one is opened.
- Signed in, each address still asks permission once an hour (48 of 126).
- Pictures come from Supabase's own cache, which has a limit of its own (5 GB) and is far from it.
