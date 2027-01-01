-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.staff_concerns(p_done boolean DEFAULT false)
 RETURNS TABLE(id bigint, at timestamp with time zone, kind text, ref text, state text, game_id text, card_id uuid, message_id bigint, place text, page text, reason text, reporter_id uuid, reporter_name text, owner_id uuid, owner_name text, contact_name text, contact_email text, work text, described text, statement text, can_act boolean, decision text, decided_at timestamp with time zone, decided_name text, decision_note text, put_away boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare me uuid := auth.uid(); top boolean; away text[] := '{}';
begin
  if not public.is_staff() then raise exception 'The Staff room is for moderators.' using errcode = 'P0001'; end if;
  top := public.runs_village(me);
  if to_regclass('storage.objects') is not null then
    select coalesce(array_agg(o.name), '{}') into away from storage.objects o where o.bucket_id = 'held-pictures';
  end if;
  return query
  select c.id, c.created_at, c.kind, c.ref, x.state, c.game_id, c.card_id, c.message_id, public.concern_where(c.card_id, c.message_id, c.game_id), case when ok.act then c.page end, c.reason,
         r.id, coalesce(nullif(r.display_name, ''), r.username), a.id, coalesce(nullif(a.display_name, ''), a.username),
         case when top then c.contact_name end, case when top then c.contact_email end, case when ok.act then c.work end, case when ok.act then c.place end, case when top then c.statement end,
         ok.act, c.decision, c.decided_at, coalesce(nullif(d.display_name, ''), d.username), case when ok.act then c.decision_note end, coalesce(c.ref = any(away), false)
  from public.concerns c
  left join public.concern_pictures x on x.ref = c.ref
  cross join lateral (select public.may_decide_concern(c.game_id, x.owner) as act) ok
  -- Who raised it: for those who may decide, and never for whoever added the picture (the Admin's own).
  left join public.profiles r on r.id = c.reporter_id and ok.act and x.owner is distinct from me and (c.kind <> 'form' or top)
  left join public.profiles a on a.id = x.owner
  left join public.profiles d on d.id = c.decided_by
  where c.status = case when p_done then 'closed' else 'open' end
    and (x.owner is distinct from me or ok.act)
  order by case when p_done then c.decided_at else c.created_at end desc, c.id desc
  limit case when p_done then 50 else 200 end;
end $function$;
