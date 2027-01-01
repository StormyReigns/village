# Errors that reach Matt

When the live site breaks for somebody, a short message lands in a private Discord channel (2027-01-01, audit A10-1). Free, no new service.
It's off until the channel's address is set on Vercel; off, nothing is sent and nothing else changes.

**Code:** `src/lib/oops.ts` (what may be said), `oops-send.ts` (how seldom, and the message), `oops-server.ts` (the address), `oops-browser.ts`,
`src/instrumentation.ts` (the server's errors), `instrumentation-client.ts`, `src/app/api/oops` (the browser's way in), `Trouble.tsx` and
`global-error.tsx` · **Tests:** `oops.test.ts`, `e2e/oops.spec.ts` · **SQL:** none

## Turning it on (Matt)

1. **Make the channel.** In your own Discord server, press + to create a text channel, call it "village-errors" and switch **Private Channel** on.
2. **Make its address.** Open the channel's settings (the gear beside its name), then **Integrations**, **Webhooks**, **New Webhook**, **Copy Webhook URL**.
   Treat it like a password: anyone who has it can write in that channel. Don't paste it in a chat.
3. **Give it to the site.** On Vercel: the Village project, **Settings**, **Environment Variables**, add one. Name: `ERRORS_DISCORD_WEBHOOK`. Value: what you
   copied. Mark it sensitive and tick **Production** only. Save. It starts with the next deploy.

**To see that it works**, on the live site's page, in the browser's console: `setTimeout(() => { throw new Error('Trying the errors channel') })`. A message
should be there within a few seconds. **To turn it off**, delete the webhook in Discord, or the variable on Vercel (from the next deploy).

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
- **The counts are each server's own.** Vercel runs more than one copy when it's busy, so a bad hour could bring 30 from each. One count for all would need a small table.

**Left out**: a page left mid-way, a phone with no signal, browser add-ons. **Not told of**: what the code catches and carries on from
(`console.error` in Vercel's log), and errors inside the database.
