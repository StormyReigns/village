# Every database function, as it is now

One file per function, written by `npm run db:current` from `supabase/migrations`. The first lines say which migrations changed it. Start a fix by copying from here into a new migration, never from an old one. **Nobody runs these files, and nobody edits them by hand.**

`share_tier_list` has two versions here; the live database has only the newer one (docs/local-database.md).
