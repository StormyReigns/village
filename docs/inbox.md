# Inbox and profiles

**Status:** The inbox page and public profiles are live (built 2026-11-20). **Not live**: news of mentions, of activity on a waiting
Draft, and of titles and game badges (marked below), and profile pictures of your own. Their SQL was never run and needs writing again
(`supabase/not-run/README.md`). News of your Draft being decided is live
(`20270119000000_draft_news_trigger.sql`, run 2026-12-31) · **Code:**
`src/lib/inbox.ts` (what each kind says and links to), `src/components/inbox/` (`useInbox`, `InboxRow`),
`src/components/Inbox.tsx` (the bell), `src/app/inbox/` (the page), `src/app/u/[username]/` (public
profile), `src/components/profile/standing.tsx` (title and badges, shared with `/me`) · **Database:**
`inbox` (20261108000000_questions.sql), `inbox_draft_decided` and its trigger (20270119000000) ·
**Tests:** `supabase/tests/draft-news-check.mjs`

## Who uses it and when

**Primary: coming back.** A villager posted a Draft or asked something yesterday. Trigger: the
bell's yellow dot, or just opening the site. State: curious, a few seconds to spare. Done: they know
what happened to their work and who wants them, and tap straight to it. Time: under 30 seconds.

**Secondary**
- **Fixing a Draft.** Someone said "Seems wrong" or asked about it. Done: they're in the Draft's
  thread, ready to answer or fix it.
- **A moment of pride.** Their title moved up or a badge got a leaf. Done: they see it, maybe tap
  through to their profile.
- **Looking someone up.** A name in the chat they don't know: "who is this, can I trust this
  fix?" Done: one tap on the name shows their title, badges and what they've built.

## The inbox

News is written only by the database. Kinds (`type`), and the filter each sits under:

| Kind | When | Filter |
|---|---|---|
| `mention` (not live) | someone @mentions you in a chat message | Mentions and replies |
| `chat_reply` | someone replied straight to a message of yours | Mentions and replies |
| `draft_activity` (not live) | replies or "Seems wrong" on a Draft of yours still waiting. One item per Draft; while unread it counts up and moves to the top | Mentions and replies |
| `draft_published` / `draft_declined` | a Draft of yours (not a batch) decided by someone else; declines carry the reason | Your Drafts |
| `batch_*` | your batch published, declined, or a row set aside | Your Drafts |
| `question_answered` | a question you asked or said "me too" to was answered | Questions |
| `title_up` / `badge_up` (not live) | your title moved up (tenure or role, Keeper stars); a game badge got its color or a leaf | Titles and badges |
| `badge_new` | a village badge was given to you, e.g. "You're Founding Builder #12" (docs/rewards.md) | Titles and badges |
| `report_new` | for staff: a player reported something they can act on. Red, and unread until opened or handled (docs/staff.md) | Reports |
| `message_held` | one of your messages waits for the staff, and then what they decided (docs/staff.md, "Serious reports") | (All) |
| `name_reset` | the staff reset your name, and why | (All) |
| `report_sent` | your report reached the staff; asks if you'd like an update, Yes or No (docs/staff.md) | Reports |
| `ban_review` | for ArchMods and the Admin: a 1-hour ban to extend, keep or retract | Reports |
| `mod_added` | you were made a mod | (All) |
| `community_*` | a community you listed was approved or declined | (All) |

- **Tags and replies in chats** (Build 29) are read from `chat_mentions` rather than written as inbox rows, and shown among
  the news. They're the same marks the header bubble counts, so reading one in either place clears it in both.
- Items carry ids, not words: a message's or question's text is read from it, so removed things
  don't linger. "Seems wrong" never names the voter.
- Not live: titles and badges use `src/lib/ranks.ts`'s steps, mirrored in SQL. `inbox_marks` remembers which
  steps someone has heard about, so clearing the inbox never repeats them. The migration marks
  everyone's current standing silently: only steps reached after it make news.
- Not live: a badge's first color comes with the "You're a Builder" news, so it isn't sent twice.
- **"Your fix is live"** (docs/rewards.md, 2026-12-12): `draft_published` reads "Your fix to Iron Sword is live" ("… is in
  the app" for a new entry, its `fresh` flag) and has a Share button. When one arrives, a card drops from the bell once
  (`src/components/inbox/LiveNotice.tsx`) with Share up front; closing, sharing or opening it marks it read.
- **The bell** is the quick look: the newest 12, opening it reads them, "See all" goes to the page.
- **The page** (`/inbox`): New, then Earlier; filters by kind, and by game once there's news from
  more than one. "Keep as new" puts the bell's dot back; "Clear" deletes, with five seconds to undo.

## Profiles

- **Pictures** (not live, and `/me` doesn't offer them until they are: `PICTURES_READY` in `src/lib/avatar.ts`; until then everyone has
  their Discord picture or initials) work like any forum (Matt, 2026-11-20): on `/me`, upload a PNG, JPG or WebP and crop
  it to a circle (drag, zoom), go back to your Discord picture, or remove it for your initials. The
  browser redraws it as a 400px square (dropping hidden photo details) into the public `avatars`
  bucket under your own folder, 2 MB at most. `profiles.picture` is null (Discord), `'none'`, or
  that file, and the database refuses anything else, so nobody can point a picture at an outside
  site. Everything that shows a villager reads it through `src/lib/avatar.ts`. A moderator can
  "Take down picture" on a public profile with a reason; the person reads it in their inbox
  (`picture_removed`) and can upload another. Their old check: `supabase/not-run/pictures-check.mjs`.
- `/me` is yours: picture, name, title ladders, badges, what you've added, settings. It links to how others
  see you and to your inbox.
- `/u/<username>` is public: name, title, Founder, when they joined, three counts (changes in the app,
  active weeks, votes), badges for the games they've started, their newest changes in the app ("Live"
  when that version is the current one; removals left out), and Drafts waiting (hidden from others by "Hide my Planted count"). Tapping a name
  in a Workshop chat message opens it. Moderators aren't marked: who moderates isn't public data.

## Later

- Muting kinds of news, and email or phone notifications for mentions.
- Names on Draft cards and in thread previews linking to profiles (they sit inside buttons today).
- A short bio, and a favorite game, on the public profile.
- An automatic image check on uploads, like the chat's spam check.
