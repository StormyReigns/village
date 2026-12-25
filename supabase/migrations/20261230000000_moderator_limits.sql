-- What a game's moderator can and can't touch (review 2026-12-24, findings 1.1, 1.2 and 3.2; docs/staff.md). Safe to run twice.
-- Run after 20261229000000_tier_removed_reasons.sql, in the SQL Editor as usual. The site works before and after it.
--
-- Anyone can start a game, and that makes them its moderator. Until now a moderator could change any part of a message or
-- a question in their game, straight at the table: its words, its pictures, who asked. They could also bring back a message
-- a Village moderator had hidden, their own included, and the Staff room's feed showed them hidden words from every game.
--   chat_messages   a moderator marks spoilers, hides and brings back; nothing else. Who hid it and when is set here.
--   questions       a moderator takes one down; everything else goes through the site's functions, as it does today.
--   staff_feed      hidden words, and who sent a "Was this right?" and what they wrote, only for those who can act on them.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.can_handle_report(text)') is null or to_regclass('public.tier_removed_reasons') is null then
    raise exception 'Run 20261229000000_tier_removed_reasons.sql and everything before it first.';
  end if;
end $$;

-- 1. Messages -----------------------------------------------------------------------------------------------------------
revoke update on public.chat_messages from public, anon, authenticated;
grant update (spoiler, removed_at, removed_by) on public.chat_messages to authenticated;

drop policy if exists "mods moderate chat" on public.chat_messages;
create policy "mods moderate chat" on public.chat_messages for update to authenticated
  using (public.is_moderator(game_id)) with check (public.is_moderator(game_id));

-- Someone who can act on the whole village: a Village-wide moderator, or the Founder.
create or replace function public.runs_village(who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.moderators m where m.profile_id = who and m.game_id is null)
      or exists (select 1 from public.profiles p where p.id = who and p.is_founder)
$$;
revoke execute on function public.runs_village(uuid) from public, anon, authenticated;

-- Hiding is signed by whoever did it. Bringing back: whoever hid it, or the village's own moderators; another moderator of
-- the game only when it isn't their own message and the village didn't hide it. What its author took away stays away.
create or replace function public.chat_guard_removal() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return new; end if;  -- the SQL Editor
  if old.removed_at is null then
    if new.removed_at is null then new.removed_by := null;
    else new.removed_at := now(); new.removed_by := me; end if;
  elsif new.removed_at is not null then
    new.removed_at := old.removed_at; new.removed_by := old.removed_by;  -- already hidden: the first one stands
  else
    new.removed_by := null;
    if old.removed_by is distinct from me then
      if old.removed_by = old.author_id then
        raise exception 'Its author took this message away, so it stays away.' using errcode = 'P0001';
      elsif not public.runs_village(me) and (old.author_id = me or public.runs_village(old.removed_by)) then
        raise exception 'A Village moderator has to bring this one back.' using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.chat_guard_removal() from public, anon, authenticated;
drop trigger if exists chat_guard_removal on public.chat_messages;
create trigger chat_guard_removal before update of removed_at, removed_by on public.chat_messages
  for each row execute function public.chat_guard_removal();

-- 2. Questions ------------------------------------------------------------------------------------------------------------
revoke update on public.questions from public, anon, authenticated;
grant update (status) on public.questions to authenticated;
drop policy if exists "mods handle questions" on public.questions;
create policy "mods handle questions" on public.questions for update to authenticated
  using (public.is_moderator(game_id)) with check (public.is_moderator(game_id) and status = 'removed');

-- 3. The feed: as before (20261227000000_reports_reach_staff.sql), with those two lines closed -------------------------------
create or replace function public.staff_feed(before timestamptz default null, lim int default 60)
returns table (at timestamptz, kind text, game_id text, who uuid, who_name text, title text, detail text,
               draft_id uuid, card_id uuid, block_key text, message_id bigint, ref_id bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  b timestamptz := coalesce(before, now() + interval '1 minute');
  n int := least(greatest(coalesce(lim, 60), 1), 200);
begin
  if not public.is_staff() then
    raise exception 'The Staff room is for moderators.' using errcode = 'P0001';
  end if;
  return query
  with ev as (
    -- Drafts decided: published (or removed), declined, hidden.
    (select d.decided_at as at,
            case when d.status = 'stable' and d.action = 'remove' then 'removed'
                 when d.status = 'stable' then 'published'
                 when d.status = 'declined' then 'declined' else 'hidden' end as kind,
            d.game_id, d.decided_by as who, d.title, d.decline_reason as detail,
            d.id as draft_id, d.card_id, d.block_key, null::bigint as message_id, null::bigint as ref_id
     from public.drafts d
     where d.decided_at is not null and d.decided_at < b and d.status in ('stable', 'declined', 'removed') and d.batch_id is null
     order by d.decided_at desc limit n)
    union all
    -- Entries brought back (restore_entry writes a note with restored: true).
    (select c.created_at, 'restored', c.game_id, c.author_id, c.body, null, c.linked_draft_id, null::uuid, c.block_key, c.id, null::bigint
     from public.chat_messages c
     where c.kind = 'system' and c.event ->> 'restored' = 'true' and c.created_at < b
     order by c.created_at desc limit n)
    union all
    -- Chat messages hidden by a moderator.
    (select c.removed_at, 'chat_hidden', c.game_id, c.removed_by, case when public.can_handle_report(c.game_id) then left(c.body, 140) end, null, null::uuid, null::uuid, c.block_key, c.id, null::bigint
     from public.chat_messages c
     where c.removed_at is not null and c.removed_at < b and c.removed_by is not null and c.removed_by <> c.author_id
     order by c.removed_at desc limit n)
    union all
    -- Flags: coming in, and handled.
    (select f.created_at, 'flag', f.game_id, case when public.can_handle_report(f.game_id) then f.reporter_id end, f.reason,
            case when public.can_handle_report(f.game_id) then left(f.note, 140) end, f.draft_id, null::uuid, null::text, f.message_id, f.id
     from public.flags f where f.created_at < b
       and not public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
     order by f.created_at desc limit n)
    union all
    (select f.handled_at, 'report_handled', f.game_id, f.handled_by, f.reason, concat_ws(': ', f.status, case when public.can_handle_report(f.game_id) then f.handled_note end), f.draft_id, null::uuid, null::text, f.message_id, f.id
     from public.flags f where f.handled_at is not null and f.handled_at < b
       and not public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
     order by f.handled_at desc limit n)
    union all
    -- "Was this right?" reports from the app (signed-out ones have no reporter).
    (select r.created_at, 'report', r.game_id, case when public.can_handle_report(r.game_id) then r.reporter_id end, r.kind,
            case when public.can_handle_report(r.game_id) then left(r.body, 140) end, r.draft_id, r.card_id, null::text, null::bigint, r.id
     from public.reports r where r.created_at < b order by r.created_at desc limit n)
    union all
    -- Games started and launched.
    (select g.created_at, 'game_started', g.id, g.created_by, g.title, null, null::uuid, null::uuid, null::text, null::bigint, null::bigint
     from public.games g where g.created_by is not null and g.created_at < b order by g.created_at desc limit n)
    union all
    (select g.launched_at, 'game_launched', g.id, null::uuid, g.title, null, null::uuid, null::uuid, null::text, null::bigint, null::bigint
     from public.games g where g.launched_at is not null and g.launched_at < b order by g.launched_at desc limit n)
    union all
    -- A villager's first Draft anywhere.
    (select f.created_at, 'first_draft', f.game_id, f.author_id, f.title, null, f.id, f.card_id, f.block_key, null::bigint, null::bigint
     from (select distinct on (d.author_id) d.* from public.drafts d order by d.author_id, d.created_at) f
     where f.created_at < b order by f.created_at desc limit n)
  )
  select ev.at, ev.kind, ev.game_id, ev.who, coalesce(nullif(p.display_name, ''), p.username), ev.title, ev.detail,
         ev.draft_id, ev.card_id, ev.block_key, ev.message_id, ev.ref_id
  from ev left join public.profiles p on p.id = ev.who
  order by ev.at desc
  limit n;
end $$;
revoke execute on function public.staff_feed(timestamptz, int) from public, anon;
grant execute on function public.staff_feed(timestamptz, int) to authenticated;

-- 4. Readout (every column should say true) ----------------------------------------------------------------------------------
select
  not has_column_privilege('authenticated', 'public.chat_messages', 'body', 'update')
    and not has_column_privilege('authenticated', 'public.chat_messages', 'attachments', 'update')
    and not has_column_privilege('authenticated', 'public.chat_messages', 'author_id', 'update')          as messages_cannot_be_rewritten,
  has_column_privilege('authenticated', 'public.chat_messages', 'spoiler', 'update')
    and has_column_privilege('authenticated', 'public.chat_messages', 'removed_at', 'update')             as moderators_still_moderate,
  not has_column_privilege('authenticated', 'public.questions', 'body', 'update')
    and not has_column_privilege('authenticated', 'public.questions', 'asked_by', 'update')               as questions_cannot_be_rewritten,
  exists (select 1 from pg_trigger where tgname = 'chat_guard_removal' and tgrelid = 'public.chat_messages'::regclass) as hiding_is_guarded,
  not has_function_privilege('authenticated', 'public.runs_village(uuid)', 'execute')                     as inner_part_is_private,
  not has_function_privilege('anon', 'public.staff_feed(timestamptz, int)', 'execute')                    as visitors_cannot_read_the_feed;
