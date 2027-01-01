# Does the migrations folder build the live database?

`npm run db:compare` answers it in about a minute, on this PC, without asking live anything. From 2027-01-01.

It restores the newest copy of live (docs/backups.md) into one throwaway database, builds another from `supabase/migrations`, and lists what
differs. Both have no network, and both are removed at the end. The database on this PC only has to be running (`npm run db:start`): the tools come
from it, its content isn't touched.

| To | Run |
|---|---|
| Compare the folder with the newest copy | `npm run db:compare` |
| With an older copy | `npm run db:compare -- --from <folder>` |
| **See whether a branch's new SQL would run on live** | `npm run db:compare -- --with <the branch's supabase/migrations>` |
| See the lines that differ | `npm run db:compare -- --full` |

It is only as new as the copy. Take one first if live has changed since: `npm run backup:live`.

## Reading it

- **"The copy fits the folder best after ..."**: the last file live had when the copy was taken. The files after it are then run on the copy, in order,
  each as the SQL Editor would: `runs`, or `STOPS` with the reason. A file that runs but leaves something else than it does in the folder's database says what. It
  looks at the newest 15 files; a copy older than that shows as a long list of differences.
- **Only on live / Only in the folder / Different**: each counts. A hand-made change on live gets a migration that says the same.
- **Only a comment or spacing differs, and "known and fine"**: said, not counted. The known ones are `KNOWN` in `scripts/compare/schema.mjs`, with why.
- **The last line**: SAME or DIFFERENT. It ends with 0 for the same, 1 for different or a file that stops, 2 if it couldn't be done.

## What it looks at

Tables, columns, constraints, indexes, policies, triggers, views, types, every function's text and owner, who may run or use what (and what new things are
given), live lines, extensions, timers and picture buckets: all of `public`, and what we added to Supabase's own parts. Line endings don't count.

Not: rows, settings kept outside the database (sign-in providers, the sign-up hook, keys), and Supabase's own tables and functions. Running without an error on
the copy doesn't say how long a file holds a table while people use the site.

## The first run (2027-01-01)

One difference: an old `share_tier_list(text, text, boolean)` that the folder makes and live lacks. Live is right: the site doesn't use it. Until a migration drops it, the
answer is DIFFERENT, 1 difference.

Code: `scripts/db-compare.mjs`, `scripts/compare/schema.mjs`. Tests: `src/lib/schema-compare.test.ts`.
