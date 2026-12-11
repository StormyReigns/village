-- Ocarina of Time's line on its front-page card (the 2026-12-10 review, fix 5). It was written before the
-- game came out on Nov 5, so the card said "Out now" beside "help build it before launch". Game settings
-- can't edit this line, so it's changed here.
-- Only while it still has the old words (a later edit is kept), so it's safe to run twice.
-- Run order: on its own, any time. Afterwards the site needs a rebuild to show it (an empty commit does it).

update public.games
set next = 'Out now on Switch 2. The Workshop is open: help build its app'
where id = 'ocarina-of-time'
  and next = 'The Workshop is open: help build it before launch';

-- Should show the new line.
select id, release_date, next from public.games where id = 'ocarina-of-time';
