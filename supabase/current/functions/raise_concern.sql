-- Last changed by 20270127000000_votes_that_count.sql
-- Before that: 20270105000000_concerns.sql, 20270125000000_rights_form.sql
CREATE OR REPLACE FUNCTION public.raise_concern(p_ref text, p_card uuid DEFAULT NULL::uuid, p_message bigint DEFAULT NULL::bigint, p_page text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); t record; c public.concerns%rowtype; need int; have int; now_state text;
begin
  if me is null then raise exception 'Sign in first, or use the full form.' using errcode = 'P0001'; end if;
  t := public.concern_target(p_ref, p_card, p_message);
  if not public.count_write('concern', me, 20, interval '1 hour') then
    raise exception 'Slow down a little: 20 concerns an hour at most.' using errcode = 'P0001';
  end if;
  if t.ref is not null then
    insert into public.concern_pictures (ref, game_id, owner) values (t.ref, t.game, t.owner) on conflict do nothing;
    select state into now_state from public.concern_pictures where ref = t.ref for update;  -- one at a time for the same picture
  end if;
  insert into public.concerns (kind, ref, card_id, message_id, game_id, page, reporter_id)
  values ('quick', t.ref, t.card, t.msg, t.game, case when p_page ~ '^/[^/\\]' or p_page = '/' then left(p_page, 300) end, me)
  on conflict do nothing returning * into c;
  if c.id is null then  -- a second tap
    select * into c from public.concerns x where x.reporter_id = me and x.kind = 'quick' and x.status = 'open'
      and x.ref is not distinct from t.ref and (t.ref is not null or x.card_id = t.card);
    return jsonb_build_object('id', c.id, 'blurred', coalesce(now_state <> 'shown', false));
  end if;
  perform public.concern_log(null, 'concern_raised', t.game, t.owner, t.msg, t.ref, public.concern_where(t.card, t.msg, t.game));
  perform public.concern_tell_staff(c, t.owner);
  -- Staff restored it: it stays, and they've been told.
  if now_state = 'shown' and not exists (select 1 from public.concern_pictures x where x.ref = t.ref and x.cleared_at is not null) then
    need := (public.limit_of('concern_blur', t.owner, t.game)).cap;
    -- Different people, none with a new account, and none staff have already answered about this picture.
    select count(distinct x.reporter_id) into have from public.concerns x
    where x.ref = t.ref and x.status = 'open' and x.kind = 'quick' and public.counts_as_voter(x.reporter_id)
      and not exists (select 1 from public.concerns e where e.ref = t.ref and e.reporter_id = x.reporter_id and e.status = 'closed');
    if need > 0 and have >= need then
      perform public.concern_set(t.ref, 'blurred', null, t.card, t.msg, 'concern_blurred', have || case when have = 1 then ' person' else ' people' end || ' raised a concern');
      now_state := 'blurred';
    end if;
  end if;
  return jsonb_build_object('id', c.id, 'blurred', coalesce(now_state <> 'shown', false));
end $function$;
