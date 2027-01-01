# The database on this PC

Since 2026-12-27, everything run on Matt's PC uses a Supabase on that PC: `npm run dev`, the builds, every test and the speed checks.
Building costs the live project nothing. The live site stays for looking at the real thing on a phone.

It runs in Docker Desktop, is built from `supabase/migrations`, and holds made-up content only.

## Every day

| To | Run |
|---|---|
| Work on the site | `npm run dev`. It starts the database first if it isn't running, and runs any new migration |
| Put everything back as it was | `npm run db:reset`: rebuilt from the migrations and filled again, under a minute. Not while browser tests run (it refuses) |
| See the addresses and who you can sign in as | `npm run db:status` |
| Free the memory (about 1 GB) | `npm run db:stop`. Its content stays |

- **Signing in**: use one of the addresses `db:status` lists, such as `juniper@example.com`, who runs the village. The email lands in the
  local inbox, at the address printed after "Emails". Press the link there.
- **After changing a migration that already ran here**, or the content: `npm run db:reset`. A new file only needs `npm run dev` again.
- **If tests fail oddly after you've played around in the local site**: `npm run db:reset`. They look at the same database.
- **To change the made-up content**: `scripts/local/fill.ts` (players, suggestions, chat, map pins), `scripts/local/ocarina.ts` and
  `scripts/local/pictures.ts`. Fortune's
  Weave is the repo's own starter content (`supabase/seed-app.sql`). Never copy anything from the live database into it.

## On your phone

`npm run dev`, then open the address it prints after "Site" (http://10.0.0.104:3000 on 2026-12-27) with the phone on the same Wi-Fi. If
that number ever changes, stop `npm run dev` and start it again. To sign in there, open the inbox on the phone too (the same number, ending in
:54324) and press the link in the email. It's for a home network: anyone on the Wi-Fi can open all of it. If the phone can't reach it,
Windows' firewall is the likely reason: Node.js and Docker have to be allowed on the kind of network the Wi-Fi is set to. On 2026-12-27 both
were (Public).

What a phone won't do there, because it isn't https:

- install the app or work offline
- copy buttons and the phone's share menu

These don't work on this PC at all, https or not: signing in with Discord, posting to a Discord server, and timers (the weekly Market
Day, system lines in the forums). To try a timer, call its function by hand.

## The live database, on purpose

Its keys are in `.env.live`, which only the commands ending in ":live" read:

| | |
|---|---|
| `npm run dev:live` | The site on this PC, with the live database. What you change there is real |
| `npm run test:live` | The quick browser tests on the live site. Only when Matt asks |
| `npm run db:check:live` | Whether the live database answers |
| `npm run backup:live` | Our own copy of the live site, pictures included. It only reads (docs/backups.md) |
| `npm run seed:live -- counts` | The made-up villagers on the live site (`add`, `remove`, `counts`, `show`, `check`) |

Anything else that tries stops with a message saying so. Three locks (`scripts/local/only-local.mjs`): the site won't start with a live
address in `.env.local`; the tests' programs can't look up a Supabase project's address; nor can the tests' browsers, or the live
site's.

`.env.local` is written by `scripts/local-db.mjs`. Neither file is ever committed.

## How it differs from live

- Nothing is left out: `supabase/migrations` holds only what was run on live, or is next to be. Two files that never were are in
  `supabase/not-run` (its README), which nothing reads.
- Whether the folder still builds what live has: `npm run db:compare` (docs/db-compare.md).
- The Supabase command-line tool is never linked to the live project. Live has no list of which migrations ran, so a push from it would
  try them all again. SQL still goes to live by hand, in the SQL Editor.
- The local gateway is taught one thing the live one does: to take the public key out of an address (`openGate`).
- Timers are switched off after every start (`supabase/local/after.sql`).

## Setting it up on another PC

Docker Desktop and Node, then `npm install` and `npm run db:start`. The first start downloads about 5 GB.
