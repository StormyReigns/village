# Errors that reach Matt

When the live site breaks for somebody, it's written in the Staff room's **Trouble** list (Build 88), and a short message lands in a private Discord
channel (audit A10-1). Both from 2027-01-01, free, no new service. The list starts with its SQL. The channel is off until its address is set on Vercel; either works without the other.

**Code:** `src/lib/oops.ts` (what may be said), `oops-send.ts` (how seldom, and the message), `oops-server.ts` (the address, and the database), `oops-browser.ts`,
`src/instrumentation.ts` (the server's errors), `instrumentation-client.ts`, `src/app/api/oops` (the browser's way in), `Trouble.tsx` and
`global-error.tsx` · the list: `src/components/staff/TroubleList.tsx` · **Tests:** `oops.test.ts`, `e2e/oops.spec.ts`, `e2e/mods.spec.ts`,
`supabase/tests/trouble-check.mjs` · **SQL:** `20270201000000_trouble.sql`

## The list in the Staff room

- **One line, "Trouble · 3 errors in 14 days", under "Needs you"**, and only when there are any. It opens to what broke, in a browser or on the server, the page, how many times, when last,
  and the deploy; "For a fix" opens the stack. One row per error, whatever page it's on and whatever numbers are in it, newest first.
- **Read as the Staff room opens, and again on coming back to it**: the page in sight again, or its Tools tab picked. Nothing asks by a timer. While it has a row, "Nothing waiting in your games" isn't said above it.
- **For the ArchMods and the Admin.** They run the site, can bring a deploy back or call someone who can, and see when "it's broken for me" in the chat is real. A game's mods can do nothing with it, so they aren't shown it.
- **Kept 14 days** from the last time, then cleared by the daily job. 100 from browsers and 100 from the server at most: the one that's been quiet longest makes room.
- **Nothing more is kept than Discord is told**: below, "What a message says". Only the live site's, not a preview's.
- **The number is at least that.** A loop is counted on the server it's on and written down once a minute, so its last seconds can be missing.
- Only the site's server writes it, and only through `keep_trouble`. Nobody reads or writes the table directly.

## Turning it on (Matt)

1. **Make the channel.** In your own Discord server, press + to create a text channel, call it "village-errors" and switch **Private Channel** on.
2. **Make its address.** Open the channel's settings (the gear beside its name), then **Integrations**, **Webhooks**, **New Webhook**, **Copy Webhook URL**.
   Treat it like a password: anyone who has it can write in that channel. Don't paste it in a chat.
3. **Give it to the site.** On Vercel: the Village project, **Settings**, **Environment Variables**, add one. Name: `ERRORS_DISCORD_WEBHOOK`. Value: what you
   copied. Mark it sensitive and tick **Production** only. Save. It starts with the next deploy.

**To see that it works**, on the live site's page, in the browser's console: `setTimeout(() => { throw new Error('Trying the errors channel') })`. A message
should be there within a few seconds. **To turn it off**, delete the webhook in Discord, or the variable on Vercel (from the next deploy).

## Is it working?

- **The Staff room says when it isn't**, to the Admin only, in a quiet line under Trouble, one for errors and one for serious reports. Nothing is shown while both work.
  - "are off: the site has no Discord link": the deploy that's running has no such variable. A variable added or changed on Vercel starts with the **next** deploy, and only where **Production** is ticked. A shared variable has its own ticks: on 2027-01-01 both were on Preview only, so nothing came.
  - "are off: the link isn't a Discord webhook": something else was pasted.
  - "are off: Discord doesn't know the link any more (404)": the webhook was deleted or made again. Copy its new address to Vercel.
  - "may not arrive": Discord is busy or can't be reached just now. Look again later.
- **How it knows:** each time the Admin opens the Staff room, the site's server asks Discord about the link (a plain read, which posts nothing). So it's how things are now, not how the last message went, and it needs no table.
  Nothing shown, and still no message? Then the link works, and the message was held back ("How seldom") or Discord's own notifications are off.
- **The link never leaves the server**: only what's wrong does (`/api/pushes`, which checks with the database that it's the Admin asking). Anyone else is refused (403), on every copy of the site; only the live one asks Discord, and elsewhere the Admin is told nothing.
- **Vercel's log says it too**, once for each server, when a link is missing.

**Code:** `push-check.ts`, `/api/pushes`, `src/components/staff/PushCheck.tsx` · **Tests:** `push-check.test.ts`, `e2e/mods.spec.ts`

## What a message says

Where it broke (a browser or the server), the page's path, the error's name and first line, the top four steps of its stack, the deploy, and how many
like it were held back. **Never** a cookie, an address (IP), or anything after a "?" in the address. Cut out, in the browser before it's sent and again on the server: a profile's
username, the names of shared plans, maps, sheets and tier lists, emails, links, ids, and whatever an error quotes (often what was being read), unless it's
the code's own word ("reading 'name'"). A name an error says without quotes would come through, so **don't write a player's words into an error's message**.

## How seldom

- The same error once in 10 minutes, whatever page it's on and whatever numbers are in it.
- 30 an hour in all. A browser can use 20 of them, so made-up ones never keep the server's own out.
- From one page load 3; from one visitor 10 in 10 minutes. The way in takes only those five short fields, and turns away other sites' pages.
- **A script can pretend to be one of our pages.** The worst it can do is use up the browser's share (20 an hour) with short text, shown in a code box where
  nothing is a link or a mention. So a message marked "In a browser" may be made up. The server's share is kept apart.
- Discord says "slow down", or the channel is gone: quiet for 10 minutes.
- **One count for every server** Vercel runs, in the same table (Build 88). When the database can't be reached, which is when errors come, each server counts for itself, asks again after a minute, and Discord still hears.
- New errors kept in an hour: 20 from browsers, 60 from the server.

**Left out**: a page left mid-way, a phone with no signal, browser add-ons. **Not told of**: what the code catches and carries on from
(`console.error` in Vercel's log), and errors inside the database.
