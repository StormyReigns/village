# Build log

What changed, newest first: one short entry per change, with the date and the spec that holds the details. Started 2026-12-24;
earlier builds are in git and in each spec.

## 2026-12-24: Build 37b, the new home's feed leads with chat

- **Now** (`/?home=new`; `/` is unchanged): conversations first, each opening its chat; what was just built is a small strip under them.
- **Never empty**: quiet days fill with older talk, then pinned starters, then (staff only) the seed, and offer "Ask something about X".
- **Header back** as on every page: the chat bubble by the logo, the bell and your account.
- **SQL to run**: `20261231000000_starter_threads.sql`, for the starters. The feed works without it.
- **Spec**: `docs/home.md`. **Tests**: `e2e/home-new.spec.ts`, `src/lib/home-feed.test.ts`, `supabase/tests/starters-check.mjs`.
