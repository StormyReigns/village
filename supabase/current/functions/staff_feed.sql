-- Last changed by 20270121000000_who_closes_reports.sql
-- Before that: 20261205000000_staff_room.sql, 20261227000000_reports_reach_staff.sql, 20261230000000_moderator_limits.sql
CREATE OR REPLACE FUNCTION public.staff_feed(before timestamp with time zone DEFAULT NULL::timestamp with time zone, lim integer DEFAULT 60)
 RETURNS TABLE(at timestamp with time zone, kind text, game_id text, who uuid, who_name text, title text, detail text, draft_id uuid, card_id uuid, block_key text, message_id bigint, ref_id bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    (select f.created_at, 'flag', f.game_id, case when public.may_close_report(f.game_id) then f.reporter_id end, f.reason,
            case when public.may_close_report(f.game_id) then left(f.note, 140) end, f.draft_id, null::uuid, null::text, f.message_id, f.id
     from public.flags f where f.created_at < b
       and not public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
     order by f.created_at desc limit n)
    union all
    (select f.handled_at, 'report_handled', f.game_id, f.handled_by, f.reason, concat_ws(': ', f.status, case when public.may_close_report(f.game_id) then f.handled_note end), f.draft_id, null::uuid, null::text, f.message_id, f.id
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
end $function$;
