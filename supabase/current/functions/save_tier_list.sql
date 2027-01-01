-- Last changed by 20261109120000_tier_lists_submit.sql
CREATE OR REPLACE FUNCTION public.save_tier_list(g text, b text, pieces jsonb, l uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); list uuid;
begin
  if me is null then raise exception 'Sign in to save your list.' using errcode = 'P0001'; end if;
  perform public.tier_check(g, b, pieces);
  if l is null then
    select id into list from public.tier_lists where game_id = g and block_key = b and profile_id = me and kind = 'main';
    if list is null then
      insert into public.tier_lists (game_id, block_key, profile_id, kind) values (g, b, me, 'main') returning id into list;
    end if;
  else
    select id into list from public.tier_lists where id = l and game_id = g and block_key = b and profile_id = me and kind = 'unique';
    if list is null then raise exception 'That list isn''t yours.' using errcode = 'P0001'; end if;
  end if;
  perform public.tier_slow_down(me);
  update public.tier_lists set updated_at = now() where id = list;
  perform public.tier_write(list, pieces);
  return list;
end $function$;
