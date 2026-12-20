-- Village: builder credit, counted from what's live (Build 7, 2026-12-19).
--
-- Credit shows what someone built that players can see now: entries they added that are still in
-- the app, and fixes of theirs that still show in an entry's live version. Plus credit from
-- others: other people's "Looks right" votes on their Drafts, and their answers to someone else's
-- question that became an entry. Never post counts, chat or votes cast.
--
--   credit_drafts(game)    one row per published Draft that made a version of an entry still in
--                          the app: who wrote it, whether it added the entry, and whether it still
--                          shows (internal: only the two below call it)
--   entry_credit(game)     per entry: who added it, and who fixed it with a fix that still shows
--                          (the latest first, each once, without the one who added it)
--   builder_credit(game, who)
--                          per builder per game: entries added, fixes live, yes votes from others,
--                          answers that became entries, live changes in the last 7 days, and
--                          whether they're a moderator there. Null game = every game; null who =
--                          everyone. Only builders with something to show.
--
-- "Still shows": a fix still shows if at least one part it changed (the parts Build 1's merge
-- compares: name, picture, each other top-level key, each stat, each section by its label) has
-- the same value in the live version as the fix gave it. What a fix changed is the difference
-- between its version and the version just before it on that entry, so a merged fix is judged
-- by what it actually changed. A fix whose every part a later fix replaced no longer counts. An
-- entry a Draft added counts while the entry is in the app (it has a Stable pointer), however
-- much it was fixed since. Versions after a rolled-back pointer are left out, as if never made.
-- Starter content has no Drafts, so it credits no one.
--
-- These read moderators, which players can only read for themselves, so they run as the owner
-- (security definer); they send only counts, ids and the moderator mark, all public elsewhere.
-- Reads only. Safe to run twice.

create or replace function public.credit_drafts(g text)
returns table (draft_id uuid, game_id text, card_id uuid, author_id uuid, added boolean, live boolean, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  with cur as (
    select c.id as card_id, c.game_id, p.revision_id as rid, public.entry_parts(r.content) as parts
    from public.cards c
    join public.card_pointers p on p.card_id = c.id and p.channel = 'stable'
    join public.card_revisions r on r.id = p.revision_id
    where g is null or c.game_id = g
  ),
  revs as (
    select r.card_id, r.draft_id, r.id,
           lag(r.id) over w as before_id,
           public.entry_parts(r.content) as mine,
           public.entry_parts(lag(r.content) over w) as before
    from public.card_revisions r
    join cur on cur.card_id = r.card_id
    where r.id <= cur.rid
    window w as (partition by r.card_id order by r.id)
  )
  select d.id, d.game_id, v.card_id, d.author_id,
         v.before_id is null as added,
         v.before_id is null or exists (
           select 1 from (select jsonb_object_keys(v.before) as k union select jsonb_object_keys(v.mine)) ks
           where public.part_value(v.before -> ks.k) is distinct from public.part_value(v.mine -> ks.k)
             and public.part_value(cur.parts -> ks.k) is not distinct from public.part_value(v.mine -> ks.k)
         ) as live,
         d.decided_at
  from revs v
  join cur on cur.card_id = v.card_id
  join public.drafts d on d.id = v.draft_id
  where d.status = 'stable' and d.author_id is not null
$$;
revoke all on function public.credit_drafts(text) from public, anon, authenticated;

create or replace function public.entry_credit(g text)
returns table (card_id uuid, added_by uuid, fixed_by uuid[])
language sql stable security definer set search_path = public as $$
  with c as (select * from public.credit_drafts(g)),
  adders as (select distinct on (c.card_id) c.card_id, c.author_id from c where c.added order by c.card_id, c.decided_at),
  fixers as (
    select c.card_id, c.author_id, max(c.decided_at) as last
    from c left join adders a on a.card_id = c.card_id
    where c.live and not c.added and c.author_id is distinct from a.author_id
    group by c.card_id, c.author_id
  )
  select k.card_id, a.author_id,
         coalesce((select array_agg(f.author_id order by f.last desc, f.author_id) from fixers f where f.card_id = k.card_id), '{}')
  from (select card_id from adders union select card_id from fixers) k
  left join adders a on a.card_id = k.card_id
$$;
revoke all on function public.entry_credit(text) from public;
grant execute on function public.entry_credit(text) to anon, authenticated;

create or replace function public.builder_credit(g text default null, who uuid default null)
returns table (game_id text, profile_id uuid, entries int, fixes int, confirmed int, answers int, week int, moderator boolean)
language sql stable security definer set search_path = public as $$
  with built as (
    select c.game_id, c.author_id as profile_id,
           count(*) filter (where c.added) as entries,
           count(*) filter (where c.live and not c.added) as fixes,
           count(*) filter (where c.live and c.decided_at > now() - interval '7 days') as week
    from public.credit_drafts(g) c
    where who is null or c.author_id = who
    group by 1, 2
  ),
  -- Yes votes from other people on your Drafts (your own vote on your own Draft never counts).
  yes as (
    select d.game_id, d.author_id as profile_id, count(*) as n
    from public.drafts d join public.draft_votes v on v.draft_id = d.id
    where v.value = 1 and v.voter_id <> d.author_id and d.status <> 'removed'
      and (g is null or d.game_id = g) and (who is null or d.author_id = who)
    group by 1, 2
  ),
  -- Your answers to someone else's question that became an entry or fix in the app.
  ans as (
    select q.game_id, q.answered_by as profile_id, count(*) as n
    from public.questions q join public.drafts d on d.id = q.answer_draft_id
    where d.status = 'stable' and q.status <> 'removed' and q.answered_by is not null
      and q.asked_by is distinct from q.answered_by
      and (g is null or q.game_id = g) and (who is null or q.answered_by = who)
    group by 1, 2
  ),
  everyone as (
    select b.game_id, b.profile_id from built b where b.entries + b.fixes > 0
    union select y.game_id, y.profile_id from yes y
    union select a.game_id, a.profile_id from ans a
  )
  select e.game_id, e.profile_id,
         coalesce(b.entries, 0)::int, coalesce(b.fixes, 0)::int, coalesce(y.n, 0)::int, coalesce(a.n, 0)::int, coalesce(b.week, 0)::int,
         exists (select 1 from public.moderators m where m.profile_id = e.profile_id and (m.game_id is null or m.game_id = e.game_id))
  from everyone e
  left join built b on b.game_id = e.game_id and b.profile_id = e.profile_id
  left join yes y on y.game_id = e.game_id and y.profile_id = e.profile_id
  left join ans a on a.game_id = e.game_id and a.profile_id = e.profile_id
$$;
revoke all on function public.builder_credit(text, uuid) from public;
grant execute on function public.builder_credit(text, uuid) to anon, authenticated;

-- What to read: the three functions are there, and what they count today.
select
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('credit_drafts', 'entry_credit', 'builder_credit')) = 3 as credit_added,
  (select count(*) from public.entry_credit(null)) as entries_with_builders,
  (select count(*) from public.builder_credit(null, null)) as builders_with_credit,
  (select coalesce(sum(entries), 0) from public.builder_credit(null, null)) as entries_live,
  (select coalesce(sum(fixes), 0) from public.builder_credit(null, null)) as fixes_live;
