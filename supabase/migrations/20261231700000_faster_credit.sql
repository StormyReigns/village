-- Village: builder credit, worked out faster (2026-12-25). Same answers, less work.
--
-- Credit was most of the database's timeouts: every question took every version of every entry apart (20261219300000), and a
-- profile's asked for everyone's work to count one person's. Now credit_drafts starts from the published Drafts, of one builder when
-- one is asked for, and takes apart only the versions a fix is judged by. The rules for what counts are unchanged.
--
--   credit_drafts(game, who)  as before, with the builder it's for; its one-part version goes. Still internal.
--   builder_credit(game, who) as in 20261231200000_answers_and_votes.sql, passing "who" on.
--   entry_credit(game)        not touched: it uses the new credit_drafts as it is.
--
-- It compares every answer before and after, and says so at the end. Changes no one's data. Safe to run twice. Rerunning
-- 20261231200000_answers_and_votes.sql makes one builder's credit slow again (still right): run this again after it.

-- 1. What it says now, to compare with ----------------------------------------------------------------------------------
drop table if exists pg_temp.credit_was, pg_temp.entries_were;
create temp table credit_was as select * from public.builder_credit(null, null);
create temp table entries_were as select * from public.entry_credit(null);

-- 2. From a Draft to the version it made ----------------------------------------------------------------------------------
create index if not exists card_revisions_draft_id_fk_idx on public.card_revisions (draft_id) where draft_id is not null;

-- 3. The faster count -----------------------------------------------------------------------------------------------------
create or replace function public.credit_drafts(g text, who uuid default null)
returns table (draft_id uuid, game_id text, card_id uuid, author_id uuid, added boolean, live boolean, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  -- Each published Draft's version that's still in the entry's history, with the version just before it and the live one.
  with made as materialized (
    select d.id, d.game_id, r.card_id, d.author_id, d.decided_at, p.revision_id as rid, r.id as rev,
           (select max(b.id) from public.card_revisions b where b.card_id = r.card_id and b.id < r.id) as before_id
    from public.drafts d
    join public.card_revisions r on r.draft_id = d.id
    join public.card_pointers p on p.card_id = r.card_id and p.channel = 'stable' and r.id <= p.revision_id
    join public.cards c on c.id = r.card_id
    where d.status = 'stable' and d.author_id is not null
      and (g is null or c.game_id = g) and (who is null or d.author_id = who)
  ),
  -- Only the versions a fix is judged by, each taken apart once.
  parts as materialized (
    select r.id, public.entry_parts(r.content) as p from public.card_revisions r
    where r.id in (select rev from made where before_id is not null union select before_id from made where before_id is not null
                   union select rid from made where before_id is not null)
  )
  -- Two values that are the same as written are the same: part_value is asked only about the rest.
  select m.id, m.game_id, m.card_id, m.author_id, m.before_id is null as added,
         m.before_id is null or exists (
           select 1 from (select jsonb_object_keys(b.p) as k union select jsonb_object_keys(a.p)) ks
           where b.p -> ks.k is distinct from a.p -> ks.k
             and public.part_value(b.p -> ks.k) is distinct from public.part_value(a.p -> ks.k)
             and (n.p -> ks.k is not distinct from a.p -> ks.k or public.part_value(n.p -> ks.k) is not distinct from public.part_value(a.p -> ks.k))
         ) as live,
         m.decided_at
  from made m
  left join parts a on a.id = m.rev
  left join parts b on b.id = m.before_id
  left join parts n on n.id = m.rid
$$;
revoke all on function public.credit_drafts(text, uuid) from public, anon, authenticated;

create or replace function public.builder_credit(g text default null, who uuid default null)
returns table (game_id text, profile_id uuid, entries int, fixes int, confirmed int, answers int, week int, moderator boolean, helpful int)
language sql stable security definer set search_path = public as $$
  with built as (
    select c.game_id, c.author_id as profile_id,
           count(*) filter (where c.added) as entries,
           count(*) filter (where c.live and not c.added) as fixes,
           count(*) filter (where c.live and c.decided_at > now() - interval '7 days') as week
    from public.credit_drafts(g, who) c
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
  -- Your replies in a Help post that helped (Build 39): someone else tapped "This helped", or someone else marked it the
  -- best answer. Each reply counts once, however many taps. Not on your own question; seed never counts, on either side.
  helped as (
    select m.game_id, m.author_id as profile_id, count(*) as n
    from public.chat_messages m
    join public.chat_messages p on m.thread_key = 'post:' || p.id and p.id <> m.id
    where m.scope = 'game' and m.kind = 'chat' and m.removed_at is null and p.removed_at is null
      and p.author_id <> m.author_id and not public.is_seed(m.author_id) and not public.is_seed(p.author_id)
      and (g is null or m.game_id = g) and (who is null or m.author_id = who)
      and (exists (select 1 from public.chat_votes v where v.message_id = m.id and v.value = 1 and v.profile_id <> m.author_id and not v.seed)
        or exists (select 1 from public.chat_answers a where a.message_id = m.id and a.marked_by is distinct from m.author_id))
    group by 1, 2
  ),
  everyone as (
    select b.game_id, b.profile_id from built b where b.entries + b.fixes > 0
    union select y.game_id, y.profile_id from yes y
    union select a.game_id, a.profile_id from ans a
    union select h.game_id, h.profile_id from helped h
  )
  select e.game_id, e.profile_id,
         coalesce(b.entries, 0)::int, coalesce(b.fixes, 0)::int, coalesce(y.n, 0)::int, coalesce(a.n, 0)::int, coalesce(b.week, 0)::int,
         exists (select 1 from public.moderators m where m.profile_id = e.profile_id and (m.game_id is null or m.game_id = e.game_id)),
         coalesce(h.n, 0)::int
  from everyone e
  left join built b on b.game_id = e.game_id and b.profile_id = e.profile_id
  left join yes y on y.game_id = e.game_id and y.profile_id = e.profile_id
  left join ans a on a.game_id = e.game_id and a.profile_id = e.profile_id
  left join helped h on h.game_id = e.game_id and h.profile_id = e.profile_id
$$;
revoke all on function public.builder_credit(text, uuid) from public;
grant execute on function public.builder_credit(text, uuid) to anon, authenticated;

drop function if exists public.credit_drafts(text);

-- 4. Readout (every column should say true) ---------------------------------------------------------------------------------
select
  not exists (select * from pg_temp.credit_was except select * from public.builder_credit(null, null))
    and not exists (select * from public.builder_credit(null, null) except select * from pg_temp.credit_was)               as builders_the_same,
  not exists (select * from pg_temp.entries_were except select * from public.entry_credit(null))
    and not exists (select * from public.entry_credit(null) except select * from pg_temp.entries_were)                     as entries_the_same,
  not exists (select 1 from pg_temp.credit_was w where w is distinct from
    (select b from public.builder_credit(w.game_id, w.profile_id) b))                                                      as one_builder_the_same,
  has_function_privilege('anon', 'public.builder_credit(text, uuid)', 'execute')
    and has_function_privilege('anon', 'public.entry_credit(text)', 'execute')                                             as everyone_can_read_credit,
  not has_function_privilege('anon', 'public.credit_drafts(text, uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.credit_drafts(text, uuid)', 'execute')                         as inner_list_is_private,
  to_regprocedure('public.credit_drafts(text)') is null                                                                    as old_one_gone;
