# SQL that was never run

`supabase/migrations` holds only files that were run on the live database, or are next to be. The two here never were. **Don't run them
as they are**: the database has moved on since. Whoever picks one up writes a new migration first, with today's date and its own check,
and reviews it like any other (`docs/hub.md`).

- `20261124000000_inbox_news.sql`: news of mentions, replies and titles in the inbox. Never run on live; needs a new migration written
  first. One part of it is live another way: the note when an update of yours is decided (`20270119000000_draft_news_trigger.sql`).
- `20261125000000_profile_pictures.sql`: uploading your own profile picture. Never run on live; needs a new migration written first.
  Until then the profile page doesn't offer it (`PICTURES_READY` in `src/lib/avatar.ts`).

`inbox-check.mjs` and `pictures-check.mjs` are their checks, kept for whoever writes those. `npm test` doesn't run them, and they won't
run as they are: they look for these files among the migrations.
