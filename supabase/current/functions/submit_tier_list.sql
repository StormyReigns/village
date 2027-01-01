-- Last changed by 20261109120000_tier_lists_submit.sql
CREATE OR REPLACE FUNCTION public.submit_tier_list(g text, b text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); main uuid; copy uuid; pieces jsonb;
begin
  if me is null then raise exception 'Sign in to submit your list.' using errcode = 'P0001'; end if;
  select id into main from public.tier_lists where game_id = g and block_key = b and profile_id = me and kind = 'main';
  select coalesce(jsonb_agg(jsonb_build_object('card', card_id, 'tier', tier_key, 'reason', reason) order by position), '[]'::jsonb)
    into pieces from public.tier_placements where list_id = main;
  if main is null or jsonb_array_length(pieces) = 0 then
    raise exception 'Place a piece in your list first.' using errcode = 'P0001';
  end if;
  perform public.tier_check(g, b, pieces);
  perform public.tier_slow_down(me);
  select id into copy from public.tier_lists where game_id = g and block_key = b and profile_id = me and kind = 'submitted';
  if copy is null then
    insert into public.tier_lists (game_id, block_key, profile_id, kind, submitted_at) values (g, b, me, 'submitted', now()) returning id into copy;
  else
    update public.tier_lists set submitted_at = now(), updated_at = now() where id = copy;
  end if;
  perform public.tier_write(copy, pieces);
  return copy;
end $function$;
