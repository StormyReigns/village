# What the site asks the database, and keeping it small

Started 2026-12-27, when the free plan ran over with one person on the site: 5.3 of 5 GB sent out and 1.44 of 1 GB of logs in a
month. Every request also writes about 2 KB of log, so fewer requests save both.

**From 2026-12-30 the database is on the Pro plan with Micro compute** (Matt). The limits that started this page are far away
now (250 GB sent out a month instead of 5; logs kept 7 days; daily backups kept 7 days; the project never pauses). The rules below
stay: they are also why pages are fast, and Vercel is still on its free plan, where the saved-page and cache allowances are the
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
3. **A build keeps its own copy** (`src/lib/building.ts`): it drew over a thousand pages when this was written, and read the shared one 4,400 times. From 2026-12-30 one entry link per game is
   drawn ahead; every other is drawn on its first visit.
4. **What's kept outlives a deploy** only while the file that reads it, and what that file imports, stay the same. So `app-read.ts`
   and `games-read.ts` import little, and nothing that reads `NEXT_PHASE`.
5. **Who's signed in is asked once per page** (`useAccount`, `src/components/useVillager.ts`), and this device remembers it. A read
   that depends on it waits for `useAccountLooked()`, or it's made twice. A moderator's powers are never taken from what's remembered:
   those wait for the database.
6. **A signed-out read is a plain request** (`src/lib/supabase/plain-read.ts`): nothing in its headers, so the browser doesn't ask
   permission first. That was 28 of a visitor's 64 requests.
7. **A live line goes where people wait for what it brings**: chats, the Workshop, your notices. Not on a page people only read.
8. **After a vote, only the totals are read**, not the Drafts.
9. **Look, test and measure on the database on this PC** (docs/local-database.md), not on the live site. Since 2026-12-27 nothing here can
   reach the live one by accident. `npm run test:live` asks each question live once a run (`e2e/live-once.ts`), only when Matt asks for it.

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

A page is saved the first time it's opened after a deploy, and Vercel counts what's written in pieces of 8 KB. Measured on a built copy, by what lands on disk (Vercel may
count less, if it squeezes them first):

| | Saved | Pieces |
|---|---|---|
| An item of Fortune's Weave | 1.2 MB | about 152 |
| A unit or a class | 0.6 MB | about 80 |
| The Items Page | 2.2 MB (1.2 before its links) | 284 (152 before) |
| **Every page of Fortune's Weave** (519 entries, 11 more) | about 530 pages | **about 68,000** |

Most of an entry's page is the whole Page's data, saved again with each entry. So the sitemap leaves entries out, but their links are in each Page now, and a crawler may follow them.
**Entry pages can be served unsaved**: without `generateStaticParams` in `[item]/page.tsx` nothing is written per entry, and a crawler still reads every word (tried, 2026-12-31). The price is
some work by the server on each visit, and the page sent grows from 382 KB to 1.7 MB unless the list behind the card is left out there too. Not done: for Matt to decide.

## Left for later

- The Workshop reads its 200 newest decided Drafts whole: 31 KB, half of what a chat's opening brings, and again whenever a Draft in the
  game changes. Most of that is the Drafts' contents, which could come when one is opened.
- Signed in, each address still asks permission once an hour (48 of 126).
- Pictures come from Supabase's own cache, which has a limit of its own (5 GB) and is far from it.
