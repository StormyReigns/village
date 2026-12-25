# Discord (the second integration)

**Status:** Posts live (2026-11-09; Matt's test post arrived). Communities live (2026-11-09;
SQL run by Matt) · **Chat:** `Village · Discord` · **Mockup:** none yet ·
**Code:** `src/lib/discord.ts` (checking webhook links; tested), `src/components/discord/DiscordCard.tsx`
(the moderator's setup card), `src/lib/communities.ts` (reading invites and links, Discord's
answer, the order; tested), `src/components/communities/` (the home card, the sheets, the
moderators' queue), `src/app/api/discord-invite/[code]/route.ts` (asks Discord about an invite,
kept for a day) · **Database:** `supabase/migrations/20261111000000_discord_posts.sql` (run) and
`20261111120000_communities.sql`, both reviewed by the hub. Share cards (Part 3): `src/lib/share-card.ts`,
`og-share.tsx`, `share-facts.ts`, `og-answer.tsx`, `answer-layout.ts`, `share-version.ts`, `discord-embed.ts`, `share-embed.ts`,
`src/app/og/`, `ShareButton.tsx`, `src/components/capture/`.

Not a Block: two parts that connect a game's app to the Discord servers its players already
use. Written up here with the Blocks because it's built like one.

## What it's for

Matt (2026-11-08): "Discord announcements; yes. Might also be a way for communities to
advertise themselves on the app?"

Players of a game already gather on Discord. Village works best when the two feed each other:
- **Out to Discord**: when the app gets better, the game's Discord hears about it, with a link
  back. That brings players to the app, and it's thanks to whoever found the fix.
- **In from Discord**: a player in the app who wants to talk about the game (find a co-op
  partner, argue builds, ask live) finds the good servers right on the game's home, and the
  servers get new members.

### The moments (from the intuitive-design steps)

Real-world signal (general knowledge of how Discord communities run, not a fresh study):
announcement channels that post every small change get muted; one tidy post a day or a week
gets read. Moderators of a server are protective of it: they don't want a bot pinging
everyone or posting anything they didn't choose. Server lists elsewhere are full of dead
"Invite invalid" links, adverts for unrelated servers, and some not safe for work.

| | Reading Discord: "oh, that's new" (primary, posts) | Setting up: "hook up our server" | Looking for people: "where do players hang out?" (primary, listings) | Listing: "put our server on there" |
|---|---|---|---|---|
| **Who** | A player in the game's Discord | A Village moderator who also runs (or helps run) the game's Discord | A player in the app | Whoever runs a Discord server for the game |
| **Trigger** | A post appears in the announcements channel | Matt asks them, or they see the option on the Notice Board | Wants to talk about the game, team up, or ask something live | Sees "Communities" on the game's home |
| **State** | Scrolling, half paying attention | Careful: it's their server | Curious, open | Hopeful, a bit promotional |
| **What they know** | The game, maybe not Village | Discord's server settings | The game; not which servers are good | Their server and its invite link |
| **Done looks like** | Taps the link, lands on the new thing in the app | Pasted the link, a test post showed up, chose what gets posted | Joined a lively server that fits them | Their server shows on the game's home with its real name, icon and members |
| **Time** | A glance | Under 2 minutes, once | Under 30 seconds | Under a minute to send, then waits for approval |

What this means for the design:
- **Few, tidy posts.** Village gathers what happened and posts once when things go quiet,
  never a stream. A busy Market Day is one post with a list, not twelve.
- **Every post leads somewhere.** Each line links straight to the entry in the app.
- **Nothing pings anyone, ever.** No @everyone, no @here, no role or member mentions.
- **The server owner stays in control.** Their moderator chooses what gets posted, can send a
  test, and can unplug it any time. Removing the webhook in Discord stops it too.
- **Listings show only what Discord itself says.** Name, icon and member count come from
  Discord, not typed by the lister, so they can't be faked, and a dead invite disappears.
- **A clear "who's good" signal.** Players recommend servers; the best rise (Standouts).

## Part 1: Posts out to Discord

### What a Discord reader sees

One post from "Village" (with the Village logo as its picture), as a card in Village yellow:

> **New in the Fortune's Weave app**
> • [Goliath · How to recruit](…) · found by stormy
> • [Cai · STR growth fixed](…) · found by mira
> • [Iron Lance](…) (new) · found by dex
> *Built by players · village*

- One line per change, the entry's name linked to it in the app, and who found it.
- Spoiler entries say "A spoiler (tap to see)" instead of their name.
- More than 10 changes: the first 10, then "and 4 more", linking to the game's home.

### What gets posted (moderators choose)

| Kind | Post | On by default |
|---|---|---|
| **New in the app** | Drafts that were published, gathered into one post | Yes |
| **New videos** | "New video on Goliath: *title* by *channel*", only once it's been live an hour (the adder's delete window) and not taken down | No |
| **Help wanted** | Saturday: "Market Day is tomorrow: 6 Drafts need votes, 3 questions need answers" with a link to the Workshop | No |
| **Market Day thanks** (`spotlight`, built 2026-12-12, docs/rewards.md) | Sunday evening (Monday 04:00 UTC): "Market Day thanks · Fortune's Weave", that week's builders by name with their counts, names linked to profiles, the title to the game's credits page. Nothing in a quiet week | Yes |

Answered questions are already covered: an answer that updates the app is a published Draft.

### Batching

Changes wait in a queue. Village posts a game's queue once nothing new has joined it for
10 minutes, and never later than an hour after the first change. A moderator publishing 12
Drafts on Market Day makes one post.

### Setting it up (moderators only)

On the Notice Board, moderators see a **Discord** card: "Post updates to your Discord".
1. In Discord: Channel settings → Integrations → Webhooks → New webhook → Copy URL. (The card
   shows these steps.)
2. Paste it into the card. Village checks it's a real Discord webhook address and saves it.
3. "Send a test" posts "Village is connected. Updates from the Fortune's Weave app will show
   up here." within a minute.
4. Tick what gets posted.

After saving, the link shows only as "Connected · …a1B9". It can be replaced or removed,
never read back, even by moderators. If Discord says the webhook was deleted, the card says
"Discord no longer accepts this link" and posting stops until a new one is pasted.

### How it's kept safe

- **The webhook link is a secret**: anyone holding it can post in that channel. It's stored in
  a table nobody can read (row-level security on, no read rule, and access revoked), and only
  the database's own functions touch it.
- **The database sends the posts itself** (Supabase's `pg_net` for the web request and
  `pg_cron` for the once-a-minute check). The link never leaves the database, not even to our
  own server, so we don't need a master key on Vercel. (The other way, posting from Vercel,
  would need Supabase's secret key there: one key that bypasses every rule, a bigger thing to
  leak than a webhook.)
- **Only that game's moderators** set, change, test or remove its webhook; every save checks
  the address is `https://discord.com/api/webhooks/<id>/<token>` (discordapp.com, ptb and
  canary are accepted and saved as discord.com).
- **Only public app content** goes out: entry names, Page names, public usernames, links.
- **No pings**: every post sends `allowed_mentions: { parse: [] }`, and "@everyone" and
  "@here" are broken up in the text anyway. Names are escaped so they can't fake a link.

## Part 2: Communities on the app

### What a player sees

On the game's home, a **Communities** card with the top three listings. A Discord server shows:
- the server's own icon (a rounded square: servers aren't entries, so not a piece), its name,
  "1,204 members · 230 online", and the lister's one-line pitch ("Co-op runs every Friday");
- an "Official" tag when Discord marks the server as verified;
- **Join**, which opens the invite in Discord.

Other communities (a subreddit, a forum) are plain links: a name the lister types, the site's
address shown under it ("reddit.com/r/FortunesWeave"), the pitch, and **Visit**. No icon or
member count, because Reddit now wants an app key for those.

"See all 6" opens a sheet with every server, best first (Standouts), each with "Recommend"
and "Not for me" (signed in; totals hidden until 5 votes). At the bottom: "List your community".

A game with no listings shows a quiet "Got a Discord for Fortune's Weave? List it" instead.

### Listing a community

"List your community" opens a short sheet: paste a Discord invite or a link. For Discord,
Village asks Discord about it
and shows the card as it will look ("Is this the one?"), then a one-line pitch (up to 100
characters) and "Send for approval". It needs signing in. Turned away with a plain reason:
- an invite that expires ("Make an invite that never expires: Invite people → Edit invite
  link → Expire after: Never");
- a server Discord marks as age-restricted;
- a server already listed for this game.

Other links must be a plain web address (https), not a link shortener, and get a typed name.

Moderators see waiting listings on the Notice Board with Approve or Decline (with a reason
that goes to the lister's inbox). Approved, it shows on the game's home.

### Staying fresh

- What Discord says about an invite is kept for a day, then asked again, so member counts stay
  close and renamed servers update themselves.
- If Discord says the invite no longer works, the listing hides itself, moderators see "Invite
  stopped working", and the lister gets an inbox note asking for a new link.
- Listings can be reported with the flag, like everything else; moderators can take one down.

## Part 3: Shared links in Discord (share cards, 2026-12-12)

Matt (2026-12-12): "a critical feature of the site": a Block or entry pasted in Discord should look
great. What a shared link shows:

- **The card picture** (`src/app/og/[game]/[page]/[item]/route.tsx`, drawn by `src/lib/og-share.tsx`):
  a layout per kind of Block. People and things (Characters, Classes, Items) get a portrait grid
  (14 at most, the last "+N"), with a weapon type's symbol where there's no picture and initials
  only where there's neither. Places, guides and events get two columns of rows. A Tier list gets
  the community list: S, A, B... rows in the tier colors, up to 9 portraits a row then "+N", and
  "1 list so far" or "N lists"; with no lists, "No lists yet. Add yours."
  Every card says "Updated Dec 12, 2026": when the content last changed (the newest published
  edit, or the newest submitted list for a Tier list), never when the picture was drawn.
- **An entry gives the whole answer** (Matt, 2026-12-12: "give viewers the answer without visiting the
  site"). Its key facts are defined in one place, `src/lib/share-facts.ts`: built from the Block's own field
  setup (so a new kind of Block gets a good card by default), with a short recipe per Block type saying
  what comes first and what a field is called on a share. A unit: its role ("Clan leader") as the line,
  then "Recruit" (one route per line), "Joins" (a When field, or a description that reads as a time, like
  "Appears around 5/29."), and its numbers under the chart's own name ("Stat Growths"). Items lead with
  where to get them, classes with what they take, guides with their steps. Spoiler fields never show.
  - The card picture (`src/lib/og-answer.tsx`, laid out by `src/lib/answer-layout.ts`): portrait, name,
    line, Built by and Updated, then every answer as white boxes and the numbers as small tiles, in one to
    three columns with the text as large as fits. Only when even the smallest text can't fit does the
    longest answer end in "+N more". A weapon without a picture keeps its rank card.
  - The embed: the portrait beside the heading and line (a Section with a Thumbnail), each answer as its
    own text block with a bold label, the numbers as a small grid in a code block, "Updated", and both
    buttons. No card picture (Discord would show two cropped pictures). Discord's component embeds have no
    classic "fields" or inline columns, so this is the closest match.
- **Never "Not found".** A link whose Block can't be found, an error or a slow database still
  draws a plain card with the best name we have, and logs `[share card]` on the server.
- **Spoiler-safe.** Only what a signed-out visitor sees by default is named, pictured or counted
  (the Units card says 55, not 67).
- **The description**: "Updated Dec 12 · " then one sentence and a count ("· 55 units"), or the
  tiers as text ("S: Eshmel, Cai · A: ... · 1 list so far"), under 300 bytes (Discord cuts at 350).
- **Versioned links.** Share buttons copy a link ending in `?v=<7 letters>`, a fingerprint of what
  the card shows (`src/lib/share-version.ts`): an edit or a new list changes it, so a share after a
  change gets a fresh card instead of Discord's cached one (about 30 minutes). The card picture
  and the embed carry the same version and are kept for a year; other copies for five minutes.
  Opening a link whose version is older than now shows "Updated since this link was shared" under
  the Block's header. Other `?v=` values (`?v=2`) are ignored.
- **Discord's component embed**, one shape for everything shared (Matt, 2026-12-12: the Alexandra embed
  "is perfect, apply everywhere"): the heading and one short line with a small picture beside them (a
  Section with a Thumbnail), the answer as tidy text blocks with bold labels and bold line leads
  ("**Cai**: Support 2", "**S** · Eshmel"), "Updated <t:…:R>", and two link buttons. No gallery of cropped
  pictures. Built and checked in `src/lib/discord-embed.ts`; `factsEmbed` in `src/lib/share-embed.ts` fills it
  from the key facts (`src/lib/share-facts.ts`): entries (above), Blocks (a sentence, then entries grouped by
  the Block's first filter, numbered for guides and timelines), tier list Blocks ("Community list", one line
  per tier), whole Pages (each Block in a line), a player's shared tier list and a shared party (each unit
  and its planned classes). Blocks and entries at `/og/…/embed?v=`; Pages, shared lists and parties at
  `/embed/page|tiers|plans/…` (`src/lib/share-more.ts`). Linked from the head (`discordEmbedIcons` in
  `src/lib/site.ts`), since Next.js only writes meta and link tags there. Under 3,000 bytes; the Open
  Graph tags stay as the fallback.
- **The share menu** on every Block and entry: "Copy link" (phones: "Share link") and "Copy as image", on
  computers and phones alike (2026-12-24; it was left out on phones before). Phones also get "Download image", and
  it takes Copy's place in browsers that can't copy pictures. A copy the browser refuses saves the file instead,
  and says so. "Share card" (the summary card picture as a file) was
  taken out (Matt, 2026-12-12: "not useful"); the card still shows under every pasted link. Near the bottom of the
  screen the menu opens upward; on a phone it's a sheet over the whole page, above any sheet the button sits in.
  Every card that opens has one (audit 2026-12-12): a Block's header, entry panels, character cards, open guides,
  Timeline entries, a map place's sheet, and a unit's sheet in a tier list. A map region's sheet has none: a
  region is a group of places, with no address of its own.
- **Copy as image** (Matt, 2026-12-12: "a full, literal picture of it"; `src/components/capture/capture.ts`, with
  modern-screenshot): the real component the page shows, in the current skin, copied into a hidden frame 800px
  wide that loads the site's own styles, so phones and computers make the same picture; drawn at 2x. The element
  is the nearest `data-capture` around the button (a Block's panel, a character's card, an entry's sheet, an open
  guide). Controls are left out (`data-capture-hide`: share and nav buttons, counters, Suggest a fix, votes,
  Mark as got...). Folded parts open while it's taken (`useCapturing` in `capturing.ts`: See all, more videos,
  a band's details, all the classes that fit), then fold back; spoilers stay covered. Scrolling parts are let out
  to full length; sideways rows of chips wrap; sideways grids keep the page's fade. Over 2,400px, it's cut with a
  fade and "Continued in Village". A slim footer: the Village mark, the game, "Built by …" and "Updated …"
  (`/api/share-footer/…`, the same as the share card). Fonts and pictures are waited for. Pictures from other
  sites load with CORS (our storage and YouTube thumbnails allow it), else through `/api/picture`, our own proxy
  for a short list of picture hosts (YouTube, Discord's CDN, Google avatars, our storage); any that still fail are
  named in the message. A playing YouTube video (an iframe) is left out. Says "Copied, paste it in Discord", or
  what failed. About 2 to 4 seconds. Checked in `e2e/share-cards.spec.ts` (a PNG on the clipboard on a computer
  and a phone, a saved PNG on a phone, and both fallbacks).
  - Known gap: a picture's layout follows the 800px frame, but parts that are drawn by measuring the screen in
    code (not CSS) keep their on-screen size.
- **Speed**: Discord allows 10 seconds for the page and pictures together. Portraits are small
  (72 to 170 px), fetched together with a 2.5 s deadline, cached for days; the whole card has 6 s
  before it falls back. A card takes about 0.1 to 0.4 s once portraits are cached, under 2 s cold.
- **Checked by** `e2e/share-cards.spec.ts` (runs with `npm run smoke`): every Fortune's Weave
  Block page, signed out: its title, a dated description that isn't "0 entries", and a card that's
  a real PNG for the current version, not a fallback.
- **Database**: `20261212120000_tier_list_stamp.sql` adds `tier_list_stamp(game, block)`, when the
  community list last changed (a date only). Run by Matt 2026-12-12. (Without it, a Tier list's
  date falls back to the newest edit among what it ranks.)

## Data (planned)

New tables, so Matt runs SQL (reviewed by the hub first). Checked in
`supabase/tests/schema-check.mjs`.
- **discord_hooks**: one per game: the webhook link, its last 4 characters, which kinds to
  post, whether it's working, the last error, who set it and when. No read rule for anyone.
- **discord_outbox**: the queue: game, kind, the line to post (built from public content),
  when queued, when sent. No read rule for anyone.
- Functions: `set_discord_hook`, `remove_discord_hook`, `discord_hook_status` (moderators
  only; returns the last 4 and settings, never the link), `discord_send_test`, and
  `discord_flush` (run by pg_cron every 2 minutes from `20261231600000_background_load.sql`, and by a test as it's sent:
  posts each game's queue when it's ready, notes failures; does nothing when nothing waits). A trigger on Drafts queues a line when one is published.
- **communities**: game, kind (Discord or link), the Discord invite code and guild id (so a
  server is listed once per game) or the link and its typed name, pitch, who listed it, status (waiting, live, declined, broken, removed), who decided.
  **community_votes**: one per player per listing, +1 or -1, totals shared through a tally
  view. Flags can point at a listing. Rate limit: 5 listings a day.

## Shared parts (ask the hub first)

- **The database**: the new tables and functions, a trigger on Drafts, flags pointing at a
  listing, and turning on `pg_net` and `pg_cron` (Matt runs the SQL).
- **The Workshop**: the Discord card on the Notice Board, and waiting listings there
  (`Workshop.tsx`, `useWorkshop.ts`).
- **The game home**: the Communities card in `AppHome` (`src/components/app/PageView.tsx`), shown once one is listed; until then a "Got a Discord or a subreddit?" row in the home's "Help build" box (`ListCommunityRow`, 2026-11-28).

## Build plan

1. **Posts out, "New in the app" only** (done, live 2026-11-09):
   `supabase/migrations/20261111000000_discord_posts.sql` (hooks, outbox, the Draft trigger, the
   flush; reviewed by the hub, run by Matt) and the Discord card on the Notice Board
   (`src/components/discord/DiscordCard.tsx`) with paste, test, kinds and disconnect. Matt's test
   post arrived. To stop the timer: `select cron.unschedule('village-discord-flush');`
2. New videos and help wanted, as ticks on the card.
3. **Communities** (built 2026-11-09): the invite lookup, the card on the home (after the
   "reasons to come back" cards), "List your community" with "Is this the one?", Recommend and
   Not for me, reports and taking down from the "⋯", and on the Notice Board, waiting listings
   (Approve, Decline with a reason) and reported ones (Take it down, Dismiss). Approving or
   declining goes to the lister's inbox. **SQL for Matt:** `20261111120000_communities.sql`.
4. Rechecking invites and the "stopped working" path. For now a dead, expiring or
   age-restricted invite is simply not shown (Discord's answer is kept for a day); moderators see
   why on a waiting listing, but nobody is told when a live one stops working.

## Decisions

- 2026-11-09: posts are sent by the database itself (pg_net and pg_cron), so the webhook link
  never leaves it and no master key goes on Vercel. Why: the webhook is a secret; the fewer
  places that can read it, the safer.
- 2026-11-09: posts are gathered and sent once things go quiet (10 minutes, at most an hour).
  Why: a channel that gets spammed gets muted.
- 2026-11-09: listings show only what Discord says about the server, read on our server and
  kept for a day. Why: it can't be faked, and dead invites disappear.

- 2026-11-09 (Matt): moderators can tick "New in the app" (on by default), "New videos" and
  "Help wanted" (both off by default). No separate Market Day roundup. Why: Market Day is when
  moderators publish, so its changes already arrive as one "New in the app" post.
  **Changed 2026-12-12** by Matt's rewards plan: a weekly "Market Day thanks" post names that week's builders
  (docs/rewards.md). It's a thank-you, not a list of changes, so "New in the app" is unchanged. On by default, and
  turned on once for channels already connected; moderators can untick it.
- 2026-11-09 (Matt): Communities lists Discord servers and plain links (subreddits, forums).
  Discord ones show Discord's own name, icon and counts; links show a typed name and the address.
- 2026-11-09 (Matt): every listing needs a moderator's approval, with no cap per game. Players
  recommend the best, and the top three show on the home.
- 2026-11-09 (Matt): no "home server" pin; votes decide the order. Only Discord's own
  "Verified" mark gets an Official tag. Why: fair to fan servers.

- 2026-11-09 (building): Discord's name, icon and counts are never stored, only read from Discord
  through our server; the name saved with a listing is just a label for moderators and the inbox.
  Why: nobody can make a listing look like a different server.
- 2026-11-09 (building, the hub): a new listing always starts waiting and dated now, whatever is
  sent, so it can't skip approval or be backdated past the 5-a-day limit.
- 2026-11-09 (building): listing reports are handled in the Communities part of the Notice Board,
  not in the general report list. Why: no change to the shared report code.

## Open questions (for Matt)

- None open right now.

## Later

- Your question answered, or your Draft published, as a Discord DM (needs a Discord bot).
- Sign in with Discord already works; a "member of this server" mark on profiles.
- Reddit, forums and other community kinds.
