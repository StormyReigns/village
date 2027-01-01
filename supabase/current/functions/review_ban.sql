-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.review_ban(p_ban bigint, p_decision text, p_days integer DEFAULT NULL::integer, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); x public.mutes%rowtype; made bigint; note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if me is null or not public.runs_village(me) then
    raise exception 'Only ArchMods and the Admin review bans.' using errcode = 'P0001';
  end if;
  if p_decision is null or p_decision not in ('extend', 'keep', 'retract') then
    raise exception 'Extend it, keep it or retract it.' using errcode = 'P0001';
  end if;
  if p_decision = 'extend' and p_days is not null and p_days not in (1, 7, 30) then
    raise exception 'Pick 1, 7 or 30 days, or until it''s lifted.' using errcode = 'P0001';
  end if;
  if char_length(note) > 300 then raise exception '300 characters at most.' using errcode = 'P0001'; end if;
  -- The person first, then the ban: the order place_mute takes them in.
  perform 1 from public.profiles where id = (select m.profile_id from public.mutes m where m.id = p_ban) for update;
  select * into x from public.mutes where id = p_ban for update;
  if x.id is null or x.review is null then raise exception 'That ban isn''t here.' using errcode = 'P0001'; end if;
  if x.review <> 'open' then raise exception 'Someone already decided this one.' using errcode = 'P0001'; end if;
  if p_decision = 'extend' then
    made := public.place_mute(x.profile_id, x.game_id, now() + make_interval(days => p_days), x.reason, null);
  elsif p_decision = 'retract' then
    update public.mutes set lifted_at = now(), lifted_by = me where id = p_ban and lifted_at is null and until > now();
  end if;
  update public.mutes set review = case p_decision when 'extend' then 'extended' when 'keep' then 'kept' else 'retracted' end,
    reviewed_by = me, reviewed_at = now(), review_note = note where id = p_ban;
  update public.inbox set read_at = now() where type = 'ban_review' and payload ->> 'ban' = p_ban::text and read_at is null;
  perform public.mod_note(case p_decision when 'extend' then 'ban_extended' when 'keep' then 'ban_kept' else 'ban_retracted' end, x.game_id, x.profile_id,
    p_ref => coalesce(made, p_ban)::text,
    p_subject => case when p_decision = 'extend' then coalesce(p_days || case p_days when 1 then ' day' else ' days' end, 'until lifted') end, p_reason => note);
end $function$;
