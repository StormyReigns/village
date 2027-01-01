-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.blur_picture(p_ref text, p_card uuid DEFAULT NULL::uuid, p_message bigint DEFAULT NULL::bigint, p_page text DEFAULT NULL::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); t record; made bigint; now_state text;
begin
  if me is null or not public.is_staff() then raise exception 'Only a mod can blur a picture for everyone.' using errcode = 'P0001'; end if;
  if p_ref is null then raise exception 'There is no picture to blur.' using errcode = 'P0001'; end if;
  t := public.concern_target(p_ref, p_card, p_message);
  if not public.may_decide_concern(t.game, t.owner) then raise exception 'That picture isn''t yours to blur.' using errcode = 'P0001'; end if;
  if not public.count_write('concern_staff', me, 300, interval '1 hour') then raise exception 'Slow down a little: 300 an hour at most.' using errcode = 'P0001'; end if;
  insert into public.concern_pictures (ref, game_id, owner) values (t.ref, t.game, t.owner) on conflict do nothing;
  select state into now_state from public.concern_pictures where ref = t.ref for update;
  if now_state <> 'shown' then raise exception 'It''s already out of sight.' using errcode = 'P0001'; end if;
  insert into public.concerns (kind, ref, card_id, message_id, game_id, page, reporter_id)
  values ('staff', t.ref, t.card, t.msg, t.game, case when p_page ~ '^/[^/\\]' then left(p_page, 300) end, me) returning id into made;
  perform public.concern_set(t.ref, 'blurred', me, t.card, t.msg, 'concern_blurred', null);
  return made;
end $function$;
