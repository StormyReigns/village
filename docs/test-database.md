# The test database: saved answers for the browser tests

Built 2026-12-26 (planned the same day). The browser tests' copy of the site never reads the database twice for the same
question. A small program, the stand-in (`scripts/test-db.mjs`), sits between them.

**Since 2026-12-27 the database behind it is the one on this PC** (`docs/local-database.md`), not the live one. The stand-in stayed: it keeps
tests from changing anything, signs in made-up players, holds the made-up games, and is quicker. Below, "the live database" is how it
was when this was written; read it as "the database behind it".

## Why

One full run used to send the live database 5,738 requests. About 3,000 were ordinary reads, and only 198 of those were
different. At the end of such a run (2026-12-26, 06:15 UTC) every read took 5 to 6 seconds for a moment, and a visitor's search
was cancelled at the 3-second limit.

## What it does

- **Asked before**: gives the saved answer.
- **Not asked before**: asks the live database once, two questions at a time at most, saves the answer and passes it on. A
  failure is asked once more and never saved.
- **A change to data**: refused, and the run fails at the end with its name (`e2e/test-db-check.ts`). Stand in for it with
  `page.route`, as every test does.
- **Pictures**: saved too. Entries keep a picture's full live address, so the stand-in puts its own address in its answers.
  Without that the browsers loaded them from the live site full size: 6,656 downloads in one run.
- **Made-up games**: three small games (`scripts/test-games.mjs`), one for each browser size, that tests may change. They live in
  memory: open by their address, on no list, and the live database never hears of them. The site's server believes one made-up
  sign-in, their moderator's. So `page-names.spec.ts` renames a Page through the real screens and sees the new name.
- **The live line**: says "connected" and stays quiet.
- **A made-up cast** (`made-up-cast`, same file) nobody changes: six characters whose tags hold several, for `tags.spec.ts`.
- **A long made-up Page** (`made-up-creatures`, `scripts/test-creatures.mjs`) nobody changes: 394 creatures, one a spoiler, and a few chats, for `link-previews.spec.ts` and speed runs.
- **Two for setup defaults** (`made-up-gallery` and `made-up-skinned`, `scripts/test-gallery.mjs`) nobody changes: Blocks with Picture fields and
  guides with pictures (drawn here, with red edges so a cut one shows), and a game with a default skin and default views.
- **Two with My map on, and one without** (`made-up-map` and `made-up-bare`; `made-up-over`, for pins over the community's map; `scripts/test-mymap.mjs`): each made-up player's map is kept in memory, so a test can save one,
  share it and open its link as somebody else.
- **One with a Planner of sheets** (`made-up-sheets`, `scripts/test-sheets.mjs`): each made-up player's sheets are kept in memory, for any game.
- **Signing in**: answered here, as the live database answers a made-up sign-in.

If the numbers look off, check the live database's own log too: the stand-in can only count what passes through it.

It asks as a signed-out visitor with the public key, whoever the page says is signed in, so the copy (`.test-db/`) holds nothing a
visitor couldn't read. It has players' names and messages in it, so git leaves it out. It listens to this computer only.

The end of every run says how much was asked: "Database: 4454 answers from the saved copy, 4 asked live."

## Using it

- Nothing to do: `npm run test:quick` and `test:full` start it, 1000 ports above the site (3200 and 4200).
- **After changing something in the local database that a test looks at**: `npm run test:refresh` (`npm run db:reset` does it too). Otherwise the copy starts
  again at the first run after 24 hours. The test site is built again with it, so its pages and answers match.
- **A new database function visitors may call that only reads** goes on the `READS` list in `scripts/test-db.mjs`. Until then the
  tests are told "permission denied", as for one they can't call.
- **By hand**: `node scripts/test-site.mjs 3202`, then `SMOKE_URL=http://localhost:3202` in front of the tests. They use its
  stand-in too.
- The test site has its own build folder (`.next-test-3200`), because the database's address is baked into a build. The usual
  `.next` reads the database on this PC without the stand-in.

## What goes around the stand-in

To the database on this PC:

- The one search test that checks the database never shows a visitor a made-up message (`realUrl()` in `e2e/helpers.ts`).
- The seed's messages and people in `npm run test:seed`, and `npm run dev`.

To the live database, only when asked for by name: `npm run test:live`, each question once a run (`e2e/live-once.ts`).

## What it doesn't do

- Tests can't really post or vote (renaming a made-up game's Page is the one change they can make). `npm test` checks the database's rules on an in-memory Postgres; if tests ever
  need to write, a real database on this computer is the next step.
- For up to a day a test can miss a change in the live content.
- Two full runs at once still share this computer, so it stays one at a time. A small run beside a full one is fine: each has its own
  results folder (`playwright.config.ts`, 2026-12-26), and `SMOKE_PORT=3202` in front gives the small one its own port.
- It doesn't get the database ready for a real rush of players. Its biggest jobs on 2026-12-26 were watching for live updates
  (about 38% of its measured work) and counting builder credit (about 17%). Part of that was tests, so measure again.

**Tests**: `src/lib/test-db.test.ts`.
